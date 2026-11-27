/* Sincronização entre aparelhos através de um gist secreto na conta GitHub do Lucas.
 * O token fica só neste aparelho (localStorage). Nada passa por outro servidor.
 */
(function (global) {
  "use strict";
  var KEY = "painel-estudo:sync";
  var FICHEIRO = "painel-estudo.json";
  var API = "https://api.github.com";

  var cfg = lerCfg();
  var estado = { tipo: cfg.token ? "pendente" : "desligado", msg: "", quando: cfg.ultima || 0 };
  var ouvintes = [];
  var temporizador = null, aCorrer = false, outraVez = false;

  function lerCfg() { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } }
  function gravarCfg() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }
  function mudarEstado(tipo, msg) {
    estado = { tipo: tipo, msg: msg || "", quando: cfg.ultima || 0 };
    ouvintes.forEach(function (fn) { try { fn(estado); } catch (e) {} });
  }

  function api(caminho, opts) {
    opts = opts || {};
    var headers = {
      "Accept": "application/vnd.github+json",
      "Authorization": "Bearer " + cfg.token,
      "X-GitHub-Api-Version": "2022-11-28"
    };
    if (opts.body) headers["Content-Type"] = "application/json";
    return fetch(API + caminho, { method: opts.method || "GET", headers: headers, body: opts.body, cache: "no-store" })
      .then(function (r) {
        if (!r.ok) {
          return r.text().then(function (t) {
            var e = new Error("HTTP " + r.status); e.status = r.status; e.corpo = t;
            e.limite = r.headers.get("x-ratelimit-remaining") === "0";
            throw e;
          });
        }
        return r.status === 204 ? null : r.json();
      });
  }

  function lerRemoto() {
    return api("/gists/" + cfg.gistId).then(function (g) {
      var f = g.files && g.files[FICHEIRO];
      if (!f) { var e = new Error("sem ficheiro"); e.status = 404; throw e; }
      if (!f.truncated) return JSON.parse(f.content);
      return fetch(f.raw_url, { cache: "no-store" }).then(function (r) { return r.json(); });
    });
  }

  function escreverRemoto(dados) {
    var files = {}; files[FICHEIRO] = { content: JSON.stringify(dados) };
    return api("/gists/" + cfg.gistId, { method: "PATCH", body: JSON.stringify({ files: files }) });
  }

  function mensagemErro(e) {
    if (e instanceof TypeError || (typeof navigator !== "undefined" && navigator.onLine === false)) return ["offline", "Sem internet. As alterações ficam guardadas neste aparelho e sincronizam quando voltar a ligação."];
    if (e.status === 401) return ["erro", "O token do GitHub não é válido ou expirou. Cria um novo e liga outra vez."];
    if (e.status === 403 && e.limite) return ["erro", "O GitHub limitou os pedidos por agora. Tenta daqui a uma hora."];
    if (e.status === 403) return ["erro", "O token não tem permissão para gists. Cria um token com a permissão \"Gists: Read and write\"."];
    if (e.status === 404) return ["erro", "Não encontrei o gist com os dados. Desliga e volta a ligar a sincronização."];
    return ["erro", "A sincronização falhou (" + (e.status || e.message) + "). Volta a tentar mais tarde."];
  }

  /* Liga a sincronização: valida o token, procura um gist já existente (do outro aparelho) ou cria um novo. */
  function ligar(token) {
    cfg = { token: String(token || "").trim() };
    if (!cfg.token) return Promise.reject(new Error("Cola o token primeiro."));
    mudarEstado("a-sincronizar", "A verificar o token…");
    return api("/user").then(function (u) {
      cfg.login = u.login;
      return procurarGist(1);
    }).then(function (id) {
      if (id) return id;
      var files = {}; files[FICHEIRO] = { content: JSON.stringify(global.Store.exportar()) };
      return api("/gists", { method: "POST", body: JSON.stringify({ description: "Painel de Estudo: dados (não apagar)", public: false, files: files }) })
        .then(function (g) { return g.id; });
    }).then(function (id) {
      cfg.gistId = id; gravarCfg();
      return sincronizar();
    }).catch(function (e) {
      var m = e.status ? mensagemErro(e) : ["erro", e.message];
      cfg = {}; gravarCfg(); mudarEstado("desligado", m[1]);
      throw new Error(m[1]);
    });
  }

  function procurarGist(pagina) {
    return api("/gists?per_page=100&page=" + pagina).then(function (lista) {
      for (var i = 0; i < lista.length; i++) if (lista[i].files && lista[i].files[FICHEIRO]) return lista[i].id;
      if (lista.length === 100 && pagina < 5) return procurarGist(pagina + 1);
      return null;
    });
  }

  function desligar() {
    clearTimeout(temporizador);
    cfg = {}; gravarCfg(); mudarEstado("desligado", "");
  }

  /* Lê o remoto, junta com o local e, se o resultado for diferente do remoto, escreve-o. */
  function sincronizar() {
    if (!cfg.token || !cfg.gistId) return Promise.resolve();
    if (aCorrer) { outraVez = true; return Promise.resolve(); }
    aCorrer = true;
    mudarEstado("a-sincronizar", "");
    var S = global.Store;
    return lerRemoto().then(function (remoto) {
      var junto = S.merge(S.get(), remoto);
      S.substituir(junto);
      if (S.canon(S.normalizar(remoto)) !== S.canon(S.get())) return escreverRemoto(S.exportar());
    }).then(function () {
      cfg.ultima = Date.now(); gravarCfg(); mudarEstado("ok", "");
    }).catch(function (e) {
      var m = mensagemErro(e); mudarEstado(m[0], m[1]);
    }).then(function () {
      aCorrer = false;
      if (outraVez) { outraVez = false; agendar(400); }
    });
  }

  function agendar(ms) {
    if (!cfg.token) return;
    clearTimeout(temporizador);
    temporizador = setTimeout(sincronizar, ms == null ? 2500 : ms);
  }

  global.Sync = {
    ligar: ligar,
    desligar: desligar,
    agora: sincronizar,
    agendar: agendar,
    ligado: function () { return !!(cfg.token && cfg.gistId); },
    conta: function () { return cfg.login || ""; },
    estado: function () { return estado; },
    aoMudar: function (fn) { ouvintes.push(fn); }
  };
})(window);
