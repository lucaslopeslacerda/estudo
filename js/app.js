/* Painel de Estudo: interface. */
(function () {
  "use strict";

  var DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  var DIAS_C = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  var SEMANA = [1, 2, 3, 4, 5, 6, 0];
  var ESCADA = [2, 7, 21, 45, 90, 180]; // dias até à próxima revisão, por nível
  var FALHOU_DIAS = 2;
  var CORES = ["c1", "c2", "c3", "c4", "c5", "c6"];
  var VISTAS = ["hoje", "aprender", "feynman", "revisoes", "fila", "conversa", "material", "programa", "plano", "learn", "definicoes"];
  var ALIAS = { ia: "aprender" };
  var DA_IA = { aprender: "tutor", feynman: "feynman", conversa: "conversa", material: "material", programa: "programa" }; // vistas desenhadas pelo assistente.js
  function elDe(v) { return DA_IA[v] ? "ia" : v; }
  var PAGINAS = {
    hoje: ["Hoje", ""],
    aprender: ["Aprender um tema", "Estudar um tema com plano, diagnóstico e tutor, usando a matéria do teu Gemini Notebook."],
    feynman: ["Explicar (método Feynman)", "Explica um conceito por palavras tuas; a IA aponta uma falha de cada vez até ficar claro."],
    revisoes: ["Revisões", "Exercícios de temas antigos que voltam com intervalos cada vez maiores, para não esqueceres."],
    fila: ["Fila de exercícios", "Os exercícios por fazer de cada cadeira, pela ordem. Hoje vai buscar os próximos daqui."],
    conversa: ["Conversa", "Pergunta o que fazer hoje, onde estás atrasado ou pede um plano até ao teste."],
    material: ["Criar material", "Transforma apontamentos, slides ou testes antigos em guias, cartões, quizzes, mapas e exercícios."],
    programa: ["Temas das cadeiras", "Os temas de cada cadeira pela ordem da matéria, o estado de cada um e o ritmo até ao teste."],
    plano: ["Plano da semana", "O calendário do semestre: a rotina de cada dia e o que planeias estudar e quando, para todas as cadeiras."],
    learn: ["Learn to Learn", "O que os principais investigadores descobriram sobre como se aprende."],
    definicoes: ["Definições", "IA e chaves, sincronização entre aparelhos e cópias de segurança."]
  };

  /* ---------- dados iniciais (o plano combinado) ---------- */
  function semente() {
    var u = 1; // instante mínimo: qualquer alteração feita depois ganha na junção
    return {
      v: 1,
      cadeiras: {
        feele: { sigla: "FEELE", nome: "Fundamentos da Engenharia Eletrotécnica", cor: "c1", ativa: true, ordem: 1, u: u },
        mate1: { sigla: "MATE1", nome: "Matemática 1", cor: "c2", ativa: true, ordem: 2, u: u }
      },
      tarefas: {
        "seed-feele-1": { cadeira: "feele", texto: "Correção do amperímetro e voltímetro e incertezas de medição: escolher os exercícios e pô-los na fila", onde: "", feita: false, ordem: 1, u: u },
        "seed-mate1-1": { cadeira: "mate1", texto: "Séries: escolher os exercícios e pô-los na fila", onde: "", feita: false, ordem: 2, u: u }
      },
      revisoes: {
        "seed-rev-1": { cadeira: "feele", texto: "Método das correntes nos ramos: resolver um circuito", onde: "", nivel: 0, proxima: "2000-01-01", hist: [], u: u },
        "seed-rev-2": { cadeira: "mate1", texto: "Equação da reta: resolver um exercício", onde: "", nivel: 0, proxima: "2000-01-01", hist: [], u: u }
      },
      plano: {
        dias: { "0": [], "1": ["feele"], "2": ["mate1"], "3": ["mate1"], "4": ["feele"], "5": [], "6": [] },
        fixas: { "6": "Preparar o guião de FEELE" },
        novosDia: {},
        novos: 3, revisoes: 1, viraAs: 4,
        fixasFeitas: {}, u: u
      }
    };
  }

  /* ---------- utilitários ---------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "on") Object.keys(v).forEach(function (ev) { el.addEventListener(ev, v[ev]); });
      else if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else el.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) anexar(el, arguments[i]);
    return el;
  }
  function anexar(el, k) {
    if (k == null || k === false) return;
    if (Array.isArray(k)) { k.forEach(function (x) { anexar(el, x); }); return; }
    el.append(k.nodeType ? k : document.createTextNode(String(k)));
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function plano() { return Store.plano(); }

  /* O "dia de estudo" só muda às `viraAs` horas (por defeito 4h), para uma sessão depois da meia-noite contar no dia anterior. */
  function refDia() { var d = new Date(); d.setHours(d.getHours() - (plano().viraAs || 0)); return d; }
  function hoje() { return iso(refDia()); }
  function diaSemana() { return refDia().getDay(); }
  function somarDias(n) { var d = refDia(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); }
  function diff(a, b) { return Math.round((new Date(a + "T12:00:00") - new Date(b + "T12:00:00")) / 864e5); }
  function curta(s) { var p = s.split("-"); return p[2] + "/" + p[1]; }
  function quando(data) {
    var d = diff(data, hoje());
    if (d <= 0) return "hoje";
    if (d === 1) return "amanhã";
    if (d < 7) return "daqui a " + d + " dias";
    return "a " + curta(data);
  }
  function plural(n, s, p) { return n + " " + (n === 1 ? s : p); }

  function cad(id) { return Store.item("cadeiras", id); }
  function ativas() { return Store.lista("cadeiras").filter(function (c) { return c.ativa !== false; }).sort(porOrdem); }
  function porOrdem(a, b) { return (a.ordem || 0) - (b.ordem || 0); }
  function corDe(c) { return "var(--" + ((c && c.cor) || "c1") + ")"; }
  /* ---------- cadeira em foco (canto superior esquerdo) ----------
   * Com uma cadeira escolhida, o site todo fica centrado nela: Hoje, fila, revisões, Aprender, Feynman, IA.
   * Guarda-se só neste aparelho; "" = todas as cadeiras. */
  var FOCO_KEY = "painel-estudo:foco";
  function foco() {
    var id = ""; try { id = localStorage.getItem(FOCO_KEY) || ""; } catch (e) {}
    var c = id && cad(id); return c && c.ativa !== false ? id : "";
  }
  function mudarFoco(id) {
    try { if (id) localStorage.setItem(FOCO_KEY, id); else localStorage.removeItem(FOCO_KEY); } catch (e) {}
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    UI.maisUm = 0; UI.novaCad = false; mostrarVista();
  }
  function daFoco(cid) { var f = foco(); return !f || cid === f; }
  function visiveis() { var f = foco(); return f ? ativas().filter(function (c) { return c.id === f; }) : ativas(); }
  function cadeirasDoDia(d) {
    return (plano().dias[String(d)] || []).filter(function (id) { var c = cad(id); return c && c.ativa !== false; });
  }
  function novosDoDia(d) {
    var o = (plano().novosDia || {})[String(d)];
    return typeof o === "number" && o > 0 ? o : plano().novos;
  }
  function pendentes(cid) {
    return Store.lista("tarefas").filter(function (t) { return t.cadeira === cid && !t.feita; }).sort(porOrdem);
  }
  function maxOrdem() { return Store.lista("tarefas").reduce(function (m, t) { return Math.max(m, t.ordem || 0); }, 0); }
  function devidas() {
    var d = hoje();
    return Store.lista("revisoes").filter(function (r) { return r.proxima <= d && r.ultima !== d && daFoco(r.cadeira); })
      .sort(function (a, b) { return a.proxima < b.proxima ? -1 : a.proxima > b.proxima ? 1 : 0; });
  }

  /* ---------- intercalar (Rohrer, 2020): misturar temas na sessão ----------
   * Nas cadeiras com "Misturar temas" ligado, os exercícios novos e as revisões de temas anteriores
   * aparecem numa só lista, intercalados (nunca dois seguidos do mesmo tema, se possível) e sem o nome
   * do tema à vista, para treinar a escolha do método. Por omissão está ligado nas cadeiras de matemática. */
  function intercala(c) { return !!c && (c.intercalar === true || (c.intercalar == null && /^MAT/i.test(c.sigla || ""))); }
  function partesTexto(x) {
    var t = String(x.texto || ""), i = t.indexOf(":");
    return i > 0 && i <= 80 ? { tema: t.slice(0, i).trim(), resto: t.slice(i + 1).trim() } : { tema: "", resto: t };
  }
  function temaDe(x) { return (partesTexto(x).tema || x.texto || "").toLowerCase(); }
  function misturar(itens) {
    var resto = itens.slice(), out = [];
    while (resto.length) {
      var prev = out[out.length - 1], idx = -1;
      if (prev) {
        idx = resto.findIndex(function (x) { return temaDe(x.o) !== temaDe(prev.o) && x.tipo !== prev.tipo; });
        if (idx < 0) idx = resto.findIndex(function (x) { return temaDe(x.o) !== temaDe(prev.o); });
      }
      out.push(resto.splice(idx < 0 ? 0 : idx, 1)[0]);
    }
    return out;
  }
  function textoMisto(x) {
    var p = partesTexto(x);
    // só esconde o tema quando o resto identifica o exercício (ex. número, página); senão o cartão ficava sem sentido
    if (!p.tema || !/\d/.test(p.resto)) return h("div", { class: "t" }, x.texto);
    return [h("div", { class: "t" }, p.resto || x.texto),
      h("details", { class: "tema-oculto" }, h("summary", null, "Ver o tema"), h("span", { class: "small" }, p.tema))];
  }

  /* ---------- estado da interface ---------- */
  var UI = { maisUm: 0, editar: null, confirmar: {}, renderPendente: false, gemini: null, novaCad: false, mes: 0, diaSel: null, ag: null, rotinaAberta: false, irHoje: true };

  /* ---------- desfazer ---------- */
  var toastTimer = null;
  function acao(texto, fn) {
    var foto = Store.foto();
    fn();
    mostrarToast(texto, function () { Store.repor(foto); });
  }
  function mostrarToast(texto, desfazer) {
    var t = $("#toast");
    t.replaceChildren(h("span", null, texto));
    if (desfazer) t.append(h("button", { type: "button", class: "ghost", on: { click: function () { desfazer(); esconderToast(); } } }, "Desfazer"));
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(esconderToast, 7000);
  }
  function esconderToast() { $("#toast").hidden = true; }

  /* ---------- ações ---------- */
  function concluir(t, guardar) {
    acao(guardar ? "Feito e guardado para revisão." : "Feito.", function () {
      Store.lote(function () {
        Store.alterar("tarefas", t.id, { feita: true, feitaEm: hoje() });
        if (guardar) {
          Store.por("revisoes", { id: uid(), cadeira: t.cadeira, texto: t.texto, onde: t.onde || "", nivel: 0, proxima: somarDias(ESCADA[0]), hist: [], criada: hoje() });
        }
      });
    });
  }
  function desfazerFeito(t) { Store.alterar("tarefas", t.id, { feita: false, feitaEm: null }); }
  function adiar(t) {
    acao("Passou para o fim da fila.", function () { Store.alterar("tarefas", t.id, { ordem: maxOrdem() + 1 }); });
  }
  function responder(r, ok) {
    var nivel = ok ? Math.min((r.nivel || 0) + 1, ESCADA.length - 1) : 0;
    var dias = ok ? ESCADA[nivel] : FALHOU_DIAS;
    var hist = (r.hist || []).concat([{ d: hoje(), ok: ok }]).slice(-20);
    acao(ok ? "Boa! Volta " + quando(somarDias(dias)) + "." : "Volta daqui a " + FALHOU_DIAS + " dias.", function () {
      Store.alterar("revisoes", r.id, { nivel: nivel, proxima: somarDias(dias), ultima: hoje(), hist: hist });
    });
  }
  function adiarRevisao(r) {
    acao("Revisão passada para amanhã.", function () { Store.alterar("revisoes", r.id, { proxima: somarDias(1) }); });
  }

  /* ---------- peças ---------- */
  function chip(cid) {
    var c = cad(cid) || Store.get().cadeiras[cid];
    return h("span", { class: "chip", style: "--cc:" + corDe(c) }, h("i"), c && c.sigla ? c.sigla : "?");
  }
  /* "Onde está" aceita texto e um link juntos, ex.: "Sebenta 2, p. 14 https://…sharepoint.com/…". */
  function separarLink(txt) {
    var t = String(txt || "").trim();
    var m = t.match(/https:\/\/\S+/i);
    if (!m) return { texto: t, link: "" };
    return { texto: t.replace(m[0], "").replace(/[\s·,;:–-]+$/, "").replace(/^[\s·,;:–-]+/, "").trim(), link: m[0] };
  }
  function onde(txt, pequeno) {
    var o = separarLink(txt);
    if (!o.texto && !o.link) return pequeno ? null : h("div", { class: "where vazio" }, "Sem local indicado. Carrega em Editar para dizer onde está.");
    return h("div", { class: "where" + (pequeno ? " small" : "") },
      o.texto ? [h("span", { class: "pin", "aria-hidden": "true" }), h("span", null, o.texto)] : null,
      o.link ? h("a", { href: o.link, target: "_blank", rel: "noopener", class: "abrir" }, pequeno ? "Abrir ↗" : "Abrir no OneDrive ↗") : null);
  }
  function botao(texto, cls, fn, extra) {
    var a = { type: "button", class: cls || "", on: { click: fn } };
    if (extra) Object.keys(extra).forEach(function (k) { a[k] = extra[k]; });
    return h("button", a, texto);
  }
  function botaoApagar(chave, fn) {
    var armado = !!UI.confirmar[chave];
    return botao(armado ? "Apagar?" : "Apagar", "ghost danger", function () {
      if (armado) { delete UI.confirmar[chave]; fn(); return; }
      UI.confirmar[chave] = true; render();
      setTimeout(function () { if (UI.confirmar[chave]) { delete UI.confirmar[chave]; render(); } }, 3500);
    });
  }

  /* Formulário de edição, no sítio do item. */
  function formEditar(coll, it, campos) {
    var f = h("form", { class: "edit" });
    campos.forEach(function (c) {
      var id = "ed-" + c.k;
      var input = c.k === "cadeira"
        ? h("select", { id: id }, Store.lista("cadeiras").sort(porOrdem).map(function (x) { return h("option", { value: x.id, selected: x.id === it.cadeira }, x.sigla); }))
        : h("input", { type: "text", id: id, value: it[c.k] || "", placeholder: c.ph || "" });
      f.append(h("div", { class: "field" }, h("label", { class: "label", for: id }, c.l), input));
    });
    f.append(h("div", { class: "row" },
      h("button", { type: "submit", class: "primary" }, "Guardar"),
      botao("Cancelar", "ghost", function () { UI.editar = null; render(); })));
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var patch = {};
      campos.forEach(function (c) { patch[c.k] = $("#ed-" + c.k, f).value.trim(); });
      if (campos.some(function (c) { return c.k === "texto"; }) && !patch.texto) return;
      if (document.activeElement) document.activeElement.blur();
      UI.editar = null;
      acao("Alterado.", function () { Store.alterar(coll, it.id, patch); });
    });
    setTimeout(function () { var i = f.querySelector("input"); if (i) i.focus(); }, 0);
    return f;
  }
  function aEditar(coll, id) { return UI.editar && UI.editar.coll === coll && UI.editar.id === id; }
  function editarBtn(coll, id) { return botao("Editar", "ghost", function () { UI.editar = { coll: coll, id: id }; render(); }); }
  var CAMPOS_T = [{ k: "texto", l: "Exercício" }, { k: "onde", l: "Onde está (página e, se quiseres, o link do OneDrive)", ph: "Sebenta 2, p. 14 https://…" }, { k: "cadeira", l: "Cadeira" }];
  var CAMPOS_R = [{ k: "texto", l: "Exercício" }, { k: "onde", l: "Onde estão o enunciado e a resolução (página e link)", ph: "Caderno 3, p. 22, resolução p. 40 https://…" }, { k: "cadeira", l: "Cadeira" }];

  /* ---------- Gemini Notebook ---------- */
  var GUIAO_ORIGINAL =
    "Dos cadernos de exercícios deste notebook, escolhe {n} exercícios sobre «{tema}», do mais simples para o mais difícil.\n" +
    "Usa só exercícios que existem nas fontes: nunca inventes exercícios nem números de exercícios. Se não houver {n}, dá os que houver.\n" +
    "Responde só com uma linha por exercício, sem mais texto, exatamente neste formato:\n" +
    "{tema}: ex. NÚMERO | NOME DO CADERNO, p. PÁGINA";
  function guiao(tema, n, c) {
    return (plano().guiao || GUIAO_ORIGINAL).split("{tema}").join(tema).split("{n}").join(String(n)).split("{cadeira}").join(c ? c.nome : "");
  }
  /* Converte a resposta do Gemini em exercícios: uma linha por exercício, "texto | onde". */
  function lerResposta(txt) {
    return String(txt || "").split(/\r?\n/).map(function (l) {
      l = l.replace(/\s*\[\d+(?:\s*[-,–]\s*\d+)*\]/g, "")           // citações [1], [2, 3]
        .replace(/^\s*(?:[-*•·]|\d+[.)])\s+/, "")                 // marcadores de lista
        .replace(/\*\*|__|`/g, "").trim();
      if (!l || /^(aqui|segue|claro|com base)/i.test(l)) return null;
      var partes = l.split(/\s+\|\s+/);
      return { texto: partes[0].trim(), onde: partes.slice(1).join(" | ").trim() };
    }).filter(function (x) { return x && x.texto; });
  }
  function copiar(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(texto);
    return Promise.reject(new Error("sem área de transferência"));
  }
  /* Onde colar o guião: o notebook da cadeira ou o chat de outra IA (com os cadernos carregados lá). */
  var DESTINOS = {
    notebook: { nome: "Gemini Notebook (notebook da cadeira)", url: "https://notebooklm.google.com/" },
    chatgpt: { nome: "ChatGPT", url: "https://chatgpt.com/" },
    claude: { nome: "Claude", url: "https://claude.ai/new" },
    qwen: { nome: "Qwen", url: "https://chat.qwen.ai/" },
    deepseek: { nome: "DeepSeek", url: "https://chat.deepseek.com/" },
    gemini: { nome: "Gemini (chat)", url: "https://gemini.google.com/app" }
  };
  function destino() { try { var d = localStorage.getItem("estudo-destino"); return DESTINOS[d] ? d : "notebook"; } catch (e) { return "notebook"; } }
  function painelGemini(c) {
    var g = UI.gemini, dest = destino(), D = DESTINOS[dest], nb = dest === "notebook";
    var nPadrao = novosDoDia(diaSemana());
    var box = h("div", { class: "gemini card" });
    box.append(h("div", { class: "row" }, h("h3", null, "Pedir exercícios à IA"), h("span", { class: "spacer" }),
      botao("Fechar", "ghost", function () { UI.gemini = null; render(); })));
    var fDest = h("select", { id: "gm-dest", on: { change: function (e) { try { localStorage.setItem("estudo-destino", e.target.value); } catch (er) {} render(); } } },
      Object.keys(DESTINOS).map(function (k) { var o = h("option", { value: k }, DESTINOS[k].nome); if (k === dest) o.selected = true; return o; }));
    box.append(h("div", { class: "field" }, h("label", { class: "label", for: "gm-dest" }, "Onde perguntar"), fDest));
    if (!nb) box.append(h("p", { class: "hint" }, "Usa uma conversa ou projeto do " + D.nome + " onde já tenhas carregado os cadernos de exercícios de " + c.sigla + ", senão a IA não sabe as páginas. O " + D.nome + " no site usa a tua conta normal (não a chave da API)."));
    if (nb && !c.notebook) {
      box.append(h("p", { class: "hint" }, "Primeiro guarda o link do notebook de " + c.sigla + ": abre-o no Gemini Notebook, copia o endereço e cola-o em ",
        h("a", { href: "#plano" }, "Plano → Cadeiras → Editar"), ". Sem link, o guião é copiado na mesma e abres o notebook à mão."));
    }
    var fTema = h("input", { type: "text", id: "gm-tema", value: g.tema || "", placeholder: "Incertezas de medição", autocomplete: "off",
      on: { input: function (e) { g.tema = e.target.value; } } });
    var fN = h("input", { type: "number", id: "gm-n", min: "1", max: "15", inputmode: "numeric", value: String(g.n || nPadrao),
      on: { input: function (e) { g.n = parseInt(e.target.value, 10) || nPadrao; } } });
    box.append(h("div", { class: "fields" },
      h("div", { class: "field grow" }, h("label", { class: "label", for: "gm-tema" }, "1. Tema"), fTema),
      h("div", { class: "field narrow" }, h("label", { class: "label", for: "gm-n" }, "Quantos"), fN)));
    var msg = h("span", { class: "hint", role: "status" }, g.msg || "");
    var abrirAttrs = { class: "button-like primary", target: "_blank", rel: "noopener", href: nb ? (c.notebook || D.url) : D.url,
      on: { click: function (e) {
        var tema = fTema.value.trim();
        if (!tema) { e.preventDefault(); g.msg = "Escreve o tema primeiro."; msg.textContent = g.msg; fTema.focus(); return; }
        g.tema = tema; g.n = parseInt(fN.value, 10) || nPadrao;
        var texto = guiao(tema, g.n, c);
        copiar(texto).then(function () { g.msg = "Guião copiado. Cola-o no chat (toque longo → Colar)."; msg.textContent = g.msg; },
          function () { g.copiaManual = texto; g.msg = "Não deu para copiar sozinho: copia o guião abaixo."; render(); });
      } } };
    box.append(h("div", { class: "row" }, h("a", abrirAttrs, nb ? (c.notebook ? "2. Copiar guião e abrir o notebook ↗" : "2. Copiar guião e abrir o Gemini Notebook ↗") : "2. Copiar guião e abrir o " + D.nome + " ↗"), msg));
    if (g.copiaManual) box.append(h("textarea", { readonly: true, rows: "5", class: "mono small", "aria-label": "Guião para copiar" }, g.copiaManual));
    var fResp = h("textarea", { id: "gm-resp", rows: "5", placeholder: "Incertezas de medição: ex. 3 | Caderno de Exercícios 2, p. 14\nIncertezas de medição: ex. 5 | Caderno de Exercícios 2, p. 15",
      on: { input: function (e) { g.resp = e.target.value; } } });
    fResp.value = g.resp || "";
    box.append(h("div", { class: "field" }, h("label", { class: "label", for: "gm-resp" }, "3. Cola aqui a resposta"), fResp));
    box.append(h("div", { class: "row" }, botao("4. Pôr estes exercícios na fila", "primary", function () {
      var itens = lerResposta(fResp.value);
      if (!itens.length) { g.msg = "Não encontrei exercícios na resposta. Cola as linhas que a IA devolveu."; msg.textContent = g.msg; fResp.focus(); return; }
      if (document.activeElement) document.activeElement.blur();
      var base = maxOrdem() + 1;
      UI.gemini = null;
      acao(plural(itens.length, "exercício adicionado", "exercícios adicionados") + " à fila de " + c.sigla + ".", function () {
        Store.lote(function () {
          itens.forEach(function (it, i) {
            Store.por("tarefas", { id: uid() + i, cadeira: c.id, texto: it.texto, onde: it.onde, feita: false, ordem: base + i, criada: hoje(), origem: "gemini" });
          });
        });
      });
    }), h("span", { class: "hint" }, "Confirma as páginas de cada exercício antes de colar.")));
    return box;
  }

  /* ---------- render ---------- */
  function aEscrever() {
    var a = document.activeElement;
    return a && (a.tagName === "TEXTAREA" || a.tagName === "SELECT" || (a.tagName === "INPUT" && a.type !== "checkbox" && a.type !== "file"));
  }
  function render() {
    // enquanto se escreve num campo, não se redesenha (perdia-se o texto); fica para quando o campo perder o foco
    if (aEscrever()) { UI.renderPendente = true; renderSync(); if (!$("#foco").contains(document.activeElement)) renderFoco(); return; }
    UI.renderPendente = false;
    renderFoco();
    renderCabecalho();
    var v = vistaAtual();
    if (v === "hoje") renderHoje();
    if (v === "fila") renderFila();
    if (v === "revisoes") renderRevisoes();
    if (v === "plano") renderPlano();
    if (DA_IA[v] && window.Assistente) window.Assistente.render(API, DA_IA[v]);
    renderBadges();
    if (v === "definicoes") renderDefinicoes();
    renderSelects();
  }
  document.addEventListener("focusout", function () { setTimeout(function () { if (UI.renderPendente && !aEscrever()) render(); }, 0); });

  function diasAtivos() {
    var s = {};
    Store.lista("tarefas").forEach(function (t) { if (t.feita && t.feitaEm) s[t.feitaEm] = 1; });
    Store.lista("revisoes").forEach(function (r) { (r.hist || []).forEach(function (x) { s[x.d] = 1; }); });
    Object.keys(plano().fixasFeitas || {}).forEach(function (d) { s[d] = 1; });
    return s;
  }

  function renderCabecalho() {
    var d = diaSemana(), ref = refDia();
    var cads = foco() ? [foco()] : cadeirasDoDia(d);
    $("#weekday").textContent = DIAS[d] + ", " + pad(ref.getDate()) + "/" + pad(ref.getMonth() + 1);
    $("#headline").textContent = cads.length ? cads.map(function (id) { return cad(id).sigla; }).join(" + ")
      : plano().fixas[String(d)] ? "Tarefa fixa" : "Dia livre";

    var ativos = diasAtivos();
    var seg = refDia(); seg.setHours(12, 0, 0, 0); seg.setDate(seg.getDate() - ((d + 6) % 7));
    var wk = $("#week"); wk.replaceChildren();
    SEMANA.forEach(function (i, n) {
      var dia = new Date(seg); dia.setDate(seg.getDate() + n);
      var data = iso(dia);
      var ids = cadeirasDoDia(i), fx = plano().fixas[String(i)];
      var txt = ids.length ? ids.map(function (x) { return cad(x).sigla; }).join("+") : fx ? "Fixa" : "Livre";
      wk.append(h("div", { class: "wd" + (i === d ? " today" : ""), title: DIAS[i] + (ativos[data] ? ": estudaste" : "") },
        h("div", { class: "d" }, DIAS_C[i]),
        h("div", { class: "s", style: ids.length ? "color:" + corDe(cad(ids[0])) : "color:var(--muted)" }, txt),
        h("div", { class: "dot" + (ativos[data] ? " on" : "") })));
    });
    renderSync();
  }

  function renderSync() {
    var e = Sync.estado(), el = $("#sync");
    var txt = "", cls = "";
    if (!Sync.ligado()) { txt = "Só neste aparelho"; cls = "off"; }
    else if (e.tipo === "a-sincronizar") { txt = "A sincronizar…"; cls = "busy"; }
    else if (e.tipo === "ok") { var t = new Date(e.quando); txt = "Sincronizado " + pad(t.getHours()) + ":" + pad(t.getMinutes()); cls = "ok"; }
    else if (e.tipo === "offline") { txt = "Sem internet"; cls = "warn"; }
    else if (e.tipo === "erro") { txt = "Erro na sincronização"; cls = "err"; }
    else { txt = "Sincronização ligada"; cls = "ok"; }
    el.className = "sync " + cls;
    el.replaceChildren(h("i"), txt);
    el.title = e.msg || txt;
  }

  /* HOJE */
  function renderHoje() {
    var d = diaSemana(), data = hoje(), cads = foco() ? [foco()] : cadeirasDoDia(d), livre = cads.length === 0;
    var box = $("#v-hoje"); box.replaceChildren();

    if (Store.erroAoGravar()) box.append(h("div", { class: "notice" }, "Este browser não deixou guardar os dados. Se estás numa janela privada, abre a app numa janela normal."));
    if (Sync.estado().tipo === "erro") box.append(h("div", { class: "notice" }, Sync.estado().msg, " ", h("a", { href: "#definicoes" }, "Abrir Definições")));

    // tarefa fixa
    var fx = plano().fixas[String(d)];
    if (fx) {
      var feita = !!(plano().fixasFeitas || {})[data];
      box.append(h("div", { class: "card fixed" + (feita ? " done" : "") },
        h("div", { class: "label" }, "Tarefa fixa de " + DIAS[d].toLowerCase()),
        h("div", { class: "t" }, fx),
        h("div", { class: "row" }, botao(feita ? "Desfazer" : "Feito", feita ? "ghost" : "primary", function () {
          var ff = Object.assign({}, plano().fixasFeitas || {});
          if (feita) delete ff[data]; else ff[data] = true;
          // guardar só os últimos 120 dias
          var lim = somarDias(-120); Object.keys(ff).forEach(function (k) { if (k < lim) delete ff[k]; });
          Store.alterarPlano({ fixasFeitas: ff });
        }))));
    }

    // o que planeaste no calendário para hoje (de todas as cadeiras: o calendário é universal)
    var planos = agendaDoDia(data);
    if (planos.length) {
      var secP = h("section", null, h("div", { class: "sec-head" }, h("h2", null, "Planeado para hoje"), h("a", { href: "#plano", class: "small" }, "Calendário")));
      planos.forEach(function (a) {
        var c = a.cadeira && cad(a.cadeira), ok = agFeito(a, data);
        secP.append(h("div", { class: "ag-item" + (ok ? " feito" : ""), style: "--c:" + (c ? corDe(c) : "var(--muted)") },
          botao(ok ? "✓" : "", "ag-check", function () { marcarAg(a, data); }, { "aria-label": ok ? "Marcar como por fazer" : "Marcar como feito", "aria-pressed": ok ? "true" : "false" }),
          h("div", { class: "body" }, h("div", { class: "t" }, a.texto), h("div", { class: "hint small" }, [horas(a), c ? c.sigla : "Geral"].filter(Boolean).join(" · ")))));
      });
      box.append(secP);
    }

    var misto = !livre && cads.every(function (id) { return intercala(cad(id)); });
    var N = novosDoDia(d);
    var mix = null;
    if (misto) {
      // revisões destas cadeiras: as devidas, de temas diferentes do que está a ser estudado; pelo menos metade de N
      var filasM = cads.map(pendentes), atual = {};
      filasM.forEach(function (f) { if (f[0]) atual[temaDe(f[0])] = true; });
      var feitasM = Store.lista("revisoes").filter(function (r) { return r.ultima === data && cads.indexOf(r.cadeira) >= 0; });
      var alvo = Math.max(plano().revisoes, Math.ceil(N / 2));
      var dueM = devidas().filter(function (r) { return cads.indexOf(r.cadeira) >= 0; })
        .sort(function (a, b) { return (atual[temaDe(a)] ? 1 : 0) - (atual[temaDe(b)] ? 1 : 0); });
      var escolhidas = [], vistos = {};
      dueM.forEach(function (r) { if (escolhidas.length < alvo - feitasM.length && !vistos[temaDe(r)]) { vistos[temaDe(r)] = true; escolhidas.push(r); } });
      dueM.forEach(function (r) { if (escolhidas.length < alvo - feitasM.length && escolhidas.indexOf(r) < 0) escolhidas.push(r); });
      if (!dueM.length && !feitasM.length) {
        // nada devido: antecipa a próxima revisão de outro tema, para haver sempre mistura
        var futura = Store.lista("revisoes").filter(function (r) { return cads.indexOf(r.cadeira) >= 0 && r.proxima > data && !atual[temaDe(r)]; })
          .sort(function (a, b) { return a.proxima < b.proxima ? -1 : 1; })[0];
        if (futura) escolhidas.push(futura);
      }
      mix = { feitas: feitasM, escolhidas: escolhidas, nRev: feitasM.length + escolhidas.length };
    }

    // 1. revisão
    var due = misto ? devidas().filter(function (r) { return cads.indexOf(r.cadeira) < 0; }) : devidas();
    var feitasHoje = Store.lista("revisoes").filter(function (r) { return r.ultima === data && daFoco(r.cadeira) && !(misto && cads.indexOf(r.cadeira) >= 0); });
    var quota = livre ? Math.max(plano().revisoes, Math.min(due.length + feitasHoje.length, 5)) : misto ? Math.max(0, plano().revisoes - mix.nRev) : plano().revisoes;
    var ordenadas = due.slice().sort(function (a, b) {
      return (cads.indexOf(b.cadeira) >= 0 ? 1 : 0) - (cads.indexOf(a.cadeira) >= 0 ? 1 : 0);
    });
    var mostrar = ordenadas.slice(0, Math.max(0, quota - feitasHoje.length));
    var sec1 = h("section", null, h("div", { class: "sec-head" },
      h("h2", null, livre ? "Revisões em atraso" : "1. Revisão"),
      due.length ? h("span", { class: "hint" }, plural(due.length, "em atraso", "em atraso")) : null));
    if (quota > 0 || (misto && feitasHoje.length)) {
      feitasHoje.forEach(function (r) { sec1.append(cartaoRevisao(r, true)); });
      mostrar.forEach(function (r) { sec1.append(cartaoRevisao(r, false)); });
      if (!mostrar.length && !feitasHoje.length) {
        var todas = Store.lista("revisoes").filter(function (r) { return daFoco(r.cadeira); }).sort(function (a, b) { return a.proxima < b.proxima ? -1 : 1; });
        var prox = todas[0];
        sec1.append(h("div", { class: "empty" },
          todas.length ? "Sem revisões para hoje. A próxima é " + quando(prox.proxima) + "." :
            "Ainda não há exercícios de revisão. Quando acabares um exercício, carrega em \"Feito + revisão\". Também podes juntar temas antigos no separador Revisões.",
          prox ? h("div", { class: "row", style: "margin-top:8px" }, botao("Fazer já a próxima", "", function () {
            Store.alterar("revisoes", prox.id, { proxima: data });
          })) : null));
      } else if (!mostrar.length && due.length) {
        sec1.append(h("p", { class: "hint" }, "Revisão do dia feita. " + plural(due.length, "fica", "ficam") + " para o dia livre."));
      }
      box.append(sec1);
    }

    // conceitos para explicar de memória (Aprender → FASTER)
    if (window.FASTER) {
      var conc = Store.lista("tutor").map(function (it) { return { it: it, d: FASTER.devidos(it, data) }; })
        .filter(function (x) { return x.d.length && cad(x.it.cadeira) && cad(x.it.cadeira).ativa !== false && daFoco(x.it.cadeira); })
        .sort(function (a, b) { return (cads.indexOf(b.it.cadeira) >= 0 ? 1 : 0) - (cads.indexOf(a.it.cadeira) >= 0 ? 1 : 0); });
      if (conc.length) {
        var nC = conc.reduce(function (m, x) { return m + x.d.length; }, 0);
        var secC = h("section", null, h("div", { class: "sec-head" }, h("h2", null, "Explicar de memória"), h("span", { class: "hint" }, plural(nC, "conceito", "conceitos"))),
          h("p", { class: "hint" }, "Antes de abrir os apontamentos, explica cada conceito por palavras tuas (ou resolve um mini-exercício). O tutor faz isto no início da sessão do tema."));
        conc.forEach(function (x) {
          secC.append(h("div", { class: "card review" }, h("div", { class: "row" }, chip(x.it.cadeira), h("b", null, x.it.tema)),
            h("div", { class: "t" }, x.d.map(function (c) { return c.nome; }).join(" · ")),
            h("div", { class: "row" }, botao("Explicar «" + x.d[0].nome + "» (Feynman)", "", function () { if (window.Assistente) window.Assistente.abrirFeynman(x.it.cadeira, x.it.tema, x.d[0].nome, API); }),
              botao("Abrir o tema", "ghost", function () { if (window.Assistente) window.Assistente.abrirTutor(x.it.cadeira, x.it.tema, API); }))));
        });
        box.append(secC);
      }
    }

    // 2. exercícios novos
    var sec2 = h("section");
    box.append(sec2);
    if (livre) {
      sec2.append(h("div", { class: "sec-head" }, h("h2", null, "Se sobrar tempo")));
      var algum = false;
      ativas().forEach(function (c) { var p = pendentes(c.id)[0]; if (p) { algum = true; sec2.append(cartaoTarefa(p)); } });
      if (!algum) sec2.append(h("div", { class: "empty" }, "A fila está vazia. ", h("a", { href: "#fila" }, "Adicionar exercícios")));
      return;
    }
    var feitos = Store.lista("tarefas").filter(function (t) { return t.feita && t.feitaEm === data && cads.indexOf(t.cadeira) >= 0; }).sort(porOrdem);
    var filas = cads.map(pendentes), prox2 = [];
    for (var i = 0; prox2.length < 100 && filas.some(function (f) { return f.length > i; }); i++) filas.forEach(function (f) { if (f[i]) prox2.push(f[i]); });
    var falta = Math.max(0, N - feitos.length) + UI.maisUm;
    sec2.append(h("div", { class: "sec-head" }, h("h2", null, "2. Exercícios novos"), h("span", { class: "hint mono" }, Math.min(feitos.length, N) + " de " + N)));
    sec2.append(h("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(N), "aria-valuenow": String(Math.min(feitos.length, N)) },
      h("div", { style: "width:" + Math.min(100, feitos.length / N * 100) + "%" })));
    if (misto) {
      sec2.replaceChildren(h("div", { class: "sec-head" }, h("h2", null, "Exercícios misturados"),
        h("span", { class: "hint mono" }, Math.min(feitos.length, N) + " de " + N + " novos · " + plural(mix.nRev, "revisão", "revisões"))),
        h("p", { class: "hint" }, "Novos e revisões de temas anteriores, intercalados (Rohrer). Antes de resolver cada um, identifica qual é o tema e o método; o tema está escondido de propósito."),
        h("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(N), "aria-valuenow": String(Math.min(feitos.length, N)) },
          h("div", { style: "width:" + Math.min(100, feitos.length / N * 100) + "%" })));
      var itens = feitos.concat(prox2.slice(0, falta)).map(function (t) { return { tipo: "n", o: t }; })
        .concat(mix.feitas.concat(mix.escolhidas).map(function (r) { return { tipo: "r", o: r }; }));
      misturar(itens).forEach(function (x) {
        sec2.append(x.tipo === "n" ? cartaoTarefa(x.o, true) : cartaoRevisao(x.o, x.o.ultima === data, true));
      });
    } else {
      feitos.forEach(function (t) { sec2.append(cartaoTarefa(t)); });
      prox2.slice(0, falta).forEach(function (t) { sec2.append(cartaoTarefa(t)); });
    }
    if (feitos.length >= N && falta === 0) {
      sec2.append(h("div", { class: "card complete" }, h("div", { class: "t" }, "Sessão completa."),
        prox2.length ? h("div", { class: "row" }, botao("Fazer mais um", "", function () { UI.maisUm++; render(); })) : null));
    }
    if (!prox2.length && feitos.length < N) {
      sec2.append(h("div", { class: "empty" }, "Não há exercícios na fila de " + cads.map(function (x) { return cad(x).sigla; }).join(" e ") + ". ",
        h("a", { href: "#fila", on: { click: function () { UI.gemini = { cid: cads[0] }; } } }, "Pedir exercícios à IA")));
    }
  }

  function cartaoRevisao(r, feita, misto) {
    if (aEditar("revisoes", r.id)) return h("div", { class: "card review" }, formEditar("revisoes", r, CAMPOS_R));
    var c = Store.get().cadeiras[r.cadeira];
    var atraso = diff(hoje(), r.proxima);
    var n = (r.hist || []).length;
    var ultimo = n ? r.hist[n - 1] : null;
    return h("div", { class: "card review" + (feita ? " done" : "") },
      h("div", { class: "row" }, chip(r.cadeira),
        h("span", { class: "chip pill-warn mono" }, (n + (feita ? 0 : 1)) + ".ª revisão"),
        !feita && atraso > 0 && r.proxima > "2000-01-01" ? h("span", { class: "hint small" }, plural(atraso, "dia de atraso", "dias de atraso")) : null,
        c && c.ativa === false ? h("span", { class: "hint small" }, "cadeira arquivada") : null),
      misto ? textoMisto(r) : h("div", { class: "t" }, r.texto),
      onde(r.onde),
      feita
        ? h("div", { class: "row" }, h("span", { class: "hint" }, (ultimo && ultimo.ok ? "Conseguiste. " : "Não saiu. ") + "Volta " + quando(r.proxima) + "."))
        : [h("p", { class: "hint" }, "Resolve do zero, com o formulário ao lado, como no teste. Só no fim vês a resolução."),
           h("div", { class: "row" },
             botao("Consegui", "ok", function () { responder(r, true); }),
             botao("Não consegui", "warn", function () { responder(r, false); }),
             h("span", { class: "spacer" }),
             editarBtn("revisoes", r.id),
             botao("Amanhã", "ghost", function () { adiarRevisao(r); }, { title: "Passa esta revisão para amanhã" }))]);
  }

  function cartaoTarefa(t, misto) {
    if (aEditar("tarefas", t.id)) return h("div", { class: "card" }, formEditar("tarefas", t, CAMPOS_T));
    return h("div", { class: "card" + (t.feita ? " done" : "") },
      h("div", { class: "row" }, chip(t.cadeira), misto ? h("span", { class: "chip mono" }, "novo") : null),
      misto ? textoMisto(t) : h("div", { class: "t" }, t.texto),
      t.feita ? null : onde(t.onde),
      t.feita
        ? h("div", { class: "row" }, botao("Desfazer", "ghost", function () { desfazerFeito(t); }))
        : h("div", { class: "row" },
            botao("Feito", "primary", function () { concluir(t, false); }),
            botao("Feito + revisão", "", function () { concluir(t, true); }, { title: "Marca como feito e guarda o exercício para o rever mais tarde" }),
            h("span", { class: "spacer" }),
            editarBtn("tarefas", t.id),
            botao("Adiar", "ghost", function () { adiar(t); }, { title: "Manda para o fim da fila" })));
  }

  /* FILA */
  function renderFila() {
    var box = $("#fila-list"); box.replaceChildren();
    var ac = visiveis();
    if (!ac.length) { box.append(h("div", { class: "empty" }, "Ainda não há cadeiras. ", h("a", { href: "#plano" }, "Adicionar cadeiras"))); return; }
    ac.forEach(function (c) {
      var p = pendentes(c.id);
      var sec = h("section", null, h("div", { class: "sec-head" },
        h("h2", { style: "color:" + corDe(c) }, c.sigla, h("span", { class: "muted sub" }, " · " + c.nome)),
        h("span", { class: "hint mono" }, plural(p.length, "na fila", "na fila"))));
      if (UI.gemini && UI.gemini.cid === c.id) sec.append(painelGemini(c));
      else sec.append(h("div", { class: "row" }, botao("Pedir exercícios à IA", "", function () { UI.gemini = { cid: c.id }; render(); })));
      var lista = h("div", { class: "list" });
      if (!p.length) lista.append(h("div", { class: "empty" }, "Fila vazia."));
      p.forEach(function (t, idx) {
        if (aEditar("tarefas", t.id)) { lista.append(h("div", { class: "item editing" }, formEditar("tarefas", t, CAMPOS_T))); return; }
        lista.append(h("div", { class: "item" },
          h("span", { class: "pos mono" }, String(idx + 1)),
          h("div", { class: "body" }, h("div", { class: "t" }, t.texto),
            onde(t.onde, true)),
          h("div", { class: "acts" },
            botao("↑", "ghost", function () { trocar(p[idx - 1], t); }, { "aria-label": "Subir", disabled: idx === 0 }),
            botao("↓", "ghost", function () { trocar(t, p[idx + 1]); }, { "aria-label": "Descer", disabled: idx === p.length - 1 }),
            editarBtn("tarefas", t.id),
            botaoApagar("t" + t.id, function () { acao("Apagado.", function () { Store.apagar("tarefas", t.id); }); }))));
      });
      sec.append(lista);
      var feitos = Store.lista("tarefas").filter(function (t) { return t.cadeira === c.id && t.feita; })
        .sort(function (a, b) { return (b.feitaEm || "") < (a.feitaEm || "") ? -1 : (b.feitaEm || "") > (a.feitaEm || "") ? 1 : b.u - a.u; });
      if (feitos.length) {
        var det = h("details", { class: "feitos" }, h("summary", null, plural(feitos.length, "feito", "feitos")));
        var l2 = h("div", { class: "list" });
        feitos.slice(0, 30).forEach(function (t) {
          l2.append(h("div", { class: "item done" },
            h("span", { class: "pos mono" }, t.feitaEm ? curta(t.feitaEm) : ""),
            h("div", { class: "body" }, h("div", { class: "t" }, t.texto)),
            h("div", { class: "acts" },
              botao("Voltar à fila", "ghost", function () { Store.alterar("tarefas", t.id, { feita: false, feitaEm: null, ordem: maxOrdem() + 1 }); }),
              botaoApagar("f" + t.id, function () { Store.apagar("tarefas", t.id); }))));
        });
        if (feitos.length > 30) l2.append(h("p", { class: "hint small" }, "Mostram-se os 30 mais recentes."));
        det.append(l2);
        sec.append(det);
      }
      box.append(sec);
    });
  }
  function trocar(a, b) {
    if (!a || !b) return;
    var oa = a.ordem || 0, ob = b.ordem || 0;
    if (oa === ob) ob = oa + 1;
    Store.lote(function () {
      Store.alterar("tarefas", a.id, { ordem: ob });
      Store.alterar("tarefas", b.id, { ordem: oa });
    });
  }

  /* REVISÕES */
  function renderRevisoes() {
    var box = $("#rev-list"); box.replaceChildren();
    var todas = Store.lista("revisoes").filter(function (r) { return daFoco(r.cadeira); }).sort(function (a, b) { return a.proxima < b.proxima ? -1 : a.proxima > b.proxima ? 1 : 0; });
    $("#rev-total").textContent = plural(todas.length, "exercício", "exercícios");
    if (!todas.length) { box.append(h("div", { class: "empty" }, "Sem exercícios de revisão.")); return; }
    todas.forEach(function (r) {
      if (aEditar("revisoes", r.id)) { box.append(h("div", { class: "item editing" }, formEditar("revisoes", r, CAMPOS_R))); return; }
      var q = quando(r.proxima);
      box.append(h("div", { class: "item" },
        h("div", { class: "body" },
          h("div", { class: "row" }, chip(r.cadeira), h("span", { class: "chip mono" + (q === "hoje" ? " pill-warn" : "") }, q),
            h("span", { class: "hist", "aria-label": "Histórico" }, (r.hist || []).slice(-8).map(function (x) {
              return h("i", { class: x.ok ? "ok" : "no", title: curta(x.d) + (x.ok ? ": conseguiste" : ": não saiu") });
            }))),
          h("div", { class: "t" }, r.texto),
          onde(r.onde, true)),
        h("div", { class: "acts" }, editarBtn("revisoes", r.id),
          botaoApagar("r" + r.id, function () { acao("Revisão apagada.", function () { Store.apagar("revisoes", r.id); }); }))));
    });
  }

  /* PLANO */
  function renderPlano() {
    renderCalendario();
    $("#p-novos").value = plano().novos;
    $("#p-rev").value = plano().revisoes;
    $("#p-vira").value = String(plano().viraAs || 0);
    $("#p-guiao").value = plano().guiao || GUIAO_ORIGINAL;

    var cl = $("#cad-list"); cl.replaceChildren();
    var todas = Store.lista("cadeiras").sort(function (a, b) { return ((a.ativa === false) - (b.ativa === false)) || porOrdem(a, b); });
    if (!todas.length) cl.append(h("div", { class: "empty" }, "Ainda não há cadeiras."));
    todas.forEach(function (c) {
      if (aEditar("cadeiras", c.id)) {
        cl.append(h("div", { class: "item editing" }, formEditar("cadeiras", c, [{ k: "sigla", l: "Sigla" }, { k: "nome", l: "Nome" }, { k: "notebook", l: "Link do notebook no Gemini Notebook", ph: "https://notebooklm.google.com/notebook/…" }])));
        return;
      }
      var usada = Store.lista("tarefas").some(function (t) { return t.cadeira === c.id; }) || Store.lista("revisoes").some(function (r) { return r.cadeira === c.id; });
      cl.append(h("div", { class: "item" + (c.ativa === false ? " arquivada" : "") },
        h("div", { class: "body" },
          h("div", { class: "t" }, c.sigla, h("span", { class: "muted" }, " · " + c.nome), c.ativa === false ? h("span", { class: "chip", style: "margin-left:6px" }, "arquivada") : null),
          /^https:\/\//i.test(c.notebook || "") ? h("a", { class: "small", href: c.notebook, target: "_blank", rel: "noopener" }, "Notebook ligado ↗") : h("span", { class: "hint small" }, "Sem notebook ligado"),
          h("div", { class: "swatches" }, CORES.map(function (k) {
            return botao("", "sw", function () { Store.alterar("cadeiras", c.id, { cor: k }); },
              { "aria-label": "Cor " + (CORES.indexOf(k) + 1), "aria-pressed": c.cor === k ? "true" : "false", style: "background:var(--" + k + ")" });
          }))),
        h("div", { class: "acts" },
          botao(intercala(c) ? "Misturar temas: sim" : "Misturar temas: não", "ghost", function () {
            acao(intercala(c) ? "Já não mistura temas." : "Passa a misturar temas nas sessões.", function () { Store.alterar("cadeiras", c.id, { intercalar: !intercala(c) }); });
          }, { title: "Intercalar (Rohrer): mistura exercícios novos com revisões de temas anteriores na sessão do dia, sem mostrar o tema" }),
          editarBtn("cadeiras", c.id),
          botao(c.ativa === false ? "Reativar" : "Arquivar", "ghost", function () {
            acao(c.ativa === false ? "Cadeira reativada." : "Cadeira arquivada.", function () { Store.alterar("cadeiras", c.id, { ativa: c.ativa === false }); });
          }),
          usada ? null : botaoApagar("c" + c.id, function () { acao("Cadeira apagada.", function () { Store.apagar("cadeiras", c.id); }); }))));
    });
  }

  /* ---------- CALENDÁRIO (Plano da semana) ----------
   * Mês com a semana atual em destaque. Cada dia mostra as cadeiras da rotina semanal e o que
   * planeaste (coleção "agenda": { cadeira, texto, data, inicio, fim, semanal, feito, feitos{data} }).
   * É universal: mostra todas as cadeiras, mesmo com uma cadeira em foco. */
  var MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  function dataDe(s) { return new Date(s + "T12:00:00"); }
  function diaDe(s) { return dataDe(s).getDay(); }
  function agendaDoDia(d) {
    var wd = diaDe(d);
    return Store.lista("agenda").filter(function (a) {
      return a.semanal ? a.data <= d && diaDe(a.data) === wd && !(a.fimRep && d > a.fimRep) : a.data === d;
    }).sort(function (a, b) { return (a.inicio || "99") < (b.inicio || "99") ? -1 : (a.inicio || "99") > (b.inicio || "99") ? 1 : (a.u - b.u); });
  }
  function agFeito(a, d) { return a.semanal ? !!(a.feitos || {})[d] : !!a.feito; }
  function marcarAg(a, d) {
    if (a.semanal) { var f = Object.assign({}, a.feitos || {}); if (f[d]) delete f[d]; else f[d] = true; Store.alterar("agenda", a.id, { feitos: f }); }
    else Store.alterar("agenda", a.id, { feito: !a.feito });
  }
  function horas(a) { return a.inicio ? a.inicio + (a.fim ? "–" + a.fim : "") : ""; }
  function nomeDia(d) { var x = dataDe(d); return DIAS[x.getDay()] + ", " + x.getDate() + " de " + MESES[x.getMonth()]; }
  function agForm() {
    if (!UI.ag) UI.ag = { id: null, cadeira: foco() || "", texto: "", data: UI.diaSel || hoje(), inicio: "", fim: "", semanal: false, erro: "" };
    return UI.ag;
  }

  var CAL_INICIO = "2026-10-01"; // início do semestre: o calendário mostra todos os dias desde aqui
  function feitosNoDia(d) {
    return Store.lista("tarefas").filter(function (t) { return t.feita && t.feitaEm === d; }).length +
      Store.lista("revisoes").reduce(function (m, r) { return m + (r.hist || []).filter(function (x) { return x.d === d; }).length; }, 0);
  }
  function renderCalendario() {
    var box = $("#calendario"); if (!box) return;
    var antigo = $("#cal-scroll"), scrollAntes = antigo ? antigo.scrollTop : null;
    box.replaceChildren();
    var hj = hoje(), sel = UI.diaSel || hj;
    var segHoje = dataDe(hj); segHoje.setDate(segHoje.getDate() - ((segHoje.getDay() + 6) % 7));
    var semanaAtual = iso(segHoje);
    var d0 = dataDe(CAL_INICIO); d0.setDate(d0.getDate() - ((d0.getDay() + 6) % 7)); // segunda da semana de 1 de outubro
    var fim = dataDe(hj); fim.setDate(1); fim.setMonth(fim.getMonth() + 3 + UI.mes); fim.setDate(0); // até ao fim do 2.º mês seguinte (época de exames), + os que pedires
    if (sel > iso(fim)) { fim = dataDe(sel); fim.setMonth(fim.getMonth() + 1); fim.setDate(0); }
    var fimIso = iso(fim);

    var main = h("div", { class: "cal-main" });
    var ini = dataDe(CAL_INICIO);
    main.append(h("div", { class: "cal-nav" },
      h("h2", null, MESES[ini.getMonth()].charAt(0).toUpperCase() + MESES[ini.getMonth()].slice(1) + " " + ini.getFullYear() + " – " + MESES[fim.getMonth()].charAt(0).toUpperCase() + MESES[fim.getMonth()].slice(1) + " " + fim.getFullYear()),
      h("span", { class: "spacer" }),
      botao("Esta semana", "", function () { UI.diaSel = hj; if (UI.ag && !UI.ag.id) UI.ag.data = hj; UI.irHoje = true; renderCalendario(); })));
    var scroll = h("div", { class: "cal-scroll", id: "cal-scroll" });
    var grid = h("div", { class: "cal-grid", role: "grid" });
    grid.append(h("div", { class: "cal-row cal-head", role: "row" }, SEMANA.map(function (i) { return h("div", { role: "columnheader" }, DIAS_C[i]); })));
    var linhaAtual = null;
    while (iso(d0) <= fimIso) {
      var segIso = iso(d0), atual = segIso === semanaAtual;
      var row = h("div", { class: "cal-row" + (atual ? " semana-atual" : "") + (segIso < semanaAtual ? " semana-passada" : ""), role: "row", "data-semana": segIso });
      if (atual) { row.append(h("span", { class: "cal-tag" }, "Esta semana")); linhaAtual = row; }
      for (var k = 0; k < 7; k++) {
        var di = iso(d0);
        row.append(celula(di, d0.getDay(), d0.getDate(), di < CAL_INICIO || di > fimIso, di === hj, di === sel));
        d0.setDate(d0.getDate() + 1);
      }
      grid.append(row);
    }
    scroll.append(grid);
    main.append(scroll, h("div", { class: "row" },
      h("p", { class: "hint small", style: "margin:0" }, "As cadeiras de cada dia vêm da rotina semanal; o resto é o que planeaste. Nos dias que passaram, ✓ é o número de exercícios e revisões que fizeste. Toca num dia para o ver e planear."),
      h("span", { class: "spacer" }), botao("Mais um mês", "ghost small", function () { UI.mes++; renderCalendario(); })));
    box.append(main, painelDia(sel));
    // posição: na primeira vez (ou em "Esta semana") vai para a semana atual; depois mantém onde estavas
    if (scrollAntes != null && !UI.irHoje) scroll.scrollTop = scrollAntes;
    else if (linhaAtual) { var ant = linhaAtual.previousSibling; scroll.scrollTop = Math.max(0, (ant && ant.dataset && ant.dataset.semana ? ant.offsetTop : linhaAtual.offsetTop) - grid.firstChild.offsetHeight - 6); } // a semana anterior fica à vista por cima
    UI.irHoje = false;
  }

  function celula(di, wd, n, fora, eHoje, eSel) {
    var ids = cadeirasDoDia(wd), fx = plano().fixas[String(wd)], itens = agendaDoDia(di);
    var cel = h("button", { type: "button", role: "gridcell", class: "cal-cell" + (fora ? " fora" : "") + (n === 1 ? " dia1" : "") + (eHoje ? " hoje" : "") + (eSel ? " sel" : "") + (di < hoje() ? " passado" : ""),
      "aria-label": nomeDia(di) + (ids.length ? ": " + ids.map(function (x) { return cad(x).sigla; }).join(", ") : "") + (itens.length ? ", " + plural(itens.length, "plano", "planos") : ""),
      "aria-pressed": eSel ? "true" : "false",
      on: { click: function () { UI.diaSel = di; var f = agForm(); if (!f.id) f.data = di; renderCalendario(); if (window.innerWidth < 1100) { var p = $("#cal-side"); if (p) p.scrollIntoView({ behavior: "smooth", block: "start" }); } } } },
      h("span", { class: "cal-n" }, n === 1 ? "1 " + MESES[dataDe(di).getMonth()].slice(0, 3) : String(n)));
    if (di < hoje() && !fora) { var nf = feitosNoDia(di); if (nf) cel.append(h("span", { class: "cal-feitos", title: plural(nf, "exercício feito", "exercícios feitos") }, "✓" + nf)); }
    var rot = h("div", { class: "cal-rot" }, ids.map(function (x) { return h("span", { class: "cal-cad", style: "--c:" + corDe(cad(x)) }, cad(x).sigla); }),
      fx ? h("span", { class: "cal-fixa", title: "Tarefa fixa: " + fx }, "★") : null);
    cel.append(rot);
    var lista = h("div", { class: "cal-itens" });
    itens.slice(0, 3).forEach(function (a) {
      var c = a.cadeira && cad(a.cadeira);
      lista.append(h("span", { class: "cal-item" + (agFeito(a, di) ? " feito" : ""), style: "--c:" + (c ? corDe(c) : "var(--muted)") },
        a.inicio ? h("b", null, a.inicio + " ") : null, a.texto));
    });
    if (itens.length > 3) lista.append(h("span", { class: "cal-mais" }, "+" + (itens.length - 3)));
    cel.append(lista);
    if (itens.length) cel.append(h("span", { class: "cal-dots", "aria-hidden": "true" }, itens.slice(0, 4).map(function (a) { var c = a.cadeira && cad(a.cadeira); return h("i", { style: "background:" + (c ? corDe(c) : "var(--muted)") }); })));
    return cel;
  }

  function painelDia(d) {
    var wd = diaSemanaDe(d), side = h("aside", { class: "cal-side", id: "cal-side" });
    side.append(h("div", { class: "cal-side-head" }, h("h2", null, nomeDia(d)), d === hoje() ? h("span", { class: "chip pill-warn" }, "hoje") : null));

    // o que está planeado
    var itens = agendaDoDia(d);
    var sec = h("div", { class: "stack-s" }, h("div", { class: "label" }, "Planeado"));
    if (!itens.length) sec.append(h("p", { class: "hint small" }, "Nada planeado para este dia."));
    itens.forEach(function (a) {
      var c = a.cadeira && cad(a.cadeira), ok = agFeito(a, d);
      sec.append(h("div", { class: "ag-item" + (ok ? " feito" : ""), style: "--c:" + (c ? corDe(c) : "var(--muted)") },
        botao(ok ? "✓" : "", "ag-check", function () { marcarAg(a, d); }, { "aria-label": ok ? "Marcar como por fazer" : "Marcar como feito", "aria-pressed": ok ? "true" : "false" }),
        h("div", { class: "body" }, h("div", { class: "t" }, a.texto),
          h("div", { class: "hint small" }, [horas(a), c ? c.sigla : "Geral", a.semanal ? "todas as " + DIAS[wd].toLowerCase() + "s" : ""].filter(Boolean).join(" · "))),
        h("div", { class: "acts" },
          botao("Editar", "ghost small", function () {
            UI.ag = { id: a.id, cadeira: a.cadeira || "", texto: a.texto, data: a.data, inicio: a.inicio || "", fim: a.fim || "", semanal: !!a.semanal, erro: "" };
            renderCalendario(); var t = $("#ag-texto"); if (t) t.focus();
          }),
          a.semanal && a.data < d ? botao("Parar aqui", "ghost small", function () {
            acao("Deixa de se repetir a partir deste dia.", function () { Store.alterar("agenda", a.id, { fimRep: somarDe(d, -1) }); });
          }, { title: "Deixa de se repetir a partir deste dia (os dias anteriores ficam)" }) : botaoApagar("ag" + a.id, function () { acao("Apagado.", function () { Store.apagar("agenda", a.id); if (UI.ag && UI.ag.id === a.id) UI.ag = null; }); }))));
    });
    side.append(sec);

    // formulário: o que vou estudar e quando
    var f = agForm();
    var opts = [h("option", { value: "" }, "Geral")].concat(ativas().map(function (c) { return h("option", { value: c.id }, c.sigla); }));
    var selC = h("select", { id: "ag-cad", on: { change: function (e) { f.cadeira = e.target.value; } } }, opts); selC.value = f.cadeira;
    function inp(id, tipo, k, extra) {
      var a = { type: tipo, id: id, value: f[k] || "", on: { input: function (e) { f[k] = e.target.value; } } };
      Object.keys(extra || {}).forEach(function (x) { a[x] = extra[x]; });
      return h("input", a);
    }
    var form = h("form", { class: "ag-form stack-s", on: { submit: function (e) {
      e.preventDefault();
      f.texto = $("#ag-texto").value.trim(); f.data = $("#ag-data").value; f.inicio = $("#ag-ini").value; f.fim = $("#ag-fim").value; f.cadeira = $("#ag-cad").value; f.semanal = $("#ag-sem").checked;
      if (!f.texto) { f.erro = "Escreve o que vais estudar."; renderCalendario(); $("#ag-texto").focus(); return; }
      if (!f.data) { f.erro = "Escolhe o dia."; renderCalendario(); return; }
      if (f.inicio && f.fim && f.fim <= f.inicio) { f.erro = "A hora de fim tem de ser depois da de início."; renderCalendario(); return; }
      var dados = { cadeira: f.cadeira, texto: f.texto, data: f.data, inicio: f.inicio, fim: f.fim, semanal: f.semanal };
      document.activeElement.blur();
      var editar = f.id;
      UI.ag = null; UI.diaSel = f.data;
      if (editar) Store.alterar("agenda", editar, dados);
      else Store.por("agenda", Object.assign({ id: uid(), feito: false, criada: hoje() }, dados));
      mostrarToast(editar ? "Guardado." : "Planeado para " + nomeDia(dados.data).toLowerCase() + (dados.inicio ? " às " + dados.inicio : "") + ".");
    } } },
      h("h3", null, f.id ? "Editar o plano" : "O que vou estudar e quando"),
      h("div", { class: "field" }, h("label", { class: "label", for: "ag-texto" }, "O quê"),
        inp("ag-texto", "text", "texto", { placeholder: "Ex.: Séries — fazer 5 exercícios da ficha 3", autocomplete: "off" })),
      h("div", { class: "fields" },
        h("div", { class: "field" }, h("label", { class: "label", for: "ag-cad" }, "Cadeira"), selC),
        h("div", { class: "field" }, h("label", { class: "label", for: "ag-data" }, "Dia"), inp("ag-data", "date", "data"))),
      h("div", { class: "fields" },
        h("div", { class: "field" }, h("label", { class: "label", for: "ag-ini" }, "Das"), inp("ag-ini", "time", "inicio", { step: "300" })),
        h("div", { class: "field" }, h("label", { class: "label", for: "ag-fim" }, "Às"), inp("ag-fim", "time", "fim", { step: "300" }))),
      h("label", { class: "check" }, h("input", { type: "checkbox", id: "ag-sem", checked: f.semanal || null, on: { change: function (e) { f.semanal = e.target.checked; } } }), " Repetir todas as semanas"),
      h("div", { class: "row" }, h("button", { type: "submit", class: "primary" }, f.id ? "Guardar" : "Adicionar ao calendário"),
        f.id || f.texto ? botao("Cancelar", "ghost", function () { UI.ag = null; renderCalendario(); }) : null),
      f.erro ? h("p", { class: "hint small erro", role: "alert" }, f.erro) : null);
    side.append(h("div", { class: "card ag-card" }, form));

    // rotina semanal deste dia
    var sel = plano().dias[String(wd)] || [], nd = (plano().novosDia || {})[String(wd)];
    var rot = h("details", { class: "cal-rotina", open: UI.rotinaAberta || null, on: { toggle: function (e) { UI.rotinaAberta = e.target.open; } } },
      h("summary", null, "Rotina de " + DIAS[wd].toLowerCase() + " ", h("span", { class: "hint small" }, "(repete-se todas as semanas)")),
      h("div", { class: "stack-s" },
        h("div", { class: "label" }, "Cadeiras deste dia"),
        h("div", { class: "row" }, ativas().length ? ativas().map(function (c) {
          return botao(c.sigla, "toggle", function () {
            var dias = JSON.parse(JSON.stringify(plano().dias)), cur = dias[String(wd)] || [];
            dias[String(wd)] = cur.indexOf(c.id) >= 0 ? cur.filter(function (x) { return x !== c.id; }) : cur.concat(c.id);
            Store.alterarPlano({ dias: dias });
          }, { "aria-pressed": sel.indexOf(c.id) >= 0 ? "true" : "false" });
        }) : h("span", { class: "hint" }, "Sem cadeiras")),
        h("p", { class: "hint small" }, "Sem cadeira é dia livre: o Hoje mostra as revisões em atraso e o próximo exercício de cada cadeira."),
        h("div", { class: "fields" },
          h("div", { class: "field grow" }, h("label", { class: "label", for: "fx-" + wd }, "Tarefa fixa"),
            h("input", { type: "text", id: "fx-" + wd, placeholder: "Opcional", value: plano().fixas[String(wd)] || "", on: { change: function (e) {
              var fixas = Object.assign({}, plano().fixas), v = e.target.value.trim();
              if (v) fixas[String(wd)] = v; else delete fixas[String(wd)];
              Store.alterarPlano({ fixas: fixas });
            } } })),
          sel.length ? h("div", { class: "field narrow" }, h("label", { class: "label", for: "nd-" + wd }, "Exercícios"),
            h("input", { type: "number", id: "nd-" + wd, min: "1", max: "10", inputmode: "numeric", placeholder: String(plano().novos), value: typeof nd === "number" ? String(nd) : "", on: { change: function (e) {
              var m = Object.assign({}, plano().novosDia || {}), v = parseInt(e.target.value, 10);
              if (v > 0) m[String(wd)] = Math.min(10, v); else delete m[String(wd)];
              Store.alterarPlano({ novosDia: m });
            } } })) : null)));
    side.append(rot);
    return side;
  }
  function diaSemanaDe(d) { return diaDe(d); }
  function somarDe(d, n) { var x = dataDe(d); x.setDate(x.getDate() + n); return iso(x); }

  /* DEFINIÇÕES */
  function renderDefinicoes() {
    var ligado = Sync.ligado();
    $("#sync-off").hidden = ligado;
    $("#sync-on").hidden = !ligado;
    var e = Sync.estado();
    $("#sync-conta").textContent = Sync.conta() ? "Ligado à conta GitHub " + Sync.conta() + "." : "";
    var t = e.quando ? new Date(e.quando) : null;
    $("#sync-ultima").textContent = e.tipo === "a-sincronizar" ? "A sincronizar…" :
      e.tipo === "ok" && t ? "Última sincronização: " + pad(t.getDate()) + "/" + pad(t.getMonth() + 1) + " às " + pad(t.getHours()) + ":" + pad(t.getMinutes()) + "." :
      e.msg || "";
    $("#sync-msg").textContent = !ligado && e.msg ? e.msg : "";
    $("#instalar-ios").hidden = !(/iPad|iPhone|Macintosh/.test(navigator.userAgent) && "ontouchend" in document) || window.matchMedia("(display-mode: standalone)").matches;
  }

  function renderSelects() {
    ["#ft-cad", "#fr-cad"].forEach(function (sid) {
      var s = $(sid); if (!s || document.activeElement === s) return;
      var cur = s.value;
      var opts = foco() ? visiveis() : sid === "#fr-cad" ? Store.lista("cadeiras").sort(porOrdem) : ativas();
      s.replaceChildren.apply(s, opts.map(function (c) { return h("option", { value: c.id }, c.sigla + (c.ativa === false ? " (arquivada)" : "")); }));
      if (opts.some(function (c) { return c.id === cur; })) s.value = cur;
      else { var dc = foco() || cadeirasDoDia(diaSemana())[0]; if (dc) s.value = dc; }
    });
  }

  function criarCadeira(sigla, nome) {
    var base = sigla.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "cadeira";
    var id = base; while (Store.get().cadeiras[id]) id = base + "-" + Math.random().toString(36).slice(2, 5);
    var usadas = Store.lista("cadeiras").map(function (x) { return x.cor; });
    Store.por("cadeiras", { id: id, sigla: sigla, nome: nome || sigla, cor: CORES.filter(function (k) { return usadas.indexOf(k) < 0; })[0] || "c1", ativa: true, ordem: Store.lista("cadeiras").length + 1 });
    return id;
  }

  /* Seletor da cadeira em foco, no topo do menu lateral */
  function renderFoco() {
    var box = $("#foco"); if (!box || box.contains(document.activeElement) && UI.novaCad) return;
    box.replaceChildren();
    var f = foco(), c = f && cad(f);
    box.style.setProperty("--foco-cor", c ? corDe(c) : "var(--line)");
    var sel = h("select", { id: "foco-sel", "aria-label": "Cadeira em foco", on: { change: function (e) {
      var v = e.target.value;
      if (v === "+") { UI.novaCad = true; e.target.value = f; renderFoco(); var i = $("#foco-sigla"); if (i) i.focus(); return; }
      mudarFoco(v);
    } } },
      h("option", { value: "", selected: !f }, "Todas as cadeiras"),
      ativas().map(function (x) { return h("option", { value: x.id, selected: x.id === f, title: x.nome }, x.sigla); }),
      h("option", { value: "+" }, "＋ Adicionar cadeira…"));
    box.append(h("label", { class: "label", for: "foco-sel" }, "Cadeira"), sel);
    if (UI.novaCad) {
      var msg = h("p", { class: "hint small", id: "foco-msg" });
      var form = h("form", { class: "foco-nova", on: { submit: function (e) {
        e.preventDefault();
        var sg = $("#foco-sigla").value.trim(), nm = $("#foco-nome").value.trim();
        if (!sg) { msg.textContent = "Escreve a sigla (ex.: ALGAN)."; $("#foco-sigla").focus(); return; }
        document.activeElement.blur(); UI.novaCad = false;
        var id = criarCadeira(sg, nm);
        mudarFoco(id);
        mostrarToast(sg + " adicionada e em foco. Em Plano da semana escolhes os dias em que a estudas.");
      } } },
        h("input", { type: "text", id: "foco-sigla", placeholder: "Sigla (ex.: ALGAN)", autocomplete: "off", maxlength: "12", "aria-label": "Sigla da cadeira" }),
        h("input", { type: "text", id: "foco-nome", placeholder: "Nome (opcional)", autocomplete: "off", "aria-label": "Nome da cadeira" }),
        h("div", { class: "row" }, h("button", { type: "submit", class: "primary small" }, "Adicionar"),
          botao("Cancelar", "ghost small", function () { UI.novaCad = false; renderFoco(); })), msg);
      box.append(form);
    } else if (c) {
      box.append(h("p", { class: "hint small foco-info" }, c.nome + ". O site mostra só esta cadeira. ", h("a", { href: "#", on: { click: function (e) { e.preventDefault(); mudarFoco(""); } } }, "Ver todas")));
    }
  }

  /* ---------- formulários fixos ---------- */
  function ligarFormularios() {
    $("#f-tarefa").addEventListener("submit", function (e) {
      e.preventDefault();
      var c = $("#ft-cad").value, ondeV = $("#ft-onde").value.trim();
      var linhas = $("#ft-txt").value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
      var msg = $("#ft-msg");
      if (!c) { msg.textContent = "Cria primeiro uma cadeira no separador Plano."; return; }
      if (!linhas.length) { msg.textContent = "Escreve pelo menos um exercício."; $("#ft-txt").focus(); return; }
      var base = maxOrdem() + 1;
      document.activeElement.blur();
      Store.lote(function () {
        linhas.forEach(function (l, i) { Store.por("tarefas", { id: uid() + i, cadeira: c, texto: l, onde: ondeV, feita: false, ordem: base + i, criada: hoje() }); });
      });
      $("#ft-txt").value = "";
      msg.textContent = plural(linhas.length, "exercício adicionado", "exercícios adicionados") + " à fila de " + cad(c).sigla + ".";
    });
    $("#f-rev").addEventListener("submit", function (e) {
      e.preventDefault();
      var c = $("#fr-cad").value, txt = $("#fr-txt").value.trim(), msg = $("#fr-msg");
      if (!c || !txt) { msg.textContent = "Escolhe a cadeira e escreve o exercício."; return; }
      document.activeElement.blur();
      Store.por("revisoes", { id: uid(), cadeira: c, texto: txt, onde: $("#fr-onde").value.trim(), nivel: 0, proxima: hoje(), hist: [], criada: hoje() });
      $("#fr-txt").value = ""; $("#fr-onde").value = "";
      msg.textContent = "Adicionado. Aparece já na próxima sessão.";
    });
    $("#f-cad").addEventListener("submit", function (e) {
      e.preventDefault();
      var sigla = $("#fc-sigla").value.trim(), nome = $("#fc-nome").value.trim(), msg = $("#fc-msg");
      if (!sigla) { msg.textContent = "Escreve a sigla."; return; }
      document.activeElement.blur();
      criarCadeira(sigla, nome);
      $("#fc-sigla").value = ""; $("#fc-nome").value = "";
      msg.textContent = sigla + " adicionada. Escolhe acima em que dias a estudas.";
    });
    $("#p-novos").addEventListener("change", function (e) { Store.alterarPlano({ novos: Math.max(1, Math.min(10, parseInt(e.target.value, 10) || 3)) }); });
    $("#p-rev").addEventListener("change", function (e) { Store.alterarPlano({ revisoes: Math.max(0, Math.min(5, parseInt(e.target.value, 10) || 0)) }); });
    $("#p-vira").addEventListener("change", function (e) { Store.alterarPlano({ viraAs: parseInt(e.target.value, 10) || 0 }); });
    $("#p-guiao").addEventListener("change", function (e) {
      var v = e.target.value.trim();
      Store.alterarPlano({ guiao: !v || v === GUIAO_ORIGINAL ? "" : v });
    });
    $("#p-guiao-repor").addEventListener("click", function () { $("#p-guiao").value = GUIAO_ORIGINAL; Store.alterarPlano({ guiao: "" }); mostrarToast("Guião original reposto."); });

    $("#f-sync").addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = $("#f-sync button[type=submit]"), msg = $("#sync-msg");
      btn.disabled = true; msg.textContent = "A ligar…";
      Sync.ligar($("#sync-token").value).then(function () {
        $("#sync-token").value = ""; msg.textContent = "";
        mostrarToast("Sincronização ligada.");
      }).catch(function (err) { msg.textContent = err.message; })
        .then(function () { btn.disabled = false; render(); });
    });
    $("#sync-agora").addEventListener("click", function () { Sync.agora(); });
    if (window.IA) IA.montarDefinicoes($("#ia-def"), function () { if (DA_IA[vistaAtual()]) render(); });
    $("#sync-desligar").addEventListener("click", function () {
      var b = $("#sync-desligar");
      if (b.dataset.armado) { Sync.desligar(); delete b.dataset.armado; b.textContent = "Desligar"; render(); return; }
      b.dataset.armado = "1"; b.textContent = "Confirmar: desligar";
      setTimeout(function () { delete b.dataset.armado; b.textContent = "Desligar"; }, 4000);
    });
    $("#exportar").addEventListener("click", function () {
      var blob = new Blob([JSON.stringify(Store.exportar(), null, 1)], { type: "application/json" });
      var a = h("a", { href: URL.createObjectURL(blob), download: "painel-estudo-" + hoje() + ".json" });
      document.body.append(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    });
    $("#importar").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var dados = JSON.parse(r.result);
          if (!dados || typeof dados !== "object" || !("tarefas" in dados || "revisoes" in dados)) throw new Error();
          acao("Cópia importada e junta aos dados atuais.", function () { Store.juntar(dados); });
        } catch (err) { mostrarToast("Esse ficheiro não é uma cópia do Painel de Estudo."); }
        e.target.value = "";
      };
      r.readAsText(f);
    });
  }

  /* ---------- vistas ---------- */
  function vistaAtual() { var v = location.hash.slice(1); v = ALIAS[v] || v; return VISTAS.indexOf(v) >= 0 ? v : "hoje"; }
  function mostrarVista() {
    var v = vistaAtual();
    if (ALIAS[location.hash.slice(1)]) history.replaceState(null, "", "#" + v);
    ["hoje", "fila", "revisoes", "plano", "ia", "learn", "definicoes"].forEach(function (n) { $("#v-" + n).hidden = n !== elDe(v); });
    document.querySelectorAll("nav.menu a").forEach(function (a) {
      if (a.dataset.view === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    $("#top-hoje").hidden = v !== "hoje";
    document.body.classList.toggle("largo", v === "plano");
    if (v === "plano") { UI.diaSel = UI.diaSel || hoje(); UI.irHoje = true; }
    $("#pagehead").hidden = v === "hoje";
    $("#ph-t").textContent = PAGINAS[v][0]; $("#ph-d").textContent = PAGINAS[v][1];
    $("#mb-title").textContent = PAGINAS[v][0] + (foco() ? " · " + cad(foco()).sigla : "");
    document.title = (v === "hoje" ? "" : PAGINAS[v][0] + " · ") + "Painel de Estudo";
    fecharMenu();
    UI.editar = null; UI.maisUm = v === "hoje" ? UI.maisUm : 0; if (v !== "fila") UI.gemini = null; esconderToast();
    render();
    window.scrollTo(0, 0);
  }

  /* ---------- Learn to Learn: separadores ---------- */
  function mostrarLearn(tab) {
    document.querySelectorAll(".learn-tab").forEach(function (b) { b.setAttribute("aria-selected", b.dataset.tab === tab ? "true" : "false"); });
    ["todos", "ebbinghaus", "roediger", "bjork", "weinstein", "oakley"].forEach(function (t) { var el = document.getElementById("learn-" + t); if (el) el.hidden = t !== tab; });
    try { sessionStorage.setItem("learnTab", tab); } catch (e) {}
  }
  document.querySelectorAll(".learn-tab").forEach(function (b) { b.addEventListener("click", function () { mostrarLearn(b.dataset.tab); window.scrollTo(0, 0); }); });
  try { var lt = sessionStorage.getItem("learnTab"); if (lt) mostrarLearn(lt); } catch (e) {}

  /* ---------- menu lateral ---------- */
  function abrirMenu() { document.body.classList.add("menu-aberto"); var a = $("nav.menu a[aria-current]") || $("nav.menu a"); if (a) a.focus(); }
  function fecharMenu() { document.body.classList.remove("menu-aberto"); }
  $("#abrir-menu").addEventListener("click", abrirMenu);
  $("#fechar-menu").addEventListener("click", fecharMenu);
  $("#scrim").addEventListener("click", fecharMenu);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") fecharMenu(); });
  function renderBadges() {
    var hojeD = hoje();
    var nRev = devidas().length;
    var nConc = window.FASTER ? Store.lista("tutor").filter(function (it) { return daFoco(it.cadeira); }).reduce(function (m, it) { return m + FASTER.devidos(it, hojeD).length; }, 0) : 0;
    $("#b-revisoes").textContent = nRev ? String(nRev) : ""; $("#b-revisoes").title = nRev ? nRev + " para hoje" : "";
    $("#b-aprender").textContent = nConc ? String(nConc) : ""; $("#b-aprender").title = nConc ? nConc + " conceitos para explicar de memória" : "";
  }

  /* ---------- API para o separador Assistente (js/assistente.js) ---------- */
  var API = {
    h: h, $: $, Store: Store, hoje: hoje, uid: uid, render: render, acao: acao, toast: mostrarToast, botao: botao, botaoApagar: botaoApagar,
    ativas: visiveis, todasAtivas: ativas, foco: foco, daFoco: daFoco, cad: cad, chip: chip, corDe: corDe, plural: plural, maxOrdem: maxOrdem, cadeirasDoDia: cadeirasDoDia,
    diaSemana: diaSemana, DIAS: DIAS, pendentes: pendentes, devidas: devidas, somarDias: somarDias, diff: diff, curta: curta, copiar: copiar,
    pedirExercicios: function (cid, tema) {
      UI.gemini = { cid: cid, tema: tema || "" };
      if (vistaAtual() === "fila") render(); else location.hash = "#fila";
    }
  };

  /* ---------- arranque ---------- */
  Store.init(semente);
  Store.aoMudar(function (origem) { if (origem === "local") Sync.agendar(); render(); });
  Sync.aoMudar(function () { renderSync(); if (vistaAtual() === "definicoes") renderDefinicoes(); });
  ligarFormularios();
  window.addEventListener("hashchange", mostrarVista);
  mostrarVista();

  // sincroniza ao abrir, ao voltar à app e de 2 em 2 minutos enquanto está aberta
  if (Sync.ligado()) Sync.agora();
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { if (Sync.ligado()) Sync.agora(); render(); } });
  window.addEventListener("online", function () { if (Sync.ligado()) Sync.agora(); });
  setInterval(function () { if (!document.hidden && Sync.ligado()) Sync.agora(); }, 120000);

  // muda de dia sozinho se a app ficar aberta
  var ultimoDia = hoje();
  setInterval(function () { if (hoje() !== ultimoDia) { ultimoDia = hoje(); UI.maisUm = 0; render(); } }, 60000);

  // pede ao browser para não apagar os dados
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (r) { r.update(); }).catch(function () {});

  window.__painel = { Store: Store, hoje: hoje, render: render, lerResposta: lerResposta, guiao: guiao, API: API }; // para testes
})();
