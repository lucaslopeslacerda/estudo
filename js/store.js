/* Armazenamento local + junção (merge) entre aparelhos.
 *
 * Estado: { v, cadeiras, tarefas, revisoes, temas, materiais, tutor, agenda (cada um {id:item}), plano:{...,u} }
 * Cada item tem `u` (instante da última alteração, em ms). Um item apagado fica
 * como { id, del:true, u } (lápide) para que a junção saiba que foi apagado.
 * Na junção ganha sempre a versão com o `u` mais recente.
 */
(function (global) {
  "use strict";
  var KEY = "painel-estudo:v1";
  var COLS = ["cadeiras", "tarefas", "revisoes", "temas", "materiais", "tutor", "agenda"];
  var LAPIDE_DIAS = 120;

  var state = null;
  var listeners = [];
  var clock = 0;

  function agora() {
    // relógio monotónico: dois cliques no mesmo milissegundo não empatam
    var t = Date.now();
    clock = t > clock ? t : clock + 1;
    return clock;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function vazio() {
    return { v: 1, cadeiras: {}, tarefas: {}, revisoes: {}, temas: {}, materiais: {}, tutor: {}, agenda: {}, plano: null };
  }

  function normalizar(s) {
    var out = vazio();
    if (!s || typeof s !== "object") return out;
    COLS.forEach(function (c) {
      var src = s[c];
      if (src && typeof src === "object") {
        Object.keys(src).forEach(function (id) {
          var it = src[id];
          if (it && typeof it === "object") { it.id = id; if (typeof it.u !== "number") it.u = 1; out[c][id] = it; }
        });
      }
    });
    if (s.plano && typeof s.plano === "object") {
      out.plano = s.plano;
      if (typeof out.plano.u !== "number") out.plano.u = 1;
    }
    return out;
  }

  function ler() {
    try {
      var txt = localStorage.getItem(KEY);
      return txt ? normalizar(JSON.parse(txt)) : null;
    } catch (e) { return null; }
  }

  var erroGravar = false;
  function gravar() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); erroGravar = false; }
    catch (e) { erroGravar = true; }
  }

  function emitir(origem) {
    listeners.forEach(function (fn) { try { fn(origem); } catch (e) { console.error(e); } });
  }

  function purgar(s) {
    var limite = Date.now() - LAPIDE_DIAS * 864e5;
    COLS.forEach(function (c) {
      Object.keys(s[c]).forEach(function (id) {
        var it = s[c][id];
        if (it.del && it.u < limite) delete s[c][id];
      });
    });
    return s;
  }

  /* Junta dois estados. Puro: não altera os argumentos. */
  function merge(a, b) {
    a = normalizar(clone(a)); b = normalizar(clone(b));
    var out = vazio();
    COLS.forEach(function (c) {
      var ids = {};
      Object.keys(a[c]).forEach(function (k) { ids[k] = 1; });
      Object.keys(b[c]).forEach(function (k) { ids[k] = 1; });
      Object.keys(ids).forEach(function (id) {
        var x = a[c][id], y = b[c][id];
        out[c][id] = !x ? y : !y ? x : (y.u > x.u ? y : x);
      });
    });
    var pa = a.plano, pb = b.plano;
    out.plano = !pa ? pb : !pb ? pa : (pb.u > pa.u ? pb : pa);
    return purgar(out);
  }

  /* JSON com chaves ordenadas, para comparar estados. */
  function canon(v) {
    if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
    if (v && typeof v === "object") {
      return "{" + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ":" + canon(v[k]); }).join(",") + "}";
    }
    return JSON.stringify(v === undefined ? null : v);
  }

  var Store = {
    COLS: COLS,
    merge: merge,
    canon: canon,
    normalizar: normalizar,
    agora: agora,

    /* Carrega do aparelho; se não houver nada, usa `semente()`. Devolve true se é a primeira vez. */
    init: function (semente) {
      var s = ler();
      var primeira = !s;
      state = s || normalizar(semente());
      if (!state.plano) state.plano = normalizar(semente()).plano;
      gravar();
      return primeira;
    },
    erroAoGravar: function () { return erroGravar; },
    get: function () { return state; },
    exportar: function () { return clone(state); },

    lista: function (c) {
      var m = state[c];
      return Object.keys(m).map(function (k) { return m[k]; }).filter(function (it) { return !it.del; });
    },
    item: function (c, id) { var it = state[c][id]; return it && !it.del ? it : null; },

    por: function (c, obj) {
      var it = clone(obj); it.u = agora(); delete it.del;
      state[c][it.id] = it; gravar(); emitir("local"); return it;
    },
    alterar: function (c, id, patch) {
      var cur = state[c][id]; if (!cur || cur.del) return null;
      var it = Object.assign(clone(cur), clone(patch)); it.u = agora();
      state[c][id] = it; gravar(); emitir("local"); return it;
    },
    apagar: function (c, id) {
      if (!state[c][id]) return;
      state[c][id] = { id: id, del: true, u: agora() }; gravar(); emitir("local");
    },
    plano: function () { return state.plano; },
    alterarPlano: function (patch) {
      var p = Object.assign(clone(state.plano), clone(patch)); p.u = agora();
      state.plano = p; gravar(); emitir("local"); return p;
    },

    /* Várias alterações numa só notificação. */
    lote: function (fn) {
      var antes = listeners; listeners = [];
      try { fn(); } finally { listeners = antes; }
      gravar(); emitir("local");
    },

    /* Para "Desfazer": guarda uma cópia e repõe-na mais tarde com instantes novos. */
    foto: function () { return clone(state); },
    repor: function (foto) {
      COLS.forEach(function (c) {
        var ids = {};
        Object.keys(state[c]).forEach(function (k) { ids[k] = 1; });
        Object.keys(foto[c]).forEach(function (k) { ids[k] = 1; });
        Object.keys(ids).forEach(function (id) {
          var cur = state[c][id], old = foto[c][id];
          if (canon(cur) === canon(old)) return;
          if (old) { var it = clone(old); it.u = agora(); state[c][id] = it; }
          else state[c][id] = { id: id, del: true, u: agora() };
        });
      });
      if (canon(state.plano) !== canon(foto.plano)) { var p = clone(foto.plano); p.u = agora(); state.plano = p; }
      gravar(); emitir("local");
    },

    /* Substitui o estado pelo resultado de uma junção vinda de fora. */
    substituir: function (novo) {
      var n = normalizar(clone(novo));
      if (canon(n) === canon(state)) return false;
      state = n; gravar(); emitir("remoto"); return true;
    },
    /* Junta dados importados (ficheiro de cópia de segurança). */
    juntar: function (outro) {
      state = merge(state, outro); gravar(); emitir("local");
    },

    aoMudar: function (fn) { listeners.push(fn); }
  };

  global.Store = Store;
  if (typeof module !== "undefined") module.exports = Store;
})(typeof window !== "undefined" ? window : globalThis);
