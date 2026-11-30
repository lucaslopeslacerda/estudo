/* Painel de Estudo: separador "Assistente" (IA).
 *  - Programa: temas de cada cadeira, estado e ritmo até ao teste (ideia do learn-faster-kit)
 *  - Conversa: assistente do semestre que conhece o plano, a fila e as revisões (ideia do OpenStudy)
 *  - Material: guia de estudo, cartões + quiz + metas, mini-curso (lecture-to-study-guide, study-skills, lesson-generator)
 *  - Aprender: treino FASTER por tema (learn-faster-kit: plano de conceitos, diagnóstico, sessão com estrutura fixa,
 *    revisão espaçada por conceito, mini-testes e caderno de erros) com o tutor em várias sessões (teach)
 * Usa js/ia.js (Gemini, ChatGPT, Claude, Qwen ou DeepSeek, à escolha em Definições).
 */
(function () {
  "use strict";
  var P = null; // API do app.js (h, Store, hoje, …), recebida em render()
  var CONV_KEY = "painel-estudo:conversa";
  var ESTADOS = ["por-comecar", "a-estudar", "dominado"];
  var ESTADO_TXT = { "por-comecar": "Por começar", "a-estudar": "A estudar", "dominado": "Dominado" };

  var S = {
    sub: "programa",
    conversa: lerConversa(), conv: { texto: "", aEsperar: false, erro: "" },
    prog: { novos: {}, colar: {}, aEsperar: {}, erro: {} },
    mat: { cad: "", tema: "", tipo: "guia", texto: "", ficheiros: [], aEsperar: false, erro: "", resultado: null, abertoId: null, virados: {}, respostas: {}, verifica: {} },
    tut: { id: null, cad: "", tema: "", texto: "", imagem: null, aEsperar: false, erro: "", verCheat: false,
      plano: { texto: "", ficheiros: [] }, modo: "exame", quiz: null, semPlano: {}, verPlano: {} },
    fey: { cad: "", tema: "", conceito: "", modo: "diagnostico", auto: null, ia: "", texto: "", imagem: null, aEsperar: false, erro: "", resultado: null }
  };

  function lerConversa() { try { return JSON.parse(localStorage.getItem(CONV_KEY) || "[]") || []; } catch (e) { return []; } }
  function gravarConversa() { try { localStorage.setItem(CONV_KEY, JSON.stringify(S.conversa.slice(-40))); } catch (e) {} }

  /* ---------- utilitários ---------- */
  function h() { return P.h.apply(null, arguments); }
  function btn(txt, cls, fn, extra) { return P.botao(txt, cls, fn, extra); }
  function cads() { return P.ativas(); } // só a cadeira em foco, se houver
  function foco() { return P.foco ? P.foco() : ""; }
  function daFoco(cid) { var f = foco(); return !f || cid === f; }
  /* Ao mudar a cadeira em foco, o que estava aberto de outra cadeira fecha. */
  function sincronizarFoco() {
    var f = foco(); if (!f) return;
    var aberto = S.tut.id && P.Store.item("tutor", S.tut.id);
    if (aberto && aberto.cadeira !== f) { S.tut.id = null; S.tut.quiz = null; }
    [S.mat, S.tut, S.fey].forEach(function (x) {
      if (!x.cad) x.cad = f;
      if (x.cad !== f) { x.cad = f; x.tema = ""; x.erro = ""; x.resultado = null; if (x === S.tut) x.id = null; if (x === S.fey) { x.conceito = ""; x.texto = ""; x.imagem = null; } }
    });
  }
  function temasDe(cid) {
    return P.Store.lista("temas").filter(function (t) { return t.cadeira === cid; })
      .sort(function (a, b) { return (a.ordem || 0) - (b.ordem || 0); });
  }
  function md(texto) { var d = h("div", { class: "md" }); d.innerHTML = IA.markdown(texto); return d; }
  function semIA() {
    return h("div", { class: "notice" }, "Para usar a IA, escolhe-a (Gemini, ChatGPT, Claude, Qwen ou DeepSeek) e cola a chave em ",
      h("a", { href: "#definicoes" }, "Definições"), ". O Gemini é gratuito.");
  }
  function erroBox(msg) { return msg ? h("div", { class: "notice" }, msg) : null; }
  function campo(id, label, input) { return h("div", { class: "field grow" }, h("label", { class: "label", for: id }, label), input); }
  function selCadeira(id, valor, aoMudar) {
    var s = h("select", { id: id, on: { change: function (e) { aoMudar(e.target.value); } } },
      cads().map(function (c) { return h("option", { value: c.id, selected: c.id === valor }, c.sigla); }));
    if (!valor && cads()[0]) aoMudar(cads()[0].id);
    return s;
  }
  function tutorDe(cid, tema) {
    return P.Store.lista("tutor").filter(function (t) { return t.cadeira === cid && String(t.tema).toLowerCase() === String(tema).toLowerCase(); })[0] || null;
  }
  function datalistTemas(id, cid) {
    return h("datalist", { id: id }, temasDe(cid).map(function (t) { return h("option", { value: t.nome }); }));
  }

  /* Redesenha só este separador, mantendo o foco e o cursor (as respostas da IA chegam enquanto se escreve). */
  function redesenhar() {
    if (!P || ["aprender", "conversa", "material", "programa", "feynman", "ia"].indexOf(location.hash.slice(1)) < 0) return;
    var a = document.activeElement, id = a && a.id, s0 = null, s1 = null;
    try { s0 = a.selectionStart; s1 = a.selectionEnd; } catch (e) {}
    desenhar();
    if (id) { var n = document.getElementById(id); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) {} } }
  }

  /* ---------- contexto do semestre (para a Conversa e o Tutor) ---------- */
  function contexto() {
    var St = P.Store, hoje = P.hoje(), d = P.diaSemana(), L = [];
    var plano = St.plano();
    if (foco()) L.push("O aluno escolheu estudar agora só " + P.cad(foco()).sigla + " (" + P.cad(foco()).nome + "): centra as respostas nesta cadeira.");
    L.push("Hoje: " + P.DIAS[d] + ", " + hoje + ". Cadeira(s) de hoje: " + (P.cadeirasDoDia(d).map(function (id) { return P.cad(id).sigla; }).join(", ") || "dia livre") +
      (plano.fixas[String(d)] ? ". Tarefa fixa: " + plano.fixas[String(d)] : "") + ".");
    L.push("Plano semanal: " + [1, 2, 3, 4, 5, 6, 0].map(function (i) {
      var ids = P.cadeirasDoDia(i); return P.DIAS[i] + " " + (ids.map(function (x) { return P.cad(x).sigla; }).join("+") || (plano.fixas[String(i)] ? "fixa: " + plano.fixas[String(i)] : "livre"));
    }).join("; ") + ".");
    L.push("Sessão diária: " + plano.revisoes + " revisão(ões) + " + plano.novos + " exercícios novos.");
    var feitos7 = St.lista("tarefas").filter(function (t) { return t.feita && t.feitaEm && t.feitaEm >= P.somarDias(-7); });
    cads().forEach(function (c) {
      var ts = temasDe(c.id), fila = P.pendentes(c.id), rev = P.devidas().filter(function (r) { return r.cadeira === c.id; });
      L.push("\n## " + c.sigla + " (" + c.nome + ")" + (c.teste ? " — próximo teste/exame: " + c.teste : ""));
      if (ts.length) L.push("Temas: " + ts.map(function (t) { return t.nome + " [" + ESTADO_TXT[t.estado || "por-comecar"] + "]"; }).join("; "));
      L.push("Fila: " + fila.length + " exercícios por fazer" + (fila.length ? " (próximos: " + fila.slice(0, 5).map(function (t) { return t.texto; }).join(" · ") + ")" : "") + ".");
      L.push("Revisões em atraso: " + rev.length + ". Exercícios feitos nos últimos 7 dias: " + feitos7.filter(function (t) { return t.cadeira === c.id; }).length + ".");
    });
    return L.join("\n");
  }
  function perfil() { return (P.Store.plano().perfilIA || PERFIL_ORIGINAL).trim(); }
  var PERFIL_ORIGINAL =
    "Sou trabalhador-estudante de Engenharia Eletrotécnica e de Computadores no ISEP. Nos dias úteis tenho 1h30 a 2h para estudar; ao fim de semana tenho mais tempo.\n" +
    "Aprendo melhor de forma visual (esquemas, fluxogramas, geometria) e com exercícios do tipo dos testes, não a acumular teoria.\n" +
    "Prefiro tarefas pequenas, uma de cada vez: diz-me só o próximo passo.";

  /* =====================================================================
   * PROGRAMA (temas + estado + ritmo)
   * ===================================================================== */
  function vistaPrograma(box) {
    box.append(h("p", { class: "hint lead" }, "Os temas de cada cadeira, pela ordem da matéria. Marca cada um como ",
      h("b", null, "A estudar"), " ou ", h("b", null, "Dominado"), " (dominado = fazes os exercícios típicos sem ajuda). Com a data do teste, a app diz-te o ritmo."));
    if (!cads().length) { box.append(h("div", { class: "empty" }, "Ainda não há cadeiras. ", h("a", { href: "#plano" }, "Adicionar cadeiras"))); return; }
    cads().forEach(function (c) {
      var ts = temasDe(c.id), dom = ts.filter(function (t) { return t.estado === "dominado"; }).length;
      var sec = h("section", { class: "card prog" });
      sec.append(h("div", { class: "sec-head" },
        h("h2", { style: "color:" + P.corDe(c) }, c.sigla, h("span", { class: "muted sub" }, " · " + c.nome)),
        h("span", { class: "hint mono" }, dom + "/" + ts.length + " dominados")));
      sec.append(h("div", { class: "progress" }, h("div", { style: "width:" + (ts.length ? dom / ts.length * 100 : 0) + "%" })));
      // data do teste + ritmo
      var falta = ts.length - dom;
      var ritmo = null;
      if (c.teste) {
        var dias = P.diff(c.teste, P.hoje());
        ritmo = dias < 0 ? "O teste já passou. Atualiza a data." :
          dias === 0 ? "O teste é hoje. Boa sorte!" :
          falta === 0 ? "Todos os temas dominados. Mantém as revisões até ao teste." :
          "Faltam " + P.plural(dias, "dia", "dias") + " e " + P.plural(falta, "tema", "temas") + " por dominar: ≈ " +
          (Math.round(falta / Math.max(dias / 7, 1 / 7) * 10) / 10).toString().replace(".", ",") + " por semana.";
      }
      sec.append(h("div", { class: "row" },
        h("label", { class: "label", for: "teste-" + c.id }, "Próximo teste"),
        h("input", { type: "date", id: "teste-" + c.id, value: c.teste || "", class: "data", on: { change: function (e) { P.Store.alterar("cadeiras", c.id, { teste: e.target.value || "" }); } } }),
        ritmo ? h("span", { class: "hint" }, ritmo) : h("span", { class: "hint" }, "Sem data")));
      // lista de temas
      var lista = h("div", { class: "list" });
      if (!ts.length) lista.append(h("div", { class: "empty" }, "Sem temas. Escreve-os abaixo, um por linha, ou cola o programa da cadeira e deixa a IA organizá-lo."));
      ts.forEach(function (t, i) {
        var est = t.estado || "por-comecar";
        lista.append(h("div", { class: "item tema " + est },
          h("button", { type: "button", class: "estado-t " + est, title: "Toca para mudar o estado", on: { click: function () {
            var prox = ESTADOS[(ESTADOS.indexOf(est) + 1) % ESTADOS.length];
            P.Store.alterar("temas", t.id, { estado: prox, desde: P.hoje() });
          } } }, ESTADO_TXT[est]),
          h("div", { class: "body" }, h("div", { class: "t" }, t.nome)),
          h("div", { class: "acts" },
            btn("↑", "ghost", function () { trocar(ts[i - 1], t); }, { "aria-label": "Subir", disabled: i === 0 }),
            btn("↓", "ghost", function () { trocar(t, ts[i + 1]); }, { "aria-label": "Descer", disabled: i === ts.length - 1 }),
            btn("Exercícios", "ghost", function () { P.pedirExercicios(c.id, t.nome); }, { title: "Pedir exercícios deste tema à IA" }),
            (function () {
              var tu = tutorDe(c.id, t.nome), cs = tu && tu.conceitos || [];
              return btn(cs.length ? "Aprender " + cs.filter(function (x) { return x.feito; }).length + "/" + cs.length : "Aprender", "ghost", function () { abrirTutor(c.id, t.nome); }, { title: "Treino FASTER deste tema" });
            })(),
            btn("Material", "ghost", function () { S.sub = "material"; S.mat.cad = c.id; S.mat.tema = t.nome; S.mat.resultado = null; location.hash = "#material"; }),
            P.botaoApagar("tema" + t.id, function () { P.acao("Tema apagado.", function () { P.Store.apagar("temas", t.id); }); }))));
      });
      sec.append(lista);
      // adicionar à mão
      var tNovos = h("textarea", { id: "pn-" + c.id, rows: "2", placeholder: "Um tema por linha, pela ordem da matéria", on: { input: function (e) { S.prog.novos[c.id] = e.target.value; } } });
      tNovos.value = S.prog.novos[c.id] || "";
      sec.append(h("div", { class: "fields" }, campo("pn-" + c.id, "Adicionar temas", tNovos)));
      sec.append(h("div", { class: "row" }, btn("Adicionar", "primary", function () {
        var linhas = (S.prog.novos[c.id] || "").split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
        if (!linhas.length) return;
        juntarTemas(c.id, linhas); S.prog.novos[c.id] = ""; if (document.activeElement) document.activeElement.blur(); redesenhar();
      })));
      // organizar com IA
      var det = h("details", { class: "feitos", open: S.prog.colar[c.id] != null ? true : null });
      det.append(h("summary", null, "Colar o programa da cadeira e organizar com IA"));
      var tCol = h("textarea", { id: "pc-" + c.id, rows: "4", placeholder: "Cola aqui o programa (do Moodle, da ficha da unidade curricular…)", on: { input: function (e) { S.prog.colar[c.id] = e.target.value; } } });
      tCol.value = S.prog.colar[c.id] || "";
      det.append(h("div", { class: "stack-s" }, tCol,
        h("div", { class: "row" }, btn(S.prog.aEsperar[c.id] ? "A organizar…" : "Organizar em temas", "", function () { organizar(c); }, { disabled: S.prog.aEsperar[c.id] || null }),
          h("span", { class: "hint" }, "A IA devolve a lista de temas pela ordem da matéria; os que já existem não se repetem.")),
        erroBox(S.prog.erro[c.id])));
      sec.append(det);
      box.append(sec);
    });
  }
  function trocar(a, b) {
    if (!a || !b) return;
    var oa = a.ordem || 0, ob = b.ordem || 0; if (oa === ob) ob = oa + 1;
    P.Store.lote(function () { P.Store.alterar("temas", a.id, { ordem: ob }); P.Store.alterar("temas", b.id, { ordem: oa }); });
  }
  function juntarTemas(cid, nomes) {
    var existentes = temasDe(cid).map(function (t) { return t.nome.toLowerCase(); });
    var base = temasDe(cid).reduce(function (m, t) { return Math.max(m, t.ordem || 0); }, 0) + 1;
    var novos = nomes.filter(function (n) { return existentes.indexOf(n.toLowerCase()) < 0; });
    if (!novos.length) { P.toast("Esses temas já estão na lista."); return; }
    P.acao(P.plural(novos.length, "tema adicionado", "temas adicionados") + ".", function () {
      P.Store.lote(function () {
        novos.forEach(function (n, i) { P.Store.por("temas", { id: P.uid() + i, cadeira: cid, nome: n, estado: "por-comecar", ordem: base + i }); });
      });
    });
  }
  async function organizar(c) {
    var txt = (S.prog.colar[c.id] || "").trim();
    if (!txt) { S.prog.erro[c.id] = "Cola primeiro o programa."; redesenhar(); return; }
    S.prog.aEsperar[c.id] = true; S.prog.erro[c.id] = ""; redesenhar();
    try {
      var r = await IA.pedirJson({
        sistema: "Organizas programas de unidades curriculares de engenharia em temas de estudo. Português de Portugal.",
        prompt: "Programa da cadeira " + c.sigla + " (" + c.nome + "):\n\n" + txt +
          "\n\nDivide em temas de estudo pela ordem em que são dados. Cada tema deve ser estudável em 1 a 3 sessões de 1h30 e ter exercícios típicos próprios. Nomes curtos (máx. 8 palavras). Responde só com JSON: {\"temas\": [\"…\", \"…\"]}"
      });
      var lista = (r.temas || r).filter(function (x) { return typeof x === "string" && x.trim(); }).map(function (x) { return x.trim(); });
      if (!lista.length) throw new Error("A IA não devolveu temas. Tenta outra vez.");
      S.prog.colar[c.id] = null;
      juntarTemas(c.id, lista);
    } catch (e) { S.prog.erro[c.id] = e.message; }
    S.prog.aEsperar[c.id] = false; redesenhar();
  }

  /* =====================================================================
   * CONVERSA (assistente do semestre)
   * ===================================================================== */
  var RAPIDAS = [
    "O que faço hoje, por esta ordem?",
    "Em que cadeira estou mais atrasado e o que faço esta semana?",
    "Faz um plano até ao próximo teste com o tempo que tenho.",
    "Divide o próximo tema em passos pequenos (só o primeiro passo agora)."
  ];
  function vistaConversa(box) {
    box.append(h("p", { class: "hint lead" }, "Conversa com a IA sobre o teu semestre. Ela vê o plano, os temas, a fila e as revisões desta app (não vê os teus ficheiros). ",
      h("span", { class: "mono" }, "A usar: " + IA.nome())));
    var chat = h("div", { class: "chat", id: "chat" });
    if (!S.conversa.length) chat.append(h("div", { class: "empty" }, "Começa por uma das perguntas abaixo ou escreve a tua."));
    S.conversa.forEach(function (m) { chat.append(bolha(m)); });
    if (S.conv.aEsperar) chat.append(h("div", { class: "msg assistant a-pensar" }, "A pensar…"));
    box.append(chat);
    if (S.conv.erro) box.append(erroBox(S.conv.erro));
    box.append(h("div", { class: "row rapidas" }, RAPIDAS.map(function (q) { return btn(q, "toggle", function () { enviarConversa(q); }, { disabled: S.conv.aEsperar || null }); })));
    var ta = h("textarea", { id: "conv-in", rows: "2", placeholder: "Escreve a tua pergunta…", on: {
      input: function (e) { S.conv.texto = e.target.value; },
      keydown: function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); enviarConversa(); } } } });
    ta.value = S.conv.texto;
    box.append(h("div", { class: "row chat-in" }, ta,
      btn("Enviar", "primary", function () { enviarConversa(); }, { disabled: S.conv.aEsperar || null })));
    box.append(h("div", { class: "row" }, btn("Limpar conversa", "ghost", function () { S.conversa = []; gravarConversa(); redesenhar(); }),
      h("span", { class: "spacer" }),
      h("details", { class: "feitos" }, h("summary", null, "O que a IA sabe sobre ti"),
        h("div", { class: "stack-s" }, (function () {
          var t = h("textarea", { id: "perfil-ia", rows: "5", on: { change: function (e) { P.Store.alterarPlano({ perfilIA: e.target.value.trim() === PERFIL_ORIGINAL ? "" : e.target.value.trim() }); } } });
          t.value = perfil(); return t;
        })(), h("p", { class: "hint" }, "É enviado em cada pergunta, com o plano e a fila. Altera à vontade.")))));
    setTimeout(function () { var c = document.getElementById("chat"); if (c) c.scrollTop = c.scrollHeight; IA.matematica(c); }, 0);
  }
  function bolha(m) {
    return h("div", { class: "msg " + m.role }, m.role === "assistant" ? md(m.texto) : h("div", null, m.texto));
  }
  async function enviarConversa(texto) {
    texto = (texto || S.conv.texto || "").trim();
    if (!texto || S.conv.aEsperar) return;
    if (!IA.pronto()) { S.conv.erro = "Falta escolher a IA e colar a chave em Definições."; redesenhar(); return; }
    S.conversa.push({ role: "user", texto: texto }); S.conv.texto = ""; S.conv.erro = ""; S.conv.aEsperar = true;
    gravarConversa(); redesenhar();
    try {
      var r = await IA.pedir({
        sistema: "És o assistente de estudo pessoal de um estudante universitário, dentro da app Painel de Estudo. Português de Portugal, direto e prático.\n" +
          "Regras: respostas curtas (até ~200 palavras), em passos numerados quando for um plano; dá prioridade a exercícios do tipo dos testes e a revisões, não a ler teoria; " +
          "quando o pedido for grande, dá só o próximo passo concreto. Usa apenas os dados abaixo sobre o semestre; se faltar informação, pergunta. Matemática em LaTeX entre $…$.\n\n" +
          "SOBRE O ESTUDANTE:\n" + perfil() + "\n\nESTADO ATUAL DO SEMESTRE (da app):\n" + contexto(),
        mensagens: S.conversa.slice(-16).map(function (m) { return { role: m.role, conteudo: m.texto }; }),
        maxTokens: 2000
      });
      S.conversa.push({ role: "assistant", texto: r.trim() || "(sem resposta)" });
    } catch (e) { S.conv.erro = e.message; }
    S.conv.aEsperar = false; gravarConversa(); redesenhar();
  }

  /* =====================================================================
   * MATERIAL (guia, cartões + quiz, mini-curso)
   * ===================================================================== */
  var TIPOS = {
    guia: { nome: "Guia de estudo", desc: "Ideias, fórmulas, método passo a passo, erros típicos e exercícios. Para depois de cada aula." },
    cartoes: { nome: "Cartões e quiz", desc: "Cartões pergunta/resposta, um quiz e metas, a partir dos slides." },
    curso: { nome: "Mini-curso", desc: "Um tema inteiro em secções curtas, cada uma com uma pergunta de verificação, mais cartões e quiz." },
    exames: { nome: "Exames antigos", desc: "Anexa testes e exames antigos (PDF ou fotos): a IA agrupa os exercícios por tipo, ordena-os pelo que mais sai e monta o plano até ao teste." },
    mapa: { nome: "Mapa mental", desc: "O tema num mapa: ideia central, ramos e ligações. Abre também no Obsidian." },
    diagrama: { nome: "Diagrama", desc: "Fluxograma do método para resolver um exercício típico, ou o esquema de como as partes se ligam." }
  };

  /* ---------- diagramas (Mermaid, também usado pelo Obsidian) ---------- */
  var mermaidPronto = null, svgCache = {};
  function carregarMermaid() {
    if (mermaidPronto) return mermaidPronto;
    mermaidPronto = new Promise(function (res, rej) {
      var sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js";
      sc.onload = function () {
        var escuro = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;
        window.mermaid.initialize({ startOnLoad: false, theme: escuro ? "dark" : "default", securityLevel: "strict", fontFamily: "Inter, system-ui, sans-serif" });
        res(window.mermaid);
      };
      sc.onerror = function () { mermaidPronto = null; rej(new Error("Não consegui carregar o desenhador de diagramas (precisa de internet).")); };
      document.head.appendChild(sc);
    });
    return mermaidPronto;
  }
  function blocoDiagrama(codigo) {
    var z = S.mat.zoom || 1;
    var alvo = h("div", { class: "diagrama-in", style: "transform:scale(" + z + ")" });
    var caixa = h("div", { class: "diagrama" }, alvo);
    if (svgCache[codigo]) alvo.innerHTML = svgCache[codigo];
    else {
      alvo.append(h("p", { class: "hint" }, "A desenhar…"));
      carregarMermaid().then(function (m) {
        return m.render("mmd" + Date.now() + Math.floor(Math.random() * 1e5), codigo);
      }).then(function (r) { svgCache[codigo] = r.svg; alvo.innerHTML = r.svg; })
        .catch(function (e) {
          alvo.replaceChildren(h("div", { class: "notice" }, "O diagrama não se deixou desenhar: " + String(e.message || e).slice(0, 200) + ". Gera outra vez ou corrige o código abaixo."),
            h("pre", { class: "mono small" }, codigo));
        });
    }
    var barra = h("div", { class: "row" },
      btn("−", "ghost", function () { S.mat.zoom = Math.max(0.4, z - 0.2); redesenhar(); }, { "aria-label": "Afastar" }),
      h("span", { class: "hint mono" }, Math.round(z * 100) + "%"),
      btn("+", "ghost", function () { S.mat.zoom = Math.min(3, z + 0.2); redesenhar(); }, { "aria-label": "Aproximar" }),
      h("span", { class: "spacer" }),
      btn("Descarregar SVG", "ghost", function () {
        if (!svgCache[codigo]) return;
        var a = h("a", { href: URL.createObjectURL(new Blob([svgCache[codigo]], { type: "image/svg+xml" })), download: "diagrama.svg" });
        document.body.append(a); a.click(); a.remove();
      }),
      btn("Copiar código (draw.io)", "ghost", function () { P.copiar(codigo).then(function () { P.toast("Código Mermaid copiado. No draw.io, usa a opção de inserir Mermaid e cola-o."); }); }));
    return h("div", { class: "stack-s" }, barra, caixa);
  }
  function vistaMaterial(box) {
    var m = S.mat;
    if (m.resultado) { box.append(vistaResultado(m.resultado, !m.abertoId)); return; }
    box.append(h("p", { class: "hint lead" }, "Cola os apontamentos ou o texto dos slides, ou anexa o PDF. Todo o material termina com exercícios, que podes pôr na fila com um toque."));
    var f = h("div", { class: "card" });
    var tipos = h("div", { class: "row" }, Object.keys(TIPOS).map(function (k) {
      return btn(TIPOS[k].nome, "toggle", function () { m.tipo = k; redesenhar(); }, { "aria-pressed": m.tipo === k ? "true" : "false" });
    }));
    f.append(tipos, h("p", { class: "hint" }, TIPOS[m.tipo].desc));
    var tema = h("input", { type: "text", id: "mat-tema", list: "mat-temas", value: m.tema, placeholder: "Ex.: Teorema de Thévenin", autocomplete: "off", on: { input: function (e) { m.tema = e.target.value; } } });
    f.append(h("div", { class: "fields" },
      h("div", { class: "field narrow-2" }, h("label", { class: "label", for: "mat-cad" }, "Cadeira"), selCadeira("mat-cad", m.cad, function (v) { m.cad = v; })),
      campo("mat-tema", "Tema", tema), datalistTemas("mat-temas", m.cad)));
    var ta = h("textarea", { id: "mat-txt", rows: "6", placeholder: "Cola aqui os apontamentos, o texto dos slides ou o enunciado da sebenta…", on: { input: function (e) { m.texto = e.target.value; } } });
    ta.value = m.texto;
    f.append(h("div", { class: "field" }, h("label", { class: "label", for: "mat-txt" }, "Material"), ta));
    var fi = h("input", { type: "file", id: "mat-fich", multiple: true, accept: "application/pdf,image/*,.txt,.md", class: "sr", on: { change: async function (e) {
      var fs = Array.prototype.slice.call(e.target.files || []);
      for (var i = 0; i < fs.length; i++) {
        if (fs[i].size > 15 * 1024 * 1024) { m.erro = fs[i].name + " tem mais de 15 MB. Divide o PDF ou cola só o texto."; continue; }
        try { m.ficheiros.push(await IA.lerFicheiro(fs[i])); } catch (er) { m.erro = er.message; }
      }
      e.target.value = ""; redesenhar();
    } } });
    f.append(h("div", { class: "row" }, h("label", { class: "button-like", for: "mat-fich" }, "Anexar PDF ou fotos"), fi,
      m.ficheiros.map(function (x, i) { return h("span", { class: "chip" }, x.nome, btn("×", "ghost", function () { m.ficheiros.splice(i, 1); redesenhar(); }, { "aria-label": "Tirar " + x.nome })); })));
    f.append(h("div", { class: "row" }, btn(m.aEsperar ? "A gerar… (pode levar 30 s)" : "Gerar " + TIPOS[m.tipo].nome.toLowerCase(), "primary", gerarMaterial, { disabled: m.aEsperar || null }),
      h("span", { class: "hint" }, "Com " + IA.nome())));
    if (m.erro) f.append(erroBox(m.erro));
    box.append(f);
    // guardados
    var guardados = P.Store.lista("materiais").sort(function (a, b) { return (b.criado || "") < (a.criado || "") ? -1 : 1; });
    var sec = h("section", null, h("div", { class: "sec-head" }, h("h2", null, "Guardados"), h("span", { class: "hint mono" }, String(guardados.length))));
    if (!guardados.length) sec.append(h("div", { class: "empty" }, "O que guardares aparece aqui, em todos os teus aparelhos."));
    var l = h("div", { class: "list" });
    guardados.forEach(function (g) {
      l.append(h("div", { class: "item" }, P.chip(g.cadeira),
        h("div", { class: "body" }, h("div", { class: "t" }, g.titulo || g.tema), h("div", { class: "hint small" }, TIPOS[g.tipo].nome + " · " + P.curta(g.criado))),
        h("div", { class: "acts" }, btn("Abrir", "", function () { m.resultado = g; m.abertoId = g.id; m.virados = {}; m.respostas = {}; m.verifica = {}; redesenhar(); window.scrollTo(0, 0); }),
          P.botaoApagar("mat" + g.id, function () { P.acao("Material apagado.", function () { P.Store.apagar("materiais", g.id); }); }))));
    });
    sec.append(l); box.append(sec);
  }

  function promptMaterial(tipo, c, tema) {
    var base = "Cadeira: " + c.sigla + " (" + c.nome + "). Tema: " + (tema || "o do material") + ".\n" +
      "Escreve em português de Portugal, para um estudante do 1.º ano de engenharia que aprende melhor de forma visual e com exercícios. " +
      "Baseia-te no material enviado; se faltar algo essencial, completa com o conteúdo padrão do tema e assinala com (complemento). Matemática em LaTeX entre $…$.\n";
    if (tipo === "guia") return base +
      "Faz um GUIA DE ESTUDO em Markdown, no máximo ~700 palavras, com exatamente estas secções:\n" +
      "# <título>\n## Ideia central (3 frases)\n## Conceitos e fórmulas (tabela: conceito | fórmula | quando usar)\n## Método passo a passo (lista numerada, como se resolve um exercício típico)\n" +
      "## Imagem mental (um esquema ou analogia visual)\n## Erros típicos\n## Exercícios para treinar (5 enunciados completos, do mais fácil ao mais difícil, numerados, sem resolução)\n## Autoavaliação (3 perguntas rápidas)";
    var cartoes = "\"cartoes\": [{\"frente\": \"pergunta curta\", \"verso\": \"resposta curta\"}] (8 a 14), " +
      "\"quiz\": [{\"pergunta\": \"…\", \"opcoes\": [\"…\", \"…\", \"…\", \"…\"], \"certa\": 0, \"explicacao\": \"…\"}] (5 a 8, com distratores plausíveis), " +
      "\"exercicios\": [\"enunciado completo\"] (4 a 6, do mais fácil ao mais difícil, sem resolução)";
    var exs = "\"exercicios\": [\"enunciado completo\"] (3 a 5, do mais fácil ao mais difícil, sem resolução)";
    if (tipo === "exames") return "Cadeira: " + c.sigla + " (" + c.nome + ")." + (tema ? " Foco: " + tema + "." : "") +
      " Recebes testes/exames antigos. Português de Portugal.\n" +
      "1. Identifica cada exercício (prova + número, ex.: \"Teste 2024, ex. 2\") e classifica-o por TIPO de exercício (o que é preciso saber fazer).\n" +
      "2. Conta em quantas provas aparece cada tipo e a cotação habitual, se existir.\n" +
      "3. Ordena os tipos do mais importante (sai mais e vale mais) para o menos.\n" +
      "4. Faz um plano curto para um trabalhador-estudante com 1h30 a 2h por dia útil: primeiro os tipos que mais saem.\n" +
      "Usa só exercícios que existem nas provas enviadas; nunca inventes.\n" +
      "Responde só com JSON: {\"titulo\": \"…\", \"n_provas\": N, \"tipos\": [{\"tipo\": \"…\", \"tema\": \"…\", \"aparece\": \"3 de 4 provas\", \"cotacao\": \"~4 valores ou vazio\", \"exercicios\": [\"Teste 2024, ex. 2\"]}], " +
      "\"plano\": [\"Passo 1: …\"] (4 a 8), \"exercicios\": [\"Teste 2024, ex. 2 — tipo\"] (os mais importantes por ordem de prioridade, máx. 15)}";
    if (tipo === "mapa") return base + "Cria um MAPA MENTAL do tema na sintaxe Mermaid \"mindmap\". Regras da sintaxe: primeira linha \"mindmap\"; a raiz é \"  root((Tema))\"; cada nível tem mais 2 espaços de indentação; " +
      "no máximo 4 níveis e 30 nós; rótulos com 1 a 5 palavras, SEM parênteses, parênteses retos, chavetas, aspas, dois pontos nem $ (escreve fórmulas por extenso simples, ex.: V = R x I). " +
      "Responde só com JSON: {\"titulo\": \"…\", \"mermaid\": \"mindmap\\n  root((…))\\n    …\", \"legenda\": \"2 frases: como ler o mapa\", " + exs + "}";
    if (tipo === "diagrama") return base + "Cria um DIAGRAMA em Mermaid \"flowchart TD\": de preferência o MÉTODO para resolver um exercício típico do tema (passos e decisões); se o tema for mais estrutural, como as partes se ligam. " +
      "Regras da sintaxe: primeira linha \"flowchart TD\"; ids simples (A, B, C1…); rótulos SEMPRE entre aspas, ex.: A[\"Identificar os nós\"], D{\"Há fontes de corrente?\"}; setas com rótulo: A -->|\"sim\"| B; " +
      "no máximo 20 nós; sem $ nem LaTeX nos rótulos (escreve V = R x I). " +
      "Responde só com JSON: {\"titulo\": \"…\", \"mermaid\": \"flowchart TD\\n  A[\\\"…\\\"] --> B[\\\"…\\\"]\", \"legenda\": \"2 a 3 frases sobre como usar o diagrama\", " + exs + "}";
    if (tipo === "cartoes") return base + "Cria CARTÕES, QUIZ e METAS. Responde só com JSON: {\"titulo\": \"…\", " + cartoes + ", \"metas\": [\"meta concreta e verificável\"] (3 a 5)}";
    return base + "Cria um MINI-CURSO sobre o tema, em 3 a 6 secções curtas (cada uma ~120 palavras, com um exemplo). Responde só com JSON: {\"titulo\": \"…\", \"objetivos\": [\"No fim, consegues …\"] (3 a 5), " +
      "\"seccoes\": [{\"titulo\": \"…\", \"texto\": \"Markdown\", \"verifica\": {\"pergunta\": \"…\", \"resposta\": \"…\"}}], " + cartoes + "}";
  }
  async function gerarMaterial() {
    var m = S.mat, c = P.cad(m.cad);
    if (!c) { m.erro = "Escolhe a cadeira."; redesenhar(); return; }
    if (!m.texto.trim() && !m.ficheiros.length && !m.tema.trim()) { m.erro = "Cola o material, anexa um ficheiro ou, pelo menos, escreve o tema."; redesenhar(); return; }
    if (m.tipo === "exames" && !m.texto.trim() && !m.ficheiros.length) { m.erro = "Anexa os PDFs ou as fotos dos testes antigos (ou cola o texto deles)."; redesenhar(); return; }
    if (!IA.pronto()) { m.erro = "Falta escolher a IA e colar a chave em Definições."; redesenhar(); return; }
    m.aEsperar = true; m.erro = ""; redesenhar();
    var conteudo = [{ tipo: "texto", texto: promptMaterial(m.tipo, c, m.tema.trim()) + (m.texto.trim() ? "\n\nMATERIAL:\n" + m.texto.trim() : "") }].concat(m.ficheiros);
    try {
      var item = { id: P.uid(), cadeira: c.id, tema: m.tema.trim(), tipo: m.tipo, criado: P.hoje() };
      if (m.tipo === "guia") {
        var t = await IA.pedir({ mensagens: [{ role: "user", conteudo: conteudo }], maxTokens: 6000 });
        item.conteudo = t.trim();
        var tit = item.conteudo.match(/^#\s+(.+)$/m); item.titulo = tit ? tit[1].trim() : (m.tema || "Guia de estudo");
      } else {
        var j = await IA.pedirJson({ mensagens: [{ role: "user", conteudo: conteudo }], maxTokens: 8000 });
        item.conteudo = j; item.titulo = j.titulo || m.tema || TIPOS[m.tipo].nome;
      }
      m.resultado = item; m.abertoId = null; m.virados = {}; m.respostas = {}; m.verifica = {};
    } catch (e) { m.erro = e.message; }
    m.aEsperar = false; redesenhar();
  }

  function exerciciosDe(item) {
    if (item.tipo !== "guia") return (item.conteudo.exercicios || []).filter(Boolean);
    var t = item.conteudo, i = t.search(/^##\s*Exerc/im);
    if (i < 0) return [];
    var bloco = t.slice(i).split(/\n(?=##\s)/)[0];
    return bloco.split("\n").filter(function (l) { return /^\s*\d+[.)]\s+/.test(l); }).map(function (l) { return l.replace(/^\s*\d+[.)]\s+/, "").trim(); });
  }
  function vistaResultado(item, novo) {
    var m = S.mat, c = P.cad(item.cadeira) || P.Store.get().cadeiras[item.cadeira], k = item.conteudo;
    var box = h("div", { class: "stack" });
    box.append(h("div", { class: "row" }, btn("← Voltar", "ghost", function () { m.resultado = null; m.abertoId = null; redesenhar(); }),
      h("span", { class: "spacer" }), P.chip(item.cadeira), h("span", { class: "hint" }, TIPOS[item.tipo].nome)));
    var exs = exerciciosDe(item);
    var acoes = h("div", { class: "row" },
      novo ? btn("Guardar", "primary", function () { P.Store.por("materiais", item); m.abertoId = item.id; P.toast("Guardado. Fica em Material → Guardados."); redesenhar(); }) : null,
      exs.length ? btn("Pôr os " + exs.length + " exercícios na fila de " + (c ? c.sigla : ""), novo ? "" : "primary", function () {
        var base = P.maxOrdem() + 1, tema = item.tema || item.titulo;
        P.acao(P.plural(exs.length, "exercício adicionado", "exercícios adicionados") + " à fila.", function () {
          P.Store.lote(function () { exs.forEach(function (e, i) { P.Store.por("tarefas", { id: P.uid() + i, cadeira: item.cadeira, texto: item.tipo === "exames" ? e : (tema ? tema + ": " : "") + e, onde: item.tipo === "exames" ? "Exames antigos (" + item.titulo + ")" : "Gerado pela IA (" + item.titulo + ")", feita: false, ordem: base + i, criada: P.hoje(), origem: "ia" }); }); });
        });
      }) : null,
      k.cartoes && k.cartoes.length ? btn("Copiar cartões (para o Memo)", "ghost", function () {
        P.copiar(k.cartoes.map(function (x) { return x.frente.replace(/;/g, ",") + " ; " + x.verso.replace(/;/g, ","); }).join("\n"))
          .then(function () { P.toast("Cartões copiados: uma linha por cartão, frente ; verso."); }, function () { P.toast("Não deu para copiar."); });
      }) : null,
      item.tipo === "guia" ? btn("Copiar texto", "ghost", function () { P.copiar(k).then(function () { P.toast("Guia copiado (Markdown): cola-o no Obsidian."); }); }) : null,
      k.mermaid ? btn("Copiar para o Obsidian", "ghost", function () {
        P.copiar("# " + (k.titulo || item.titulo) + "\n\n```mermaid\n" + k.mermaid + "\n```\n\n" + (k.legenda || "") + "\n")
          .then(function () { P.toast("Copiado. Cola numa nota do Obsidian: o diagrama aparece desenhado."); });
      }) : null);
    box.append(acoes);
    var doc = h("div", { class: "card material" });
    if (item.tipo === "guia") doc.append(md(k));
    else if (item.tipo === "mapa" || item.tipo === "diagrama") {
      doc.append(h("h2", null, k.titulo || item.titulo));
      if (k.legenda) doc.append(h("p", { class: "hint" }, k.legenda));
      doc.append(blocoDiagrama(String(k.mermaid || "")));
      var exd = exerciciosDe(item);
      if (exd.length) doc.append(h("h3", null, "Exercícios"), h("ol", null, exd.map(function (e) { var li = h("li"); li.innerHTML = IA.markdown(e).replace(/^<p>|<\/p>$/g, ""); return li; })));
    } else if (item.tipo === "exames") {
      doc.append(h("h2", null, k.titulo || item.titulo), k.n_provas ? h("p", { class: "hint" }, "Analisadas " + k.n_provas + " provas.") : null);
      doc.append(h("h3", null, "O que mais sai"));
      var tb = h("table", { class: "tabela" }, h("thead", null, h("tr", null, ["#", "Tipo de exercício", "Aparece", "Cotação", "Onde"].map(function (t) { return h("th", null, t); }))));
      var corpoT = h("tbody");
      (k.tipos || []).forEach(function (t, i) {
        corpoT.append(h("tr", null, h("td", { class: "mono" }, String(i + 1)), h("td", null, h("b", null, t.tipo), t.tema ? h("div", { class: "hint small" }, t.tema) : null),
          h("td", null, t.aparece || ""), h("td", null, t.cotacao || ""), h("td", { class: "small" }, (t.exercicios || []).join(" · "))));
      });
      tb.append(corpoT); doc.append(h("div", { class: "tabela-wrap" }, tb));
      if (k.plano && k.plano.length) doc.append(h("h3", null, "Plano"), h("ol", null, k.plano.map(function (x) { return h("li", null, x); })));
      if ((k.exercicios || []).length) doc.append(h("h3", null, "Exercícios por ordem de prioridade"), h("ol", null, k.exercicios.map(function (x) { return h("li", null, x); })));
    }
    else {
      doc.append(h("h2", null, k.titulo || item.titulo));
      if (k.objetivos && k.objetivos.length) doc.append(h("div", { class: "objetivos" }, h("div", { class: "label" }, "Objetivos"), h("ul", null, k.objetivos.map(function (o) { return h("li", null, o); }))));
      (k.seccoes || []).forEach(function (s, i) {
        doc.append(h("h3", null, (i + 1) + ". " + s.titulo), md(s.texto || ""));
        if (s.verifica && s.verifica.pergunta) {
          var aberto = !!m.verifica[i];
          doc.append(h("div", { class: "verifica" }, h("b", null, "Verifica: "), s.verifica.pergunta,
            aberto ? h("div", { class: "hint" }, "Resposta: ", s.verifica.resposta) : btn("Pensei. Mostrar resposta", "ghost", function () { m.verifica[i] = true; redesenhar(); })));
        }
      });
      if (k.metas && k.metas.length) doc.append(h("h3", null, "Metas"), h("ul", null, k.metas.map(function (o) { return h("li", null, o); })));
      if (k.cartoes && k.cartoes.length) {
        doc.append(h("h3", null, "Cartões"), h("p", { class: "hint" }, "Tenta responder antes de virar."));
        doc.append(h("div", { class: "cartoes" }, k.cartoes.map(function (x, i) {
          var v = !!m.virados[i];
          return h("button", { type: "button", class: "flip" + (v ? " virado" : ""), on: { click: function () { m.virados[i] = !v; redesenhar(); } } },
            h("span", { class: "label" }, v ? "Resposta" : "Pergunta"), h("span", { class: "ft" }, v ? x.verso : x.frente));
        })));
      }
      if (k.quiz && k.quiz.length) {
        var certas = 0, respondidas = 0;
        doc.append(h("h3", null, "Quiz"));
        k.quiz.forEach(function (q, i) {
          var r = m.respostas[i];
          if (r != null) { respondidas++; if (r === q.certa) certas++; }
          doc.append(h("div", { class: "quiz" }, h("div", { class: "t" }, (i + 1) + ". " + q.pergunta),
            h("div", { class: "opcoes" }, (q.opcoes || []).map(function (o, j) {
              var cls = r == null ? "" : j === q.certa ? "ok" : j === r ? "warn" : "";
              return btn(o, "opcao " + cls, function () { if (m.respostas[i] == null) { m.respostas[i] = j; redesenhar(); } }, { disabled: r != null && j !== r && j !== q.certa ? true : null });
            })),
            r != null ? h("p", { class: "hint" }, (r === q.certa ? "Certo. " : "Não. ") + (q.explicacao || "")) : null));
        });
        if (respondidas) doc.append(h("p", { class: "mono" }, "Resultado: " + certas + "/" + k.quiz.length + (respondidas < k.quiz.length ? " (faltam " + (k.quiz.length - respondidas) + ")" : "")));
      }
      if (exs.length) doc.append(h("h3", null, "Exercícios"), h("ol", null, exs.map(function (e) { var li = h("li"); li.innerHTML = IA.markdown(e).replace(/^<p>|<\/p>$/g, ""); return li; })));
    }
    box.append(doc);
    setTimeout(function () { IA.matematica(doc); }, 0);
    return box;
  }

  /* =====================================================================
   * APRENDER: treino FASTER por tema (learn-faster-kit) + tutor em várias sessões (teach)
   * ===================================================================== */
  var F = window.FASTER;
  function abrirTutor(cid, tema) {
    var ex = tutorDe(cid, tema);
    if (!ex) { ex = { id: P.uid(), cadeira: cid, tema: tema, mensagens: [], sessoes: [], cheatsheet: "", nivel: 0, criado: P.hoje(), modo: "exame", meta: 75, conceitos: [], erros: [], testes: [] }; P.Store.por("tutor", ex); }
    S.sub = "tutor"; S.tut.id = ex.id; S.tut.erro = ""; S.tut.verCheat = false; S.tut.quiz = null;
    S.tut.plano = { texto: "", ficheiros: [] }; S.tut.modo = ex.modo || "exame"; S.tut.fonteTxt = null; S.tut.msgCaderno = ""; S.tut.copiaManual = null;
    if (location.hash !== "#aprender") location.hash = "#aprender"; else redesenhar(); window.scrollTo(0, 0);
  }
  function guardarTema(it, patch) {
    P.Store.alterar("tutor", it.id, patch);
    var novo = Object.assign({}, it, patch);
    var tm = temasDe(it.cadeira).filter(function (x) { return x.nome.toLowerCase() === it.tema.toLowerCase(); })[0];
    if (!tm) return;
    if (F.dominado(novo) && tm.estado !== "dominado") P.Store.alterar("temas", tm.id, { estado: "dominado", desde: P.hoje() });
    else if (tm.estado === "por-comecar") P.Store.alterar("temas", tm.id, { estado: "a-estudar", desde: P.hoje() });
  }

  /* Lista de temas (ecrã inicial do Aprender) */
  function vistaTemasAprender(box) {
    var t = S.tut;
    box.append(h("p", { class: "hint lead" }, "Estudar um tema com o método FASTER: a IA divide o tema em conceitos, faz um diagnóstico para ver de onde partes, e cada sessão segue sempre a mesma ordem: ",
      h("b", null, "rever de memória → conceito novo → exercícios → erros"), ". Os conceitos voltam para revisão ao fim de 1, 3, 7, 14, 30… dias."));
    var hoje = P.hoje(), todos = P.Store.lista("tutor").filter(function (x) { return daFoco(x.cadeira); }).sort(function (a, b) { return b.u - a.u; });
    var devidos = todos.map(function (x) { return { it: x, d: F.devidos(x, hoje) }; }).filter(function (x) { return x.d.length; });
    if (devidos.length) {
      var sec = h("section", null, h("h2", null, "Para explicar de memória hoje"));
      devidos.forEach(function (x) {
        sec.append(h("div", { class: "card" }, h("div", { class: "row" }, P.chip(x.it.cadeira), h("b", null, x.it.tema)),
          h("div", { class: "hint" }, x.d.map(function (c) { return c.nome; }).join(" · ")),
          h("div", { class: "row" }, btn("Abrir", "primary", function () { abrirTutor(x.it.cadeira, x.it.tema); }))));
      });
      box.append(sec);
    }
    var tema = h("input", { type: "text", id: "tut-tema", list: "tut-temas", value: t.tema, placeholder: "Ex.: Método das tensões nos nós", autocomplete: "off", on: { input: function (e) { t.tema = e.target.value; } } });
    box.append(h("div", { class: "card" }, h("div", { class: "fields" },
      h("div", { class: "field narrow-2" }, h("label", { class: "label", for: "tut-cad" }, "Cadeira"), selCadeira("tut-cad", t.cad, function (v) { t.cad = v; })),
      campo("tut-tema", "Tema", tema), datalistTemas("tut-temas", t.cad)),
      h("div", { class: "row" }, btn("Abrir tema", "primary", function () { if (t.cad && t.tema.trim()) abrirTutor(t.cad, t.tema.trim()); else { t.erro = "Escolhe a cadeira e escreve o tema."; redesenhar(); } })),
      erroBox(t.erro)));
    if (todos.length) {
      var l = h("div", { class: "list" });
      todos.forEach(function (x) {
        var cs = x.conceitos || [], ut = F.ultimoTeste(x);
        var info = [cs.length ? cs.filter(function (c) { return c.feito; }).length + "/" + cs.length + " conceitos" : "sem plano",
          P.plural((x.sessoes || []).length, "sessão", "sessões"), "nível " + (x.nivel || 0) + "/5", ut ? "último teste " + ut.pct + "%" : null].filter(Boolean).join(" · ");
        l.append(h("div", { class: "item" }, P.chip(x.cadeira),
          h("div", { class: "body" }, h("div", { class: "t" }, x.tema), h("div", { class: "hint small" }, info)),
          h("div", { class: "acts" }, btn("Continuar", "", function () { abrirTutor(x.cadeira, x.tema); }),
            P.botaoApagar("tut" + x.id, function () { P.acao("Tema apagado do Aprender.", function () { P.Store.apagar("tutor", x.id); }); }))));
      });
      box.append(h("section", null, h("h2", null, "Os teus temas"), l));
    }
  }

  function seletorModo(valor, aoMudar) {
    return h("div", { class: "stack-s" }, h("div", { class: "row" }, Object.keys(F.MODOS).map(function (k) {
      return btn(F.MODOS[k].nome, "toggle", function () { aoMudar(k); }, { "aria-pressed": valor === k ? "true" : "false" });
    })), h("p", { class: "hint small" }, F.MODOS[valor] ? F.MODOS[valor].desc : ""));
  }

  /* ---------- Fonte da matéria: cadernos do Gemini Notebook ---------- */
  var MAX_FONTE = 30000;
  /* Cadernos conhecidos: o notebook ligado a cada cadeira (Plano → Cadeiras) + os que juntares aqui. */
  function cadernos() {
    var l = [];
    P.ativas().forEach(function (c) { if (/^https:\/\//i.test(c.notebook || "")) l.push({ id: "cad:" + c.id, nome: c.sigla + " — " + c.nome, url: c.notebook, cadeira: c.id }); });
    (P.Store.plano().cadernos || []).forEach(function (k) { if (k && k.url) l.push({ id: k.id, nome: k.nome, url: k.url }); });
    return l;
  }
  function pedidoCaderno(tema) {
    return "Preciso de estudar «" + tema + "». Usa só as fontes deste caderno (sebentas, slides, TPs, cadernos de exercícios) e responde em português de Portugal:\n" +
      "1. Onde está este tema: fonte e páginas.\n" +
      "2. A teoria essencial e as fórmulas, com a notação da sebenta.\n" +
      "3. O método de resolução, passo a passo.\n" +
      "4. Todos os exemplos resolvidos sobre o tema, com a resolução completa.\n" +
      "5. Todos os exercícios propostos sobre o tema: fonte, página, número, enunciado completo e a solução, se existir.\n" +
      "6. Erros comuns ou avisos que o professor ou a sebenta deem.\n" +
      "Não resumas os exemplos nem os enunciados: copia-os completos, com os valores.";
  }
  /* Botão-link: copia o pedido e abre o caderno num separador novo (no iPad tem de ser o próprio toque a abrir). */
  function botaoCaderno(cadernoUrl, tema, rotulo, aoCopiar) {
    return h("a", { class: "button-like primary", href: cadernoUrl || "https://notebooklm.google.com/", target: "_blank", rel: "noopener", on: { click: function () {
      var txt = pedidoCaderno(tema);
      P.copiar(txt).then(function () { aoCopiar("Pedido copiado. No caderno, cola-o no chat e envia; depois copia a resposta inteira."); },
        function () { S.tut.copiaManual = txt; aoCopiar("Não deu para copiar sozinho: copia o pedido abaixo."); redesenhar(); });
    } } }, rotulo);
  }
  function iaDe(it) { return it && it.ia && IA.chave(it.ia) ? it.ia : undefined; }
  function nomeIA(f) { return f && IA.FORNECEDORES[f] ? IA.FORNECEDORES[f].nome : "a IA de Definições"; }
  function seletorIA(valor, aoMudar) {
    var com = IA.comChave();
    if (!com.length) return h("p", { class: "hint" }, "Ainda não tens nenhuma IA com chave. Cola uma chave em ", h("a", { href: "#definicoes" }, "Definições"), " (o Gemini é gratuito).");
    var v = valor && com.indexOf(valor) >= 0 ? valor : com[0];
    return h("div", { class: "stack-s" }, h("div", { class: "row" }, com.map(function (f) {
      return btn(IA.FORNECEDORES[f].nome, "toggle", function () { aoMudar(f); }, { "aria-pressed": v === f ? "true" : "false" });
    })), h("p", { class: "hint small" }, "Só aparecem as IAs com chave em Definições. Para juntar outra, cola lá a chave dela."));
  }

  /* Passo 1: de onde vem a matéria, quem ensina, objetivo → plano de conceitos + diagnóstico */
  function cartaoPlano(it) {
    var t = S.tut, pl = t.plano;
    var cks = cadernos();
    if (pl.origem == null) pl.origem = cks.length ? "notebook" : "nada";
    if (!pl.ia) pl.ia = iaDe(it) || IA.comChave()[0] || "";
    if (!pl.caderno || !cks.some(function (k) { return k.id === pl.caderno; })) {
      var daCadeira = cks.filter(function (k) { return k.cadeira === it.cadeira; })[0];
      pl.caderno = (daCadeira || cks[0] || {}).id || "";
    }
    var card = h("div", { class: "card" }, h("h2", null, "Começar «" + it.tema + "»"));

    // 1. matéria
    card.append(h("h3", null, "1. Onde está a matéria?"),
      h("div", { class: "row" },
        btn("No meu Gemini Notebook", "toggle", function () { pl.origem = "notebook"; redesenhar(); }, { "aria-pressed": pl.origem === "notebook" ? "true" : "false" }),
        btn("Vou colar ou anexar", "toggle", function () { pl.origem = "colar"; redesenhar(); }, { "aria-pressed": pl.origem === "colar" ? "true" : "false" }),
        btn("Não tenho material", "toggle", function () { pl.origem = "nada"; redesenhar(); }, { "aria-pressed": pl.origem === "nada" ? "true" : "false" })));
    if (pl.origem === "notebook") {
      var sel = h("select", { id: "pl-cad", on: { change: function (e) { pl.caderno = e.target.value; redesenhar(); } } },
        cks.map(function (k) { return h("option", { value: k.id, selected: k.id === pl.caderno }, k.nome); }));
      card.append(cks.length ? h("div", { class: "field" }, h("label", { class: "label", for: "pl-cad" }, "Caderno"), sel)
        : h("p", { class: "hint" }, "Ainda não tens cadernos ligados. Junta um abaixo (ou liga o notebook da cadeira em ", h("a", { href: "#plano" }, "Plano → Cadeiras → Editar"), ")."));
      // juntar outro caderno
      var nk = t.novoCad || (t.novoCad = { nome: "", url: "", aberto: false });
      if (nk.aberto || !cks.length) {
        var iN = h("input", { type: "text", id: "nk-nome", placeholder: "Nome (ex.: FEELE — Sebentas)", value: nk.nome, on: { input: function (e) { nk.nome = e.target.value; } } });
        var iU = h("input", { type: "text", id: "nk-url", placeholder: "https://notebooklm.google.com/notebook/…", value: nk.url, on: { input: function (e) { nk.url = e.target.value; } } });
        card.append(h("div", { class: "fields" }, campo("nk-nome", "Nome do caderno", iN), campo("nk-url", "Link do caderno (abre-o e copia o endereço)", iU)),
          h("div", { class: "row" }, btn("Guardar caderno", "", function () {
            if (!nk.nome.trim() || !/^https:\/\//i.test(nk.url.trim())) { t.erro = "Escreve o nome e cola o link do caderno (começa por https://)."; redesenhar(); return; }
            var id = "nb:" + P.uid();
            P.Store.alterarPlano({ cadernos: (P.Store.plano().cadernos || []).concat([{ id: id, nome: nk.nome.trim(), url: nk.url.trim() }]) });
            pl.caderno = id; t.novoCad = null; t.erro = ""; redesenhar();
          })));
      } else card.append(h("div", { class: "row" }, btn("+ Outro caderno", "ghost", function () { nk.aberto = true; redesenhar(); })));
      var cad = cks.filter(function (k) { return k.id === pl.caderno; })[0];
      if (cad) {
        var msg = h("span", { class: "hint", role: "status" }, t.msgCaderno || "");
        card.append(h("p", { class: "hint" }, "a) Carrega no botão: o pedido fica copiado e o caderno abre. Cola-o no chat do caderno e envia."),
          h("div", { class: "row" }, botaoCaderno(cad.url, it.tema, "Copiar pedido e abrir «" + cad.nome + "» ↗", function (m) { t.msgCaderno = m; msg.textContent = m; }), msg));
        if (t.copiaManual) card.append(h("textarea", { readonly: true, rows: "5", class: "mono small", "aria-label": "Pedido para copiar" }, t.copiaManual));
        card.append(h("p", { class: "hint" }, "b) Copia a resposta inteira do caderno e cola-a aqui:"));
      }
    }
    if (pl.origem !== "nada") {
      var ta = h("textarea", { id: "pl-txt", rows: pl.origem === "notebook" ? "7" : "4",
        placeholder: pl.origem === "notebook" ? "Cola aqui a resposta do Gemini Notebook" : "Cola o texto da sebenta ou dos slides deste tema",
        on: { input: function (e) { pl.texto = e.target.value; } } });
      ta.value = pl.texto;
      card.append(ta);
      if (pl.origem === "colar") {
        var fi = h("input", { type: "file", id: "pl-fich", multiple: true, accept: "application/pdf,image/*,.txt,.md", class: "sr", on: { change: async function (e) {
          var fs = Array.prototype.slice.call(e.target.files || []); e.target.value = "";
          for (var i = 0; i < fs.length; i++) { try { pl.ficheiros.push(await IA.lerFicheiro(fs[i])); } catch (er) { t.erro = er.message; } }
          redesenhar();
        } } });
        card.append(h("div", { class: "row" }, h("label", { class: "button-like", for: "pl-fich" }, "Anexar PDF ou fotos"), fi,
          pl.ficheiros.map(function (x, i) { return h("span", { class: "chip" }, x.nome, btn("×", "ghost", function () { pl.ficheiros.splice(i, 1); redesenhar(); }, { "aria-label": "Tirar " + x.nome })); })));
      }
    }

    // 2. quem ensina
    card.append(h("h3", null, "2. Quem te ensina?"), seletorIA(pl.ia, function (f) { pl.ia = f; redesenhar(); }));
    // 3. objetivo
    card.append(h("h3", null, "3. Objetivo"), seletorModo(t.modo, function (k) { t.modo = k; redesenhar(); }));

    card.append(h("p", { class: "hint" }, "A IA divide o tema em 4 a 8 conceitos pela ordem certa e faz-te 6 perguntas rápidas (bases incluídas) para ver de onde partes. Responde sem apontamentos; se não souberes, carrega em «Não sei»."));
    card.append(h("div", { class: "row" }, btn(t.aEsperar ? "A preparar…" : "Criar plano e diagnóstico", "primary", function () { criarPlano(it); }, { disabled: t.aEsperar || null }),
      h("span", { class: "spacer" }),
      btn("Estudar sem plano", "ghost", function () { t.semPlano[it.id] = true; t.verPlano[it.id] = false; guardarTema(it, { ia: pl.ia || null }); redesenhar(); }, { title: "Só o tutor, sem conceitos nem revisões" })));
    if (t.erro) card.append(erroBox(t.erro));
    return card;
  }
  function blocoFonte(it, max) {
    var f = it.fonte;
    if (!f || !f.texto) return "";
    return "\n\nMATÉRIA DO ALUNO (" + (f.caderno ? "tirada do caderno «" + f.caderno + "» do Gemini Notebook" : "colada pelo aluno") + "). " +
      "Segue esta matéria: a mesma notação, os mesmos métodos e, sempre que puderes, os exemplos e exercícios daqui, dizendo a fonte e a página. Se faltar algo, completa com o que é dado no 1.º ano.\n" +
      "«««\n" + f.texto.slice(0, max || 15000) + "\n»»»";
  }
  function sistemaBase(it) {
    var c = P.cad(it.cadeira) || P.Store.get().cadeiras[it.cadeira] || { sigla: "", nome: "" };
    return "És professor de " + c.nome + " (" + c.sigla + ", ISEP, 1.º ano de Engenharia Eletrotécnica e de Computadores). Português de Portugal. Matemática em LaTeX entre $…$.\nSOBRE O ALUNO:\n" + perfil() + blocoFonte(it);
  }
  var FORMATO_MC = "{\"pergunta\": \"…\", \"opcoes\": [\"…\", \"…\", \"…\", \"…\"], \"certa\": 0, \"explicacao\": \"porque é esta, numa ou duas frases\", \"conceito\": \"nome EXATO de um conceito da lista (ou 'Bases: …')\"}";
  async function criarPlano(it) {
    var t = S.tut, pl = t.plano;
    var ia = pl.ia && IA.chave(pl.ia) ? pl.ia : undefined;
    if (!ia && !IA.pronto()) { t.erro = "Falta escolher a IA e colar a chave em Definições."; redesenhar(); return; }
    if (pl.origem === "notebook" && !pl.texto.trim()) { t.erro = "Cola primeiro a resposta do Gemini Notebook (passo b). Se o tema não estiver lá, escolhe «Não tenho material»."; redesenhar(); return; }
    var cad = cadernos().filter(function (k) { return k.id === pl.caderno; })[0];
    var fonte = pl.origem !== "nada" && pl.texto.trim() ? { texto: pl.texto.trim().slice(0, MAX_FONTE), caderno: pl.origem === "notebook" && cad ? cad.nome : "", url: pl.origem === "notebook" && cad ? cad.url : "", d: P.hoje() } : (it.fonte || null);
    var itF = Object.assign({}, it, { fonte: fonte });
    t.aEsperar = true; t.erro = ""; redesenhar();
    var prompt = "Tema: «" + it.tema + "». " + F.MODOS[t.modo].prompt + "\n\n" +
      "1) Divide o tema em 4 a 8 conceitos/competências pela ordem em que se aprendem. Cada um deve aprender-se numa sessão curta (~20 min) e ter exercícios típicos próprios. Nomes curtos e concretos (máx. 8 palavras), de preferência verbos: «Aplicar o divisor de tensão», «Calcular a resistência equivalente».\n" +
      "2) Faz um diagnóstico de 6 perguntas de escolha múltipla, da mais fácil para a mais difícil: 2 sobre as bases de que o tema precisa (pré-requisitos de matemática ou de matéria anterior; conceito = «Bases: …») e 4 sobre os conceitos da lista. Perguntas curtas, de compreensão ou cálculo rápido em papel, como nos testes. 4 opções plausíveis, uma certa.\n" +
      (fonte || pl.ficheiros.length ? "Segue a matéria do aluno (no sistema e/ou em anexo): os conceitos devem corresponder à forma como o tema é dado nesta cadeira.\n" : "") +
      "Responde só com JSON: {\"conceitos\": [\"…\"], \"diagnostico\": [" + FORMATO_MC + "]}";
    try {
      var r = await IA.pedirJson({ fornecedor: ia, sistema: sistemaBase(itF), mensagens: [{ role: "user", conteudo: [{ tipo: "texto", texto: prompt }].concat(pl.origem === "colar" ? pl.ficheiros : []) }], maxTokens: 5000 });
      var cs = F.novosConceitos(r.conceitos);
      if (!cs.length) throw new Error("A IA não devolveu conceitos. Tenta outra vez.");
      var diag = F.perguntasValidas(r.diagnostico);
      guardarTema(it, { conceitos: cs, modo: t.modo, ia: ia || null, fonte: fonte, diagPendente: diag.length ? diag : null, diag: null, lacunas: [] });
      t.plano = { texto: "", ficheiros: [] }; t.verPlano[it.id] = false; t.msgCaderno = ""; t.copiaManual = null;
      t.quiz = diag.length ? { tipo: "diag", perguntas: diag, respostas: {} } : null;
    } catch (e) { t.erro = e.message; }
    t.aEsperar = false; redesenhar();
  }

  async function gerarTeste(it) {
    var t = S.tut, ap = F.aprendidos(it);
    if (!ap.length) return;
    if (!iaDe(it) && !IA.pronto()) { t.erro = "Falta escolher a IA e colar a chave em Definições."; redesenhar(); return; }
    t.aEsperar = true; t.erro = ""; redesenhar();
    var erros = (it.erros || []).slice(0, 8).map(function (e) { return "- [" + e.conceito + "] " + e.pergunta + " → " + e.porque; }).join("\n");
    var prompt = "Tema: «" + it.tema + "». " + F.MODOS[it.modo || "exame"].prompt + "\n" +
      "Conceitos já aprendidos (revisões feitas / falhas):\n" + ap.map(function (c) { return "- " + c.nome + " (" + (c.nrev || 0) + " / " + (c.falhas || 0) + ")"; }).join("\n") + "\n" +
      (erros ? "Erros recentes do aluno:\n" + erros + "\n" : "") +
      "Faz um mini-teste de 6 perguntas de escolha múltipla sobre estes conceitos, como nos testes do ISEP: compreensão e cálculos curtos em papel. Dá mais peso aos conceitos com menos revisões ou com falhas e aos erros recentes (mesmo tipo de pergunta, números diferentes). 4 opções plausíveis, uma certa.\n" +
      "Responde só com JSON: {\"perguntas\": [" + FORMATO_MC + "]}";
    try {
      var r = await IA.pedirJson({ fornecedor: iaDe(it), sistema: sistemaBase(it), prompt: prompt, maxTokens: 4000 });
      var qs = F.perguntasValidas(r.perguntas || r);
      if (!qs.length) throw new Error("A IA não devolveu perguntas. Tenta outra vez.");
      t.quiz = { tipo: "teste", perguntas: qs, respostas: {} };
    } catch (e) { t.erro = e.message; }
    t.aEsperar = false; redesenhar(); window.scrollTo(0, 0);
  }

  function vistaQuiz(it, box) {
    var t = S.tut, q = t.quiz, diag = q.tipo === "diag";
    var card = h("div", { class: "card material" }, h("h2", null, diag ? "Diagnóstico" : "Mini-teste"),
      h("p", { class: "hint" }, diag ? "Responde sem apontamentos. «Não sei» é uma resposta válida: serve para a IA saber por onde começar." : "Como no teste: papel e formulário, sem apontamentos."));
    var resp = 0;
    q.perguntas.forEach(function (p, i) {
      var r = q.respostas[i]; if (r !== undefined) resp++;
      card.append(h("div", { class: "quiz" }, h("div", { class: "t" }, (i + 1) + ". " + p.pergunta),
        h("div", { class: "opcoes" }, p.opcoes.map(function (o, j) {
          var cls = r === undefined ? "" : j === p.certa ? "ok" : j === r ? "warn" : "";
          return btn(o, "opcao " + cls, function () { if (q.respostas[i] === undefined) { q.respostas[i] = j; redesenhar(); } }, { disabled: r !== undefined && j !== r && j !== p.certa ? true : null });
        }).concat(r === undefined ? [btn("Não sei", "opcao ghost", function () { q.respostas[i] = -1; redesenhar(); })] : [])),
        r !== undefined ? h("p", { class: "hint" }, (r === p.certa ? "Certo. " : r === -1 ? "Não sabias. " : "Não. ") + (p.explicacao || "")) : null));
    });
    var fim = resp === q.perguntas.length;
    if (fim) {
      var pc = F.pct(q.perguntas, q.respostas), falh = F.erradas(q.perguntas, q.respostas);
      card.append(h("p", { class: "mono" }, "Resultado: " + pc + "% (" + (q.perguntas.length - falh.length) + "/" + q.perguntas.length + ")"));
      if (falh.length) card.append(h("p", { class: "hint" }, (diag ? "Lacunas: " : "Vão para o caderno de erros e voltam amanhã: ") +
        falh.map(function (x) { return x.q.conceito; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).join(" · ")));
    } else card.append(h("p", { class: "hint mono" }, resp + " de " + q.perguntas.length + " respondidas"));
    card.append(h("div", { class: "row" },
      fim ? btn("Guardar e continuar", "primary", function () {
        var patch = diag ? F.aplicarDiagnostico(it, q.perguntas, q.respostas, P.hoje()) : F.aplicarTeste(it, q.perguntas, q.respostas, P.hoje());
        guardarTema(it, patch); t.quiz = null;
        P.toast(diag ? "Diagnóstico guardado: partes de " + patch.diag.pct + "%." : "Mini-teste guardado: " + patch.testes[patch.testes.length - 1].pct + "%.");
        redesenhar(); window.scrollTo(0, 0);
      }) : null,
      h("span", { class: "spacer" }),
      btn(diag ? "Saltar diagnóstico" : "Cancelar", "ghost", function () { if (diag) guardarTema(it, { diagPendente: null }); t.quiz = null; redesenhar(); })));
    box.append(card);
    setTimeout(function () { IA.matematica(card); }, 0);
  }

  /* Painel FASTER do tema: progresso, sessão de hoje, conceitos e caderno de erros */
  function painelFaster(it) {
    var t = S.tut, hoje = P.hoje(), cs = it.conceitos || [], dev = F.devidos(it, hoje), novo = F.proximoNovo(it);
    var ap = cs.filter(function (c) { return c.feito; }).length, ut = F.ultimoTeste(it), mt = F.meta(it);
    var wrap = h("div", { class: "stack-s" });
    // matéria (Gemini Notebook) e IA que ensina
    var com = IA.comChave(), atualIA = iaDe(it) || com[0] || "";
    var selIA = h("select", { id: "tut-ia", class: "inline", "aria-label": "IA que ensina", on: { change: function (e) { guardarTema(it, { ia: e.target.value }); } } },
      com.map(function (f) { return h("option", { value: f, selected: f === atualIA }, IA.FORNECEDORES[f].nome); }));
    var fo = it.fonte;
    var taF = h("textarea", { id: "tut-fonte", rows: "6", placeholder: "Cola aqui a resposta do Gemini Notebook (ou o texto da sebenta) sobre este tema", on: { input: function (e) { t.fonteTxt = e.target.value; } } });
    taF.value = t.fonteTxt != null ? t.fonteTxt : (fo && fo.texto) || "";
    var urlCad = (fo && fo.url) || ((cadernos().filter(function (k) { return k.cadeira === it.cadeira; })[0]) || {}).url;
    var msgF = h("span", { class: "hint", role: "status" }, t.msgCaderno || "");
    wrap.append(h("div", { class: "card" },
      h("div", { class: "row" }, h("span", { class: "label" }, "Matéria"), h("span", { class: "small" },
        fo && fo.texto ? (fo.caderno ? "do caderno «" + fo.caderno + "»" : "colada por ti") + " · " + P.curta(fo.d) : "sem matéria da sebenta (a IA usa o que sabe)"),
        h("span", { class: "spacer" }), h("span", { class: "label" }, "Ensina"), com.length ? selIA : h("a", { href: "#definicoes", class: "small" }, "pôr chave")),
      h("details", { class: "feitos", open: t.verFonte || null, on: { toggle: function (e) { t.verFonte = e.target.open; } } },
        h("summary", null, fo && fo.texto ? "Ver ou atualizar a matéria" : "Juntar matéria do Gemini Notebook"),
        h("div", { class: "stack-s" },
          h("div", { class: "row" }, botaoCaderno(urlCad, it.tema, "Copiar pedido e abrir o caderno ↗", function (m) { t.msgCaderno = m; msgF.textContent = m; }), msgF),
          t.copiaManual ? h("textarea", { readonly: true, rows: "4", class: "mono small", "aria-label": "Pedido para copiar" }, t.copiaManual) : null,
          taF,
          h("div", { class: "row" }, btn("Guardar matéria", "", function () {
            var txt = (t.fonteTxt != null ? t.fonteTxt : taF.value).trim();
            guardarTema(it, { fonte: txt ? { texto: txt.slice(0, MAX_FONTE), caderno: (fo && fo.caderno) || "", url: urlCad || "", d: P.hoje() } : null });
            t.fonteTxt = null; t.copiaManual = null; P.toast(txt ? "Matéria guardada: as próximas sessões usam-na." : "Matéria tirada.");
          }))))));
    var metaIn = h("input", { type: "number", id: "tut-meta", min: "10", max: "100", step: "5", value: String(mt), class: "num", "aria-label": "Meta em %",
      on: { change: function (e) { var v = parseInt(e.target.value, 10); if (v >= 10 && v <= 100) guardarTema(it, { meta: v }); } } });
    wrap.append(h("div", { class: "card" },
      h("div", { class: "row" }, h("span", { class: "label" }, "Progresso"), h("span", { class: "spacer" }),
        h("span", { class: "mono small" }, "Partida " + (it.diag ? it.diag.pct + "%" : "—") + " → último teste " + (ut ? ut.pct + "%" : "—") + " → meta "), metaIn, h("span", { class: "mono small" }, "%")),
      h("div", { class: "progress" }, h("div", { style: "width:" + (cs.length ? ap / cs.length * 100 : 0) + "%" })),
      h("div", { class: "hint small" }, ap + "/" + cs.length + " conceitos aprendidos · nível " + (it.nivel || 0) + "/5 · objetivo: " + (F.MODOS[it.modo || "exame"] || F.MODOS.exame).nome +
        (it.lacunas && it.lacunas.length ? " · lacunas do diagnóstico: " + it.lacunas.join(", ") : ""))));

    var passos = [
      ["Rever de memória", dev.length ? dev.map(function (c) { return c.nome; }).join(" · ") + " — explicas por palavras tuas ou resolves um mini-exercício" : "nada para rever hoje (salta)", "~10 min"],
      ["Conceito novo", novo ? novo.nome : "todos aprendidos: faz um mini-teste", "~20 min"],
      ["Exercícios do tipo do teste", "um de cada vez, com foto da resolução se quiseres", "~40 min"],
      ["Erros", "o tutor volta ao que falhaste com um exercício parecido", "~15 min"],
      ["Terminar sessão", "guarda o que aprendeste, agenda as revisões e o caderno de erros", "~5 min"]
    ];
    var sessao = h("div", { class: "card" }, h("h2", null, "Sessão de hoje"),
      h("ol", { class: "passos" }, passos.map(function (p) { return h("li", null, h("b", null, p[0]), " — ", p[1], " ", h("span", { class: "hint small mono" }, p[2])); })));
    var acoes = h("div", { class: "row" });
    if (!it.mensagens.length) acoes.append(btn(t.aEsperar ? "…" : "Começar sessão", "primary", function () { enviarTutor("Começa a sessão de hoje.", true); }, { disabled: t.aEsperar || null }));
    acoes.append(btn(t.aEsperar ? "…" : "Mini-teste (6 perguntas)", "", function () { gerarTeste(it); },
      { disabled: t.aEsperar || !ap || null, title: ap ? "Escolha múltipla sobre os conceitos aprendidos" : "Primeiro aprende pelo menos um conceito" }));
    if (dev.length) acoes.append(btn("Rever «" + dev[0].nome + "» pelo método Feynman", "", function () { abrirFeynman(it.cadeira, it.tema, dev[0].nome); }, { title: "Explicas tu, a IA aponta as falhas" }));
    if (it.diagPendente && it.diagPendente.length) acoes.append(btn("Fazer o diagnóstico", "", function () { t.quiz = { tipo: "diag", perguntas: it.diagPendente, respostas: {} }; redesenhar(); }));
    sessao.append(acoes);
    wrap.append(sessao);

    var lista = h("div", { class: "list" }, cs.map(function (c, i) {
      var estado = !c.feito ? "por aprender" : c.proxima <= hoje ? "rever hoje" : "rever " + P.curta(c.proxima);
      return h("div", { class: "item" },
        h("button", { type: "button", class: "estado-t conceito " + (c.feito ? "dominado" : "por-comecar"), title: c.feito ? "Marcar como por aprender" : "Marcar como aprendido", on: { click: function () {
          var novaLista = cs.map(function (x) { return Object.assign({}, x); });
          novaLista[i] = c.feito ? Object.assign({}, c, { feito: false, aprendido: null, nrev: 0, proxima: null }) : F.aprender(c, hoje);
          guardarTema(it, { conceitos: novaLista });
        } } }, c.feito ? "✓" : "○"),
        h("div", { class: "body" }, h("div", { class: "t" }, (i + 1) + ". " + c.nome),
          h("div", { class: "hint small" }, estado + (c.feito ? " · " + P.plural(c.nrev || 0, "revisão", "revisões") + (c.falhas ? " · " + P.plural(c.falhas, "falha", "falhas") : "") : ""))),
        h("div", { class: "acts" }, btn("Explicar", "ghost", function () { abrirFeynman(it.cadeira, it.tema, c.nome); }, { title: "Explicar este conceito pelo método Feynman" })));
    }));
    wrap.append(h("details", { class: "feitos" }, h("summary", null, "Conceitos do tema (" + cs.length + ")"), lista,
      h("div", { class: "row" }, btn("Refazer plano", "ghost", function () {
        P.acao("Plano apagado.", function () { guardarTema(it, { conceitos: [], diag: null, diagPendente: null, lacunas: [] }); });
      }, { title: "Apaga os conceitos e o diagnóstico deste tema (o caderno de erros fica)" }))));

    var ers = it.erros || [];
    if (ers.length) wrap.append(h("details", { class: "feitos" }, h("summary", null, "Caderno de erros (" + ers.length + ")"),
      h("div", { class: "list" }, ers.map(function (e, i) {
        return h("div", { class: "item" }, h("div", { class: "body" },
          h("div", { class: "t" }, e.pergunta), e.tua ? h("div", { class: "small" }, h("b", null, "Tu: "), e.tua) : null,
          e.certa ? h("div", { class: "small" }, h("b", null, "Certo: "), e.certa) : null, e.porque ? h("div", { class: "hint small" }, e.porque) : null,
          h("div", { class: "hint small" }, P.curta(e.d) + (e.conceito ? " · " + e.conceito : ""))),
          h("div", { class: "acts" }, btn("×", "ghost", function () { guardarTema(it, { erros: ers.filter(function (x, j) { return j !== i; }) }); }, { "aria-label": "Tirar este erro" })));
      }))));
    return wrap;
  }

  function vistaTutor(box) {
    var t = S.tut, it = t.id ? P.Store.item("tutor", t.id) : null;
    if (!it || it.del) { S.tut.id = null; vistaTemasAprender(box); return; }
    it.mensagens = it.mensagens || [];
    box.append(h("div", { class: "row" }, btn("← Temas", "ghost", function () { S.tut.id = null; S.tut.quiz = null; redesenhar(); }), h("span", { class: "spacer" }),
      P.chip(it.cadeira), h("b", null, it.tema)));
    var temPlano = (it.conceitos || []).length > 0;
    if (t.quiz) { vistaQuiz(it, box); if (t.erro) box.append(erroBox(t.erro)); return; }
    if (!temPlano && (t.verPlano[it.id] || (!it.mensagens.length && !t.semPlano[it.id]))) {
      box.append(cartaoPlano(it));
      if (t.verPlano[it.id]) box.append(h("div", { class: "row" }, btn("Voltar à conversa", "ghost", function () { t.verPlano[it.id] = false; redesenhar(); })));
      return;
    }
    if (temPlano) box.append(painelFaster(it));
    else box.append(h("div", { class: "row" }, h("span", { class: "label" }, "Nível " + (it.nivel || 0) + "/5"),
      h("div", { class: "progress grow" }, h("div", { style: "width:" + ((it.nivel || 0) / 5 * 100) + "%" })),
      btn("Criar plano FASTER", "ghost", function () { t.verPlano[it.id] = true; redesenhar(); }, { title: "Divide o tema em conceitos, com diagnóstico e revisões" })));
    if (it.cheatsheet) box.append(h("details", { class: "feitos", open: t.verCheat || null, on: { toggle: function (e) { t.verCheat = e.target.open; } } },
      h("summary", null, "Cheat sheet deste tema"), h("div", { class: "card material" }, md(it.cheatsheet))));
    if (!temPlano && !it.mensagens.length) box.append(h("div", { class: "row" }, btn("Começar sessão", "primary", function () { enviarTutor("Olá! Quero aprender este tema. Começa.", true); }, { disabled: t.aEsperar || null })));
    var chat = h("div", { class: "chat", id: "chat-tut" });
    it.mensagens.forEach(function (m, i) { if (!(i === 0 && m.oculta)) chat.append(bolha(m)); });
    if (t.aEsperar) chat.append(h("div", { class: "msg assistant a-pensar" }, "A pensar…"));
    if (it.mensagens.length || t.aEsperar) box.append(chat);
    if (t.erro) box.append(erroBox(t.erro));
    if (!it.mensagens.length && !t.aEsperar) return;
    var ta = h("textarea", { id: "tut-in", rows: "2", placeholder: "A tua resposta, explicação ou dúvida… (podes anexar uma foto da tua resolução)", on: {
      input: function (e) { t.texto = e.target.value; },
      keydown: function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); enviarTutor(); } } } });
    ta.value = t.texto;
    var fi = h("input", { type: "file", id: "tut-foto", accept: "image/*", class: "sr", on: { change: async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return;
      try { t.imagem = await IA.lerFicheiro(f); } catch (er) { t.erro = er.message; } redesenhar();
    } } });
    box.append(h("div", { class: "row chat-in" }, ta, btn("Enviar", "primary", function () { enviarTutor(); }, { disabled: t.aEsperar || null })));
    box.append(h("div", { class: "row" }, h("label", { class: "button-like", for: "tut-foto" }, t.imagem ? "Foto: " + t.imagem.nome : "Anexar foto da resolução"), fi,
      t.imagem ? btn("Tirar foto", "ghost", function () { t.imagem = null; redesenhar(); }) : null,
      h("span", { class: "spacer" }),
      btn(t.aEsperar ? "…" : "Terminar sessão", "", terminarSessao, { disabled: t.aEsperar || it.mensagens.length < 3 || null, title: "Guarda o que aprendeste, agenda as revisões, atualiza a cheat sheet e o caderno de erros" })));
    setTimeout(function () { var el = document.getElementById("chat-tut"); if (el) { el.scrollTop = el.scrollHeight; IA.matematica(el); } }, 0);
  }

  function blocoFaster(it) {
    var cs = it.conceitos || [];
    if (!cs.length) return "";
    var hoje = P.hoje(), dev = F.devidos(it, hoje), novo = F.proximoNovo(it);
    var ers = (it.erros || []).slice(0, 6).map(function (e) { return "- [" + (e.conceito || "?") + "] " + e.pergunta + (e.porque ? " → " + e.porque : ""); }).join("\n");
    return "\n\n" + (F.MODOS[it.modo || "exame"] || F.MODOS.exame).prompt + "\n" +
      "PLANO DO TEMA (conceitos, pela ordem):\n" + cs.map(function (c, i) { return (i + 1) + ". " + c.nome + (c.feito ? " [aprendido]" : ""); }).join("\n") + "\n" +
      (it.diag ? "Diagnóstico inicial: " + it.diag.pct + "%." + (it.lacunas && it.lacunas.length ? " Lacunas: " + it.lacunas.join("; ") + " (se forem bases, trata-as em 2-3 minutos quando aparecerem, sem desviar a sessão)." : "") + "\n" : "") +
      (ers ? "ERROS RECENTES DO ALUNO:\n" + ers + "\n" : "") +
      "ESTRUTURA DE CADA SESSÃO (método FASTER), por esta ordem e um passo de cada vez:\n" +
      "a) Revisão — " + (dev.length ? "conceitos para rever hoje: " + dev.map(function (c) { return "«" + c.nome + "»"; }).join(", ") + ". Para cada um, pede-lhe que o explique de memória por palavras dele, como se ensinasse um colega, OU que o aplique num mini-exercício (alterna). Avalia: certo / incompleto / errado; se falhar, dá uma pista, não a resposta." : "não há conceitos para rever hoje: salta este passo.") + "\n" +
      "b) Conceito novo — " + (novo ? "«" + novo.nome + "». Primeiro uma pergunta rápida para ver o que já sabe; depois o mínimo de explicação, visual." : "todos os conceitos estão aprendidos: faz exercícios de teste que misturem vários conceitos e diz-lhe para fazer o mini-teste.") + "\n" +
      "c) Exercícios do tipo do teste sobre esse conceito, um de cada vez, a subir de dificuldade.\n" +
      "d) Erros — quando ele errar, diz claramente qual foi o erro e porquê; antes de acabar, volta a um exercício parecido com o que falhou (ou com os erros recentes acima).\n" +
      "e) Ensinar — no fim do conceito pede-lhe que o explique como numa pergunta de desenvolvimento do teste, e corrige.\n" +
      "Começa cada mensagem com o passo em negrito (ex.: **Revisão 1/2**, **Conceito novo**, **Exercício 2**, **Erros**). Quando a sessão chegar ao fim ou ele disser que tem de parar, diz-lhe para carregar em «Terminar sessão».";
  }
  function sistemaTutor(it) {
    var ant = (it.sessoes || []).slice(-4).map(function (s) { return "- " + s.d + ": " + s.resumo; }).join("\n");
    var temPlano = (it.conceitos || []).length > 0;
    return sistemaBase(it) + "\nÉs o professor particular dele no tema «" + it.tema + "».\n" +
      "MÉTODO (cumpre sempre, mesmo que o aluno peça o contrário):\n" +
      (temPlano ? "" : "1. Na primeira mensagem de uma sessão, faz um diagnóstico rápido: uma pergunta ou mini-exercício para ver o que ele já sabe.\n") +
      "2. Explica só o mínimo necessário, com uma imagem mental, esquema ou analogia visual. Nunca blocos longos de teoria.\n" +
      "3. Dá UM exercício do tipo dos testes de cada vez e espera pela tentativa dele.\n" +
      "4. Nunca dês a resolução completa antes de ele tentar. Se errar, aponta onde está o erro e dá uma pista; se encalhar duas vezes, mostra só o passo seguinte.\n" +
      "5. Mensagens curtas (máx. ~120 palavras), um passo de cada vez, e termina com uma pergunta ou tarefa concreta.\n" +
      "6. Se ele enviar uma foto da resolução, corrige-a linha a linha.\n" +
      "7. Ele usa formulário nos testes: o objetivo é saber aplicar e resolver, não decorar." +
      blocoFaster(it) + "\n" +
      (ant ? "\nSESSÕES ANTERIORES (resumos):\n" + ant + "\n" : "") +
      (it.cheatsheet ? "\nCHEAT SHEET ATUAL:\n" + it.cheatsheet + "\n" : "") +
      "\nNível atual do aluno neste tema: " + (it.nivel || 0) + "/5.";
  }
  async function enviarTutor(texto, oculta) {
    var t = S.tut, it = P.Store.item("tutor", t.id);
    if (!it || t.aEsperar) return;
    texto = (texto || t.texto || "").trim();
    if (!texto && !t.imagem) return;
    if (!iaDe(it) && !IA.pronto()) { t.erro = "Falta escolher a IA e colar a chave em Definições."; redesenhar(); return; }
    var img = t.imagem;
    var msgs = (it.mensagens || []).concat([{ role: "user", texto: (texto || "Corrige a minha resolução.") + (img ? " [foto: " + img.nome + "]" : ""), oculta: oculta || undefined }]);
    P.Store.alterar("tutor", it.id, { mensagens: msgs.slice(-40) });
    t.texto = ""; t.imagem = null; t.erro = ""; t.aEsperar = true; redesenhar();
    try {
      var hist = msgs.slice(-20).map(function (m, i, arr) {
        var cont = m.texto;
        if (i === arr.length - 1 && img) cont = [{ tipo: "texto", texto: texto || "Corrige a minha resolução." }, img];
        return { role: m.role, conteudo: cont };
      });
      var r = await IA.pedir({ fornecedor: iaDe(it), sistema: sistemaTutor(it), mensagens: hist, maxTokens: 1500 });
      var atual = P.Store.item("tutor", it.id) || it;
      P.Store.alterar("tutor", it.id, { mensagens: (atual.mensagens || []).concat([{ role: "assistant", texto: r.trim() || "(sem resposta)" }]).slice(-40) });
    } catch (e) { t.erro = e.message; }
    t.aEsperar = false; redesenhar();
  }
  async function terminarSessao() {
    var t = S.tut, it = P.Store.item("tutor", t.id);
    if (!it || t.aEsperar) return;
    t.aEsperar = true; t.erro = ""; redesenhar();
    try {
      var conversa = it.mensagens.map(function (m) { return (m.role === "user" ? "ALUNO: " : "TUTOR: ") + m.texto; }).join("\n\n");
      var temPlano = (it.conceitos || []).length > 0;
      var r = await IA.pedirJson({
        fornecedor: iaDe(it),
        sistema: sistemaTutor(it),
        prompt: "A sessão terminou. Conversa da sessão:\n\n" + conversa + "\n\nResponde só com JSON: {\"resumo\": \"2-3 frases: o que se trabalhou, o que ele já faz bem e o que falhou\", " +
          "\"cheatsheet\": \"cheat sheet COMPLETA e atualizada do tema em Markdown (fórmulas, método em passos, erros a evitar), máx. 250 palavras, juntando a anterior\", " +
          "\"nivel\": 0-5 (0 = nada, 3 = faz exercícios típicos com pistas, 5 = faz sozinho exercícios de teste), \"proximo\": \"o que fazer na próxima sessão, numa frase\"" +
          (temPlano ? ", \"aprendidos\": [\"nomes EXATOS dos conceitos do plano que trabalhou nesta sessão e já consegue aplicar (pode ser vazio)\"], " +
            "\"revistos\": [{\"conceito\": \"nome EXATO\", \"bem\": true}] (só os conceitos que reviu de memória nesta sessão; bem = explicou/aplicou sem ajuda), " +
            "\"erros\": [{\"conceito\": \"nome\", \"pergunta\": \"enunciado curto\", \"tua\": \"o que ele fez\", \"certa\": \"o certo\", \"porque\": \"a causa do erro, numa frase\"}] (só erros reais desta sessão, máx. 5)" : "") + "}",
        maxTokens: 3500
      });
      var nivel = Math.max(0, Math.min(5, parseInt(r.nivel, 10) || it.nivel || 0));
      var patch = {
        sessoes: (it.sessoes || []).concat([{ d: P.hoje(), resumo: (r.resumo || "") + (r.proximo ? " Próxima: " + r.proximo : "") }]).slice(-20),
        cheatsheet: r.cheatsheet || it.cheatsheet || "", nivel: nivel, mensagens: []
      };
      if (temPlano) Object.assign(patch, F.aplicarSessao(it, r, P.hoje()));
      guardarTema(it, patch);
      var nAp = temPlano ? patch.conceitos.filter(function (c) { return c.feito; }).length : 0;
      P.toast("Sessão guardada. Nível " + nivel + "/5" + (temPlano ? " · " + nAp + "/" + patch.conceitos.length + " conceitos" : "") + "." + (r.proximo ? " Próxima: " + r.proximo : ""));
      t.verCheat = true;
    } catch (e) { t.erro = e.message; }
    t.aEsperar = false; redesenhar();
  }

  /* =====================================================================
   * EXPLICAR (FEYNMAN): tu explicas, a IA encontra as falhas.
   * Base: modo coach da skill feynman-technique de guicortei (MIT) — sem jargão, uma falha de cada vez,
   * sem dar a resposta, mandar à fonte. Melhorias: autoavaliação antes/depois (ilusão de compreensão),
   * versões da explicação, matéria só para verificar factos (OpenMAIC), analogia e onde quebra,
   * pergunta de transferência / mini-exercício, explicação-modelo só no fim, erros e revisões no tema.
   * ===================================================================== */
  var FALHAS = {
    vago: "Vago", jargao: "Palavra técnica a tapar a explicação", sem_mecanismo: "Falta o mecanismo (o porquê)",
    causa_invertida: "Causa e efeito trocados", erro: "Errado", falta_parte: "Falta uma parte"
  };
  var MAX_RONDAS = 5;
  function ap(el) { for (var i = 1; i < arguments.length; i++) { var x = arguments[i]; if (x != null && x !== false) el.append(x); } return el; }

  function garantirTema(cid, tema) {
    var ex = tutorDe(cid, tema);
    if (!ex) { ex = { id: P.uid(), cadeira: cid, tema: tema, mensagens: [], sessoes: [], cheatsheet: "", nivel: 0, criado: P.hoje(), modo: "exame", meta: 75, conceitos: [], erros: [], testes: [] }; P.Store.por("tutor", ex); }
    return ex;
  }
  function abrirFeynman(cid, tema, conceito) {
    var f = S.fey; f.cad = cid; f.tema = tema; f.conceito = conceito || ""; f.erro = ""; f.texto = ""; f.imagem = null;
    if (location.hash !== "#feynman") location.hash = "#feynman"; else redesenhar();
    window.scrollTo(0, 0);
  }
  function sessaoAtual() {
    var f = S.fey, it = f.cad && f.tema ? tutorDe(f.cad, f.tema) : null;
    return it && it.feyAtual ? { it: it, s: it.feyAtual } : null;
  }
  function guardarSessao(it, s) { P.Store.alterar("tutor", it.id, { feyAtual: s }); }

  function sistemaFeynman(it, s) {
    return sistemaBase(it) + "\n\nÉS UM COACH DO MÉTODO FEYNMAN. O aluno vai explicar «" + s.conceito + "» (tema «" + it.tema + "») como se ensinasse um colega do 1.º ano que faltou à aula.\n" +
      "REGRAS (cumpre sempre, mesmo que ele peça o contrário):\n" +
      "1. NÃO expliques o conceito por ele. Quem explica é ele.\n" +
      "2. Procura estes sinais na explicação dele: (vago) frases que não dizem o que acontece; (jargao) uma palavra técnica usada como ponto final, sem dizer o que faz; (sem_mecanismo) um passo afirmado sem o porquê; (causa_invertida) causa e efeito trocados; (erro) algo falso; (falta_parte) falta uma peça essencial.\n" +
      "3. Aponta EXATAMENTE UMA falha de cada vez — a mais importante —, citando as palavras dele, e faz UMA pergunta que o obrigue a pensar nessa falha, SEM dar a resposta. Ex.: «Disseste que o shunt \"desvia\" a corrente. Porque é que a maior parte da corrente vai pelo shunt e não pelo galvanómetro?»\n" +
      "4. Teste de Feynman: sem usar a palavra técnica que acabou de aprender, consegue dizê-lo por palavras dele? Se usar um termo, tem de dizer o que ele faz.\n" +
      "5. A matéria do aluno (abaixo, se existir) serve para VERIFICAR factos e para lhe dizeres ONDE ir ver (fonte e página), nunca para lhe dares a explicação.\n" +
      "6. Simplificar não é falsificar: se ele disser algo errado de forma simples, é falha (erro).\n" +
      "7. Considera a explicação pronta quando um colega do 1.º ano conseguiria perceber o mecanismo e aplicá-lo num exercício. Não exijas perfeição de manual.\n" +
      "8. Português de Portugal, curto e direto, tom de colega exigente.";
  }
  function historicoRondas(s) {
    return (s.rondas || []).map(function (r, i) {
      return "VERSÃO " + (i + 1) + " DO ALUNO:\n" + r.texto + (r.r ? "\nFALHA APONTADA: " + (r.r.tipo || "") + " — " + (r.r.pergunta || "") : "");
    }).join("\n\n");
  }
  async function pedirFey(it, s, prompt, img, maxT) {
    var cont = img ? [{ tipo: "texto", texto: prompt }, img] : prompt;
    return IA.pedirJson({ fornecedor: iaDe(it), sistema: sistemaFeynman(it, s), mensagens: [{ role: "user", conteudo: cont }], maxTokens: maxT || 1500 });
  }

  async function comecarFeynman() {
    var f = S.fey;
    if (!f.cad || !f.tema.trim() || !f.conceito.trim()) { f.erro = "Escolhe a cadeira, o tema e o conceito que vais explicar."; redesenhar(); return; }
    if (f.auto == null) { f.erro = "Antes de começar, diz quanto achas que percebes (0 a 5)."; redesenhar(); return; }
    var it = garantirTema(f.cad, f.tema.trim());
    if (f.ia) P.Store.alterar("tutor", it.id, { ia: f.ia });
    var s = { id: P.uid(), d: P.hoje(), conceito: f.conceito.trim(), modo: f.modo, auto: f.auto, fase: "explicar", rondas: [], analogia: null, transfer: null };
    guardarSessao(it, s); f.erro = ""; f.texto = ""; redesenhar(); window.scrollTo(0, 0);
  }

  async function enviarExplicacao(pistaMaior) {
    var f = S.fey, cur = sessaoAtual(); if (!cur || f.aEsperar) return;
    var it = cur.it, s = cur.s, texto = (f.texto || "").trim(), img = f.imagem;
    if (!pistaMaior && texto.length < 15 && !img) { f.erro = "Escreve (ou dita) a tua explicação — pelo menos umas frases."; redesenhar(); return; }
    if (!iaDe(it) && !IA.pronto()) { f.erro = "Falta escolher a IA e colar a chave em Definições."; redesenhar(); return; }
    f.aEsperar = true; f.erro = ""; redesenhar();
    var n = s.rondas.length;
    var prompt = (n ? "Explicações anteriores e falhas já apontadas:\n" + historicoRondas(s) + "\n\n" : "") +
      (pistaMaior ? "O aluno ENCALHOU na última falha apontada e pede uma pista maior. Dá-lhe uma pista mais concreta (uma ideia, uma imagem ou o primeiro passo do raciocínio), mas NÃO a explicação completa; depois pede-lhe que volte a explicar só essa parte.\n" :
        "VERSÃO " + (n + 1) + " DO ALUNO" + (f.ultimoAudio ? " (explicada oralmente e transcrita: ignora erros de transcrição e a forma falada; avalia o conteúdo)" : "") + ":\n" + (texto || "(enviou só um esquema em foto)") + (img ? "\n(Em anexo, um esquema desenhado por ele.)" : "") + "\n\n") +
      "Avalia a versão mais recente. Responde só com JSON: {\"veredito\": \"falha\" ou \"pronto\", \"tipo\": \"vago|jargao|sem_mecanismo|causa_invertida|erro|falta_parte\" (só se falha), \"citacao\": \"as palavras EXATAS dele onde está a falha (curto)\", \"pergunta\": \"UMA pergunta que o faça pensar nessa falha, sem dar a resposta\" (ou, se pronto, um elogio concreto e curto), \"fonte\": \"onde ir ver na matéria do aluno (fonte e página) ou null\", \"forte\": \"uma coisa que ele explicou bem, numa frase\", \"notas\": {\"precisao\": 0-5, \"clareza\": 0-5, \"mecanismo\": 0-5, \"exemplos\": 0-5}}";
    try {
      var r = await pedirFey(it, s, prompt, pistaMaior ? null : img);
      var atual = (P.Store.item("tutor", it.id) || it).feyAtual || s;
      var nova = Object.assign({}, atual);
      if (pistaMaior) {
        nova.rondas = atual.rondas.slice();
        var ult = Object.assign({}, nova.rondas[nova.rondas.length - 1]);
        ult.pista = r.pergunta || r.pista || ""; nova.rondas[nova.rondas.length - 1] = ult;
      } else {
        nova.rondas = atual.rondas.concat([{ texto: texto, img: img ? img.nome : null, oral: f.ultimoAudio ? true : undefined, r: limparAvaliacao(r) }]);
        f.ultimoAudio = 0;
        f.texto = ""; f.imagem = null;
        if (r.veredito === "pronto") nova.fase = "analogia";
      }
      guardarSessao(it, nova);
    } catch (e) { f.erro = e.message; }
    f.aEsperar = false; redesenhar();
  }
  function limparAvaliacao(r) {
    var n = r && r.notas || {};
    function v(x) { x = Number(x); return isFinite(x) ? Math.max(0, Math.min(5, Math.round(x * 2) / 2)) : 0; }
    return { veredito: r.veredito === "pronto" ? "pronto" : "falha", tipo: FALHAS[r.tipo] ? r.tipo : (r.veredito === "pronto" ? "" : "vago"),
      citacao: String(r.citacao || ""), pergunta: String(r.pergunta || ""), fonte: r.fonte && r.fonte !== "null" ? String(r.fonte) : "",
      forte: String(r.forte || ""), notas: { precisao: v(n.precisao), clareza: v(n.clareza), mecanismo: v(n.mecanismo), exemplos: v(n.exemplos) } };
  }
  function mediaNotas(r) { if (!r || !r.notas) return 0; var n = r.notas; return Math.round((n.precisao + n.clareza + n.mecanismo + n.exemplos) / 4 * 10) / 10; }

  async function enviarAnalogia(saltar) {
    var f = S.fey, cur = sessaoAtual(); if (!cur || f.aEsperar) return;
    var it = cur.it, s = Object.assign({}, cur.s);
    if (saltar) { s.analogia = { saltada: true }; s.fase = "transferir"; guardarSessao(it, s); return gerarTransfer(); }
    var texto = (f.texto || "").trim(); if (texto.length < 10) { f.erro = "Escreve a tua analogia e onde achas que ela deixa de funcionar."; redesenhar(); return; }
    f.aEsperar = true; f.erro = ""; redesenhar();
    try {
      var r = await pedirFey(it, s, "Explicação final do aluno:\n" + (s.rondas[s.rondas.length - 1] || {}).texto + "\n\nANALOGIA DO ALUNO (e onde ele acha que quebra):\n" + texto +
        "\n\nAvalia a analogia. Responde só com JSON: {\"funciona\": \"o que a analogia mostra bem, numa frase\", \"quebra\": \"onde ela deixa de funcionar e porquê — o ponto exato em que levaria a um erro num exercício\", \"acertou_onde_quebra\": true/false, \"melhor\": \"uma sugestão curta para a tornar mais fiel, ou null\"}");
      s.analogia = { texto: texto, r: r }; f.texto = ""; guardarSessao(it, s);
    } catch (e) { f.erro = e.message; }
    f.aEsperar = false; redesenhar();
  }
  async function gerarTransfer() {
    var f = S.fey, cur = sessaoAtual(); if (!cur) return;
    var it = cur.it, s = Object.assign({}, cur.s, { fase: "transferir" });
    f.aEsperar = true; f.erro = ""; guardarSessao(it, s); redesenhar();
    try {
      var r = await pedirFey(it, s, "Agora quero ver se ele consegue APLICAR «" + s.conceito + "» numa situação nova. Cria UM mini-exercício do tipo dos testes do ISEP (com valores, resolúvel em 5-10 minutos em papel) ou uma pergunta de transferência (\"e se…?\") que só se resolve percebendo o mecanismo. Usa a matéria do aluno se existir, mas com valores novos. Não dês a solução. Responde só com JSON: {\"pergunta\": \"…\"}");
      s.transfer = { pergunta: String(r.pergunta || "") }; guardarSessao(it, s);
    } catch (e) { f.erro = e.message; }
    f.aEsperar = false; redesenhar();
  }
  async function enviarTransfer() {
    var f = S.fey, cur = sessaoAtual(); if (!cur || f.aEsperar) return;
    var it = cur.it, s = Object.assign({}, cur.s), texto = (f.texto || "").trim(), img = f.imagem;
    if (texto.length < 3 && !img) { f.erro = "Escreve a resposta ou anexa a foto da resolução."; redesenhar(); return; }
    f.aEsperar = true; f.erro = ""; redesenhar();
    try {
      var r = await pedirFey(it, s, "MINI-EXERCÍCIO: " + s.transfer.pergunta + "\n\nRESPOSTA DO ALUNO:\n" + (texto || "(ver foto)") +
        "\n\nCorrige. Responde só com JSON: {\"resultado\": \"certo|parcial|errado\", \"comentario\": \"o que está certo e, se errou, onde exatamente (uma ou duas frases)\", \"solucao\": \"a resolução resumida em passos\"}", img, 2000);
      s.transfer = Object.assign({}, s.transfer, { resposta: texto, img: img ? img.nome : null, r: { resultado: ["certo", "parcial", "errado"].indexOf(r.resultado) >= 0 ? r.resultado : "parcial", comentario: String(r.comentario || ""), solucao: String(r.solucao || "") } });
      f.texto = ""; f.imagem = null; guardarSessao(it, s);
    } catch (e) { f.erro = e.message; }
    f.aEsperar = false; redesenhar();
  }
  async function terminarFeynman() {
    var f = S.fey, cur = sessaoAtual(); if (!cur || f.aEsperar) return;
    var it = cur.it, s = cur.s;
    if (!s.rondas.length) { P.Store.alterar("tutor", it.id, { feyAtual: null }); redesenhar(); return; }
    f.aEsperar = true; f.erro = ""; redesenhar();
    var fim = { modelo: "", lacunas: [] };
    try {
      var r = await pedirFey(it, s, historicoRondas(s) + "\n\nA sessão terminou. Agora sim, mostra-lhe como explicarias «" + s.conceito + "» a um colega (máx. 150 palavras, com o mecanismo e um exemplo; LaTeX entre $…$), para ele comparar com a dele. E lista as lacunas reais que ele teve. Responde só com JSON: {\"modelo\": \"…\", \"lacunas\": [{\"pergunta\": \"a falha, em forma de pergunta\", \"tua\": \"o que ele disse\", \"certa\": \"o certo, numa frase\", \"porque\": \"porque é que isto importa num exercício\"}] (máx. 4)}", null, 2500);
      fim.modelo = String(r.modelo || ""); fim.lacunas = Array.isArray(r.lacunas) ? r.lacunas.slice(0, 4) : [];
    } catch (e) { f.erro = "Não deu para gerar a explicação-modelo (" + e.message + "). O resto foi guardado."; }
    var ultima = s.rondas[s.rondas.length - 1], nota = mediaNotas(ultima.r), pronto = ultima.r && ultima.r.veredito === "pronto";
    var tr = s.transfer && s.transfer.r ? s.transfer.r.resultado : null;
    var reg = { id: s.id, d: s.d, conceito: s.conceito, modo: s.modo, auto: s.auto, nota: nota, rondas: s.rondas.length, pronto: pronto, transfer: tr,
      versoes: [s.rondas[0].texto, ultima.texto].filter(function (x, i, a) { return i === 0 || x !== a[0]; }), notasVersoes: s.rondas.map(function (r) { return mediaNotas(r.r); }),
      falhas: s.rondas.filter(function (r) { return r.r && r.r.veredito === "falha"; }).map(function (r) { return { tipo: r.r.tipo, citacao: r.r.citacao, pergunta: r.r.pergunta }; }),
      analogia: s.analogia && !s.analogia.saltada ? { texto: s.analogia.texto, quebra: s.analogia.r && s.analogia.r.quebra } : null, modelo: fim.modelo };
    var patch = { feyAtual: null, feynman: [reg].concat(it.feynman || []).slice(0, 30) };
    // caderno de erros do tema
    var novosErros = fim.lacunas.map(function (l) { return { conceito: s.conceito, pergunta: "[Feynman] " + (l.pergunta || ""), tua: l.tua || "", certa: l.certa || "", porque: l.porque || "" }; });
    if (novosErros.length) patch.erros = novosErros.map(function (e) { return Object.assign({ d: P.hoje() }, e); }).concat(it.erros || []).slice(0, 40);
    // revisão espaçada do conceito, se for do plano do tema
    var cs = (it.conceitos || []).map(function (c) { return Object.assign({}, c); }), i = F.achar(cs, s.conceito);
    if (i >= 0) {
      var bem = pronto && s.rondas.length <= 3 && tr !== "errado";
      cs[i] = cs[i].feito ? F.rever(cs[i], bem, P.hoje()) : (bem ? F.aprender(cs[i], P.hoje()) : cs[i]);
      patch.conceitos = cs;
    }
    guardarTema(it, patch);
    f.resultado = { itId: it.id, reg: reg, lacunas: fim.lacunas, conceitoPlano: i >= 0 };
    f.aEsperar = false; redesenhar(); window.scrollTo(0, 0);
  }

  /* ---------- vistas ---------- */
  function vistaFeynman(box) {
    var f = S.fey;
    if (f.resultado) { vistaFeyResultado(box); return; }
    var cur = sessaoAtual();
    if (cur) { vistaFeySessao(box, cur.it, cur.s); return; }
    vistaFeyInicio(box);
  }

  function vistaFeyInicio(box) {
    var f = S.fey;
    ap(box, h("p", { class: "hint lead" }, "Tu explicas, a IA procura as falhas. Explica o conceito a um colega que faltou à aula, sem jargão. A IA aponta ",
      h("b", null, "uma falha de cada vez"), ", sem te dar a resposta, até a explicação ficar clara. No fim: uma analogia, um mini-exercício e a comparação com uma explicação-modelo."));
    // em curso noutros temas
    var emCurso = P.Store.lista("tutor").filter(function (x) { return x.feyAtual && daFoco(x.cadeira); });
    if (emCurso.length) ap(box, h("section", null, h("h2", null, "Explicações a meio"), h("div", { class: "list" }, emCurso.map(function (x) {
      return h("div", { class: "item" }, P.chip(x.cadeira), h("div", { class: "body" }, h("div", { class: "t" }, x.feyAtual.conceito), h("div", { class: "hint small" }, x.tema + " · versão " + (x.feyAtual.rondas.length + 1))),
        h("div", { class: "acts" }, btn("Continuar", "", function () { f.cad = x.cadeira; f.tema = x.tema; redesenhar(); })));
    }))));
    var it = f.cad && f.tema ? tutorDe(f.cad, f.tema) : null, cs = it && it.conceitos || [];
    var tema = h("input", { type: "text", id: "fey-tema", list: "fey-temas", value: f.tema, placeholder: "Ex.: Dimensionamento de amperímetros", autocomplete: "off", on: { input: function (e) { f.tema = e.target.value; }, change: function () { redesenhar(); } } });
    var conc = h("input", { type: "text", id: "fey-conc", list: "fey-concs", value: f.conceito, placeholder: "Ex.: Porque é que o shunt vai em paralelo", autocomplete: "off", on: { input: function (e) { f.conceito = e.target.value; } } });
    var dlC = h("datalist", { id: "fey-concs" }, cs.map(function (c) { return h("option", { value: c.nome }); }));
    var card = h("div", { class: "card" },
      h("div", { class: "fields" },
        h("div", { class: "field narrow-2" }, h("label", { class: "label", for: "fey-cad" }, "Cadeira"), selCadeira("fey-cad", f.cad, function (v) { f.cad = v; redesenhar(); })),
        campo("fey-tema", "Tema", tema), datalistTemas("fey-temas", f.cad)),
      h("div", { class: "field" }, h("label", { class: "label", for: "fey-conc" }, "O que vais explicar (um conceito, não o tema todo)"), conc), dlC);
    if (cs.length) ap(card, h("div", { class: "row" }, cs.map(function (c) {
      return btn(c.nome, "toggle small", function () { f.conceito = c.nome; redesenhar(); }, { "aria-pressed": f.conceito === c.nome ? "true" : "false" });
    })));
    ap(card, h("h3", null, "Antes de começar: quanto achas que percebes isto?"),
      h("div", { class: "row" }, [0, 1, 2, 3, 4, 5].map(function (n) {
        return btn(String(n), "toggle", function () { f.auto = n; redesenhar(); }, { "aria-pressed": f.auto === n ? "true" : "false", "aria-label": n + " em 5" });
      }), h("span", { class: "hint small" }, "0 = nada · 5 = sei explicar a qualquer pessoa")),
      h("p", { class: "hint small" }, "No fim comparamos com o resultado. Quase toda a gente se dá nota mais alta antes de explicar — é isso que o método apanha."));
    ap(card, h("h3", null, "Quando"),
      h("div", { class: "row" },
        btn("Estou a aprender (procurar falhas)", "toggle", function () { f.modo = "diagnostico"; redesenhar(); }, { "aria-pressed": f.modo === "diagnostico" ? "true" : "false" }),
        btn("Já estudei (confirmar)", "toggle", function () { f.modo = "consolidar"; redesenhar(); }, { "aria-pressed": f.modo === "consolidar" ? "true" : "false" })));
    if (!f.ia) f.ia = iaDe(it) || IA.comChave()[0] || "";
    ap(card, h("h3", null, "Quem avalia"), seletorIA(f.ia, function (v) { f.ia = v; redesenhar(); }));
    ap(card, h("p", { class: "hint small" }, it && it.fonte && it.fonte.texto ? "A IA vai verificar os factos com a matéria deste tema (" + (it.fonte.caderno ? "caderno «" + it.fonte.caderno + "»" : "colada por ti") + ") e dizer-te onde ir ver." :
      "Este tema ainda não tem matéria da sebenta: a IA verifica com o que sabe. Para usar a tua sebenta, junta-a em Aprender um tema."));
    ap(card, h("div", { class: "row" }, btn("Começar a explicar", "primary", comecarFeynman)), erroBox(f.erro));
    ap(box, card);
    // histórico
    var hist = [];
    P.Store.lista("tutor").filter(function (x) { return daFoco(x.cadeira); }).forEach(function (x) { (x.feynman || []).forEach(function (r) { hist.push({ it: x, r: r }); }); });
    hist.sort(function (a, b) { return a.r.d < b.r.d ? 1 : -1; });
    if (hist.length) ap(box, h("section", null, h("h2", null, "Explicações anteriores"), h("div", { class: "list" }, hist.slice(0, 15).map(function (x) {
      var r = x.r;
      return h("details", { class: "item fey-hist" }, h("summary", null, P.chip(x.it.cadeira), " ", h("b", null, r.conceito), h("span", { class: "hint small" }, " · " + P.curta(r.d) + " · antes " + r.auto + "/5 → " + r.nota + "/5 · " + P.plural(r.rondas, "versão", "versões") + (r.transfer ? " · exercício " + r.transfer : ""))),
        h("div", { class: "stack-s" }, h("div", { class: "label" }, "A tua explicação final"), h("p", null, r.versoes[r.versoes.length - 1]),
          r.modelo ? h("div", null, h("div", { class: "label" }, "Explicação-modelo"), md(r.modelo)) : null,
          h("div", { class: "row" }, btn("Explicar outra vez", "", function () { abrirFeynman(x.it.cadeira, x.it.tema, r.conceito); }))));
    }))));
  }

  function barraNotas(r) {
    if (!r || !r.notas) return null;
    var n = r.notas;
    return h("div", { class: "fey-notas" }, [["precisao", "Precisão"], ["clareza", "Clareza"], ["mecanismo", "Mecanismo"], ["exemplos", "Exemplos"]].map(function (k) {
      return h("div", { class: "fey-nota" }, h("span", { class: "small" }, k[1]), h("div", { class: "progress" }, h("div", { style: "width:" + (n[k[0]] / 5 * 100) + "%" })), h("span", { class: "mono small" }, String(n[k[0]])));
    }));
  }
  /* ---------- explicar por áudio ----------
   * Com chave do Gemini: grava (MediaRecorder), converte para WAV 16 kHz e o Gemini transcreve.
   * Sem Gemini: ditado ao vivo do browser (SpeechRecognition), se existir. O texto fica editável antes de enviar. */
  var GRAV = { rec: null, stream: null, partes: [], inicio: 0, timer: null, ditado: null };
  var MAX_SEG = 300;
  function temDitado() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
  function podeGravar() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }
  function modoAudio() { return IA.chave("gemini") && podeGravar() ? "gemini" : temDitado() ? "ditado" : ""; }
  function juntarTexto(novo) {
    var f = S.fey, t = (f.texto || "").trim();
    f.texto = (t ? t + "\n" : "") + novo.trim();
  }
  async function paraWav(blob) {
    var AC = window.AudioContext || window.webkitAudioContext;
    var ctx = new AC();
    var buf = await new Promise(function (res, rej) { blob.arrayBuffer().then(function (ab) { ctx.decodeAudioData(ab, res, rej); }, rej); });
    try { ctx.close(); } catch (e) {}
    var taxa = 16000, n = Math.max(1, Math.ceil(buf.duration * taxa));
    var off = new OfflineAudioContext(1, n, taxa), src = off.createBufferSource();
    src.buffer = buf; src.connect(off.destination); src.start(0);
    var pcm = (await off.startRendering()).getChannelData(0);
    var dv = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    function str(o, t) { for (var i = 0; i < t.length; i++) dv.setUint8(o + i, t.charCodeAt(i)); }
    str(0, "RIFF"); dv.setUint32(4, 36 + pcm.length * 2, true); str(8, "WAVE"); str(12, "fmt ");
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, taxa, true);
    dv.setUint32(28, taxa * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); str(36, "data"); dv.setUint32(40, pcm.length * 2, true);
    for (var i = 0; i < pcm.length; i++) { var v = Math.max(-1, Math.min(1, pcm[i])); dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7FFF, true); }
    var bytes = new Uint8Array(dv.buffer), bin = "";
    for (var k = 0; k < bytes.length; k += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(k, k + 0x8000));
    return btoa(bin);
  }
  async function comecarAudio(conceito) {
    var f = S.fey, modo = modoAudio(); f.erro = "";
    if (!modo) { f.erro = "Este browser não grava áudio. Usa o microfone do teclado (ditado do iPad/iPhone) na caixa de texto."; redesenhar(); return; }
    if (modo === "ditado") {
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition, r = new SR();
      r.lang = "pt-PT"; r.continuous = true; r.interimResults = true;
      var base = (f.texto || "").trim();
      r.onresult = function (e) {
        var fin = "", tmp = "";
        for (var i = 0; i < e.results.length; i++) { if (e.results[i].isFinal) fin += e.results[i][0].transcript + " "; else tmp += e.results[i][0].transcript; }
        f.texto = (base ? base + "\n" : "") + (fin + tmp).trim();
        var ta = document.querySelector("textarea[data-audio]"); if (ta) ta.value = f.texto;
      };
      r.onerror = function (e) { f.erro = e.error === "not-allowed" ? "O microfone não foi autorizado." : "O ditado parou (" + e.error + ")."; };
      r.onend = function () { GRAV.ditado = null; f.gravar = null; redesenhar(); };
      GRAV.ditado = r; r.start(); f.gravar = { estado: "a-gravar", modo: "ditado", inicio: Date.now() }; redesenhar();
      return;
    }
    try { GRAV.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { f.erro = "O microfone não foi autorizado. Permite o acesso ao microfone nas definições do browser."; redesenhar(); return; }
    GRAV.partes = [];
    GRAV.rec = new MediaRecorder(GRAV.stream);
    GRAV.rec.ondataavailable = function (e) { if (e.data && e.data.size) GRAV.partes.push(e.data); };
    GRAV.rec.onstop = function () { transcrever(conceito); };
    GRAV.rec.start(1000); GRAV.inicio = Date.now();
    f.gravar = { estado: "a-gravar", modo: "gemini", inicio: GRAV.inicio };
    clearInterval(GRAV.timer);
    GRAV.timer = setInterval(function () {
      var seg = Math.round((Date.now() - GRAV.inicio) / 1000), el = document.getElementById("fey-rel");
      if (el) el.textContent = Math.floor(seg / 60) + ":" + String(seg % 60).padStart(2, "0");
      if (seg >= MAX_SEG) pararAudio();
    }, 500);
    redesenhar();
  }
  function pararAudio() {
    clearInterval(GRAV.timer);
    if (GRAV.ditado) { try { GRAV.ditado.stop(); } catch (e) {} return; }
    if (GRAV.rec && GRAV.rec.state !== "inactive") GRAV.rec.stop();
    if (GRAV.stream) GRAV.stream.getTracks().forEach(function (t) { t.stop(); });
  }
  function cancelarAudio() {
    clearInterval(GRAV.timer);
    if (GRAV.ditado) { GRAV.ditado.onresult = null; try { GRAV.ditado.abort(); } catch (e) {} }
    if (GRAV.rec) { GRAV.rec.onstop = null; if (GRAV.rec.state !== "inactive") GRAV.rec.stop(); }
    if (GRAV.stream) GRAV.stream.getTracks().forEach(function (t) { t.stop(); });
    GRAV.rec = GRAV.ditado = null; S.fey.gravar = null; redesenhar();
  }
  async function transcrever(conceito) {
    var f = S.fey;
    f.gravar = { estado: "a-transcrever", modo: "gemini" }; redesenhar();
    try {
      var blob = new Blob(GRAV.partes, { type: (GRAV.rec && GRAV.rec.mimeType) || "audio/webm" });
      if (blob.size < 2000) throw new Error("A gravação ficou vazia. Tenta outra vez, mais perto do microfone.");
      var b64 = await paraWav(blob);
      var r = await IA.pedir({ fornecedor: "gemini", maxTokens: 4000, mensagens: [{ role: "user", conteudo: [
        { tipo: "texto", texto: "Transcreve fielmente este áudio, em português de Portugal. É um aluno de engenharia a explicar «" + (conceito || "um conceito") + "» por palavras dele. Escreve exatamente o que ele disse: não corrijas, não completes, não resumas e não acrescentes nada (os erros dele fazem parte do exercício). Tira só hesitações como «hum» e «eh». Fórmulas em texto simples. Responde apenas com a transcrição." },
        { tipo: "audio", mime: "audio/wav", base64: b64 }] }] });
      var txt = String(r || "").trim();
      if (!txt) throw new Error("O Gemini não devolveu texto. Tenta outra vez.");
      juntarTexto(txt);
      f.ultimoAudio = Math.round((Date.now() - GRAV.inicio) / 1000);
    } catch (e) { f.erro = "Não consegui transcrever: " + e.message; }
    GRAV.rec = null; f.gravar = null; redesenhar();
  }
  function blocoAudio(conceito) {
    var f = S.fey, g = f.gravar, modo = modoAudio();
    if (!modo) return h("p", { class: "hint small" }, "Para falar em vez de escrever: no iPad/iPhone usa o microfone do teclado. Com uma chave do Gemini em Definições, podes também gravar aqui.");
    if (g && g.estado === "a-transcrever") return h("div", { class: "row fey-audio" }, h("span", { class: "fey-rec-dot off" }), h("span", null, "A transcrever o áudio…"));
    if (g && g.estado === "a-gravar") return h("div", { class: "row fey-audio a-gravar" }, h("span", { class: "fey-rec-dot" }),
      h("span", null, g.modo === "ditado" ? "A ouvir… o texto vai aparecendo na caixa." : "A gravar "), g.modo === "ditado" ? null : h("span", { id: "fey-rel", class: "mono" }, "0:00"),
      h("span", { class: "spacer" }),
      btn("Parar" + (g.modo === "ditado" ? "" : " e transcrever"), "primary", pararAudio), btn("Cancelar", "ghost", cancelarAudio));
    return h("div", { class: "row fey-audio" },
      btn("🎙 Explicar em áudio", "", function () { comecarAudio(conceito); }, { title: modo === "gemini" ? "Grava até 5 minutos; o Gemini transcreve e podes corrigir antes de enviar" : "Ditado do browser: o texto aparece enquanto falas" }),
      h("span", { class: "hint small" }, modo === "gemini" ? "Gravas, o Gemini transcreve, e revês o texto antes de enviar." : "O texto aparece enquanto falas; revê-o antes de enviar."));
  }

  function entradaTexto(id, rows, placeholder, comFoto, comAudio, conceito) {
    var f = S.fey;
    var ta = h("textarea", { id: id, rows: String(rows), placeholder: placeholder, "data-audio": comAudio ? "1" : null, on: { input: function (e) { f.texto = e.target.value; } } });
    ta.value = f.texto || "";
    if (f.gravar && f.gravar.estado !== "a-gravar") ta.disabled = true;
    var linha = h("div", { class: "row" });
    if (comFoto) {
      var fi = h("input", { type: "file", id: id + "-foto", accept: "image/*", class: "sr", on: { change: async function (e) {
        var fl = e.target.files && e.target.files[0]; e.target.value = ""; if (!fl) return;
        try { f.imagem = await IA.lerFicheiro(fl); } catch (er) { f.erro = er.message; } redesenhar();
      } } });
      ap(linha, h("label", { class: "button-like", for: id + "-foto" }, f.imagem ? "Foto: " + f.imagem.nome : "Anexar esquema ou foto"), fi,
        f.imagem ? btn("Tirar foto", "ghost", function () { f.imagem = null; redesenhar(); }) : null);
    }
    return { ta: ta, linha: linha, audio: comAudio ? blocoAudio(conceito) : null };
  }

  function vistaFeySessao(box, it, s) {
    var f = S.fey;
    var fases = [["explicar", "Explicar"], ["analogia", "Analogia"], ["transferir", "Aplicar"], ["fim", "Comparar"]];
    var idx = fases.map(function (x) { return x[0]; }).indexOf(s.fase);
    ap(box, h("div", { class: "row" }, P.chip(it.cadeira), h("b", null, s.conceito), h("span", { class: "spacer" }),
      h("ol", { class: "fey-fases" }, fases.map(function (x, i) { return h("li", { class: i < idx ? "feito" : i === idx ? "agora" : "" }, x[1]); }))));

    // versões e falhas
    s.rondas.forEach(function (r, i) {
      var a = r.r || {};
      var c = h("div", { class: "card fey-ronda" + (a.veredito === "pronto" ? " pronto" : "") },
        h("div", { class: "row" }, h("span", { class: "label" }, "Versão " + (i + 1)), h("span", { class: "spacer" }), h("span", { class: "mono small" }, mediaNotas(a) + "/5")),
        h("p", { class: "fey-texto" }, r.texto || "(esquema em foto)"));
      if (a.veredito === "falha") ap(c, h("div", { class: "fey-falha" },
        h("div", { class: "small" }, h("b", null, FALHAS[a.tipo] || "Falha"), a.citacao ? " — disseste: «" + a.citacao + "»" : ""),
        h("p", { class: "t" }, a.pergunta),
        a.fonte ? h("div", { class: "hint small" }, "Onde ver: " + a.fonte) : null,
        r.pista ? h("div", { class: "fey-pista" }, h("b", null, "Pista: "), r.pista) : null));
      else if (a.veredito === "pronto") ap(c, h("div", { class: "fey-ok" }, h("b", null, "Clara. "), a.pergunta));
      if (a.forte) ap(c, h("div", { class: "hint small" }, "Bem: " + a.forte));
      ap(c, barraNotas(a));
      ap(box, c);
    });

    if (s.fase === "explicar") {
      var n = s.rondas.length, inp = entradaTexto("fey-txt", n ? 5 : 8,
        n ? "Volta a explicar — tudo, ou só a parte da falha apontada" : "Explica «" + s.conceito + "» a um colega que faltou à aula. Sem jargão: se usares um termo técnico, diz o que ele faz.", true, true, s.conceito);
      var card = h("div", { class: "card" }, h("h2", null, n ? "Versão " + (n + 1) : "A tua explicação"),
        n ? null : h("p", { class: "hint" }, "Não abras os apontamentos. Explica como funciona e porquê — não só o nome das coisas. Podes juntar um esquema desenhado."),
        inp.audio, inp.ta, inp.linha,
        h("div", { class: "row" }, btn(f.aEsperar ? "A ler…" : "Enviar explicação", "primary", function () { enviarExplicacao(false); }, { disabled: f.aEsperar || f.gravar || null }),
          n && !s.rondas[n - 1].pista && s.rondas[n - 1].r && s.rondas[n - 1].r.veredito === "falha" ? btn("Encalhei: pista maior", "", function () { enviarExplicacao(true); }, { disabled: f.aEsperar || null }) : null,
          h("span", { class: "spacer" }),
          n >= MAX_RONDAS ? btn("Seguir em frente", "ghost", function () { guardarSessao(it, Object.assign({}, s, { fase: "analogia" })); }) : null,
          btn("Terminar", "ghost", terminarFeynman, { disabled: f.aEsperar || null, title: "Acaba já e mostra a explicação-modelo" })),
        erroBox(f.erro));
      ap(box, card);
    } else if (s.fase === "analogia") {
      if (s.analogia && s.analogia.r) {
        var ar = s.analogia.r;
        ap(box, h("div", { class: "card" }, h("h2", null, "Analogia"), h("p", { class: "fey-texto" }, s.analogia.texto),
          h("p", null, h("b", null, "Funciona: "), ar.funciona || ""), h("p", null, h("b", null, "Quebra: "), ar.quebra || ""),
          h("p", { class: "hint small" }, ar.acertou_onde_quebra ? "Acertaste onde ela quebra." : "Não viste onde ela quebra — é aí que a analogia te levaria a errar num exercício."),
          ar.melhor ? h("p", { class: "hint small" }, "Para melhorar: " + ar.melhor) : null,
          h("div", { class: "row" }, btn(f.aEsperar ? "…" : "Seguir para o mini-exercício", "primary", gerarTransfer, { disabled: f.aEsperar || null }))));
      } else {
        var inpA = entradaTexto("fey-ana", 4, "Ex.: «O shunt é como um desvio largo ao lado de uma rua estreita: quase todo o trânsito vai pelo desvio…». E onde é que esta comparação deixa de ser verdade?", false, true, s.conceito);
        ap(box, h("div", { class: "card" }, h("h2", null, "Uma analogia (e onde ela quebra)"),
          h("p", { class: "hint" }, "Compara com algo do dia a dia. Depois diz onde a comparação deixa de funcionar — toda a analogia quebra algures, e saber onde evita erros nos exercícios."),
          inpA.audio, inpA.ta,
          h("div", { class: "row" }, btn(f.aEsperar ? "A ler…" : "Enviar analogia", "primary", function () { enviarAnalogia(false); }, { disabled: f.aEsperar || null }),
            h("span", { class: "spacer" }), btn("Saltar", "ghost", function () { enviarAnalogia(true); }, { disabled: f.aEsperar || null })),
          erroBox(f.erro)));
      }
    } else if (s.fase === "transferir") {
      if (!s.transfer || !s.transfer.pergunta) {
        ap(box, h("div", { class: "card" }, h("p", null, f.aEsperar ? "A preparar o mini-exercício…" : "Falta o mini-exercício."),
          f.aEsperar ? null : btn("Gerar mini-exercício", "primary", gerarTransfer), erroBox(f.erro)));
      } else {
        var tcard = h("div", { class: "card material" }, h("h2", null, "Aplicar: mini-exercício"), md(s.transfer.pergunta));
        if (s.transfer.r) {
          var tr = s.transfer.r;
          ap(tcard, h("p", { class: "fey-texto" }, s.transfer.resposta || "(foto)"),
            h("div", { class: tr.resultado === "certo" ? "fey-ok" : "fey-falha" }, h("b", null, tr.resultado === "certo" ? "Certo. " : tr.resultado === "parcial" ? "Em parte. " : "Não. "), tr.comentario),
            h("details", null, h("summary", null, "Ver a resolução"), md(tr.solucao)),
            h("div", { class: "row" }, btn(f.aEsperar ? "…" : "Terminar e comparar", "primary", terminarFeynman, { disabled: f.aEsperar || null })));
        } else {
          var inpT = entradaTexto("fey-tr", 4, "A tua resolução (ou anexa a foto do papel)", true);
          ap(tcard, inpT.ta, inpT.linha, h("div", { class: "row" }, btn(f.aEsperar ? "A corrigir…" : "Enviar resolução", "primary", enviarTransfer, { disabled: f.aEsperar || null }),
            h("span", { class: "spacer" }), btn("Terminar sem exercício", "ghost", terminarFeynman, { disabled: f.aEsperar || null })));
        }
        ap(tcard, erroBox(f.erro));
        ap(box, tcard);
        setTimeout(function () { IA.matematica(tcard); }, 0);
      }
    }
    if (s.fase !== "explicar") ap(box, h("div", { class: "row" }, h("span", { class: "spacer" }), btn("Abandonar esta explicação", "ghost", function () {
      P.acao("Explicação abandonada.", function () { P.Store.alterar("tutor", it.id, { feyAtual: null }); });
    })));
    else if (!s.rondas.length) ap(box, h("div", { class: "row" }, h("span", { class: "spacer" }), btn("Cancelar", "ghost", function () { P.Store.alterar("tutor", it.id, { feyAtual: null }); })));
  }

  function vistaFeyResultado(box) {
    var f = S.fey, res = f.resultado, r = res.reg, it = P.Store.item("tutor", res.itId);
    var dif = Math.round((r.auto - r.nota) * 10) / 10;
    var calib = dif >= 1.5 ? "Antes deste-te " + r.auto + "/5 e a explicação valeu " + r.nota + "/5. É a ilusão de compreensão: achavas que percebias mais do que conseguias explicar. É exatamente o que este método serve para apanhar."
      : dif <= -1.5 ? "Deste-te " + r.auto + "/5 e explicaste a " + r.nota + "/5: percebes mais do que pensavas."
      : "Antes deste-te " + r.auto + "/5 e explicaste a " + r.nota + "/5: boa noção do que sabes.";
    var card = h("div", { class: "card" }, h("h2", null, "«" + r.conceito + "»"),
      h("div", { class: "row" }, h("span", { class: "label" }, "Antes"), h("span", { class: "mono" }, r.auto + "/5"), h("span", { class: "label" }, "Explicação final"), h("span", { class: "mono" }, r.nota + "/5"),
        h("span", { class: "label" }, "Versões"), h("span", { class: "mono" }, r.notasVersoes.join(" → ")), r.transfer ? h("span", { class: "label" }, "Exercício: " + r.transfer) : null),
      h("p", null, calib));
    if (r.versoes.length > 1) ap(card, h("div", { class: "fey-comp" },
      h("div", null, h("div", { class: "label" }, "Versão 1"), h("p", { class: "fey-texto" }, r.versoes[0])),
      h("div", null, h("div", { class: "label" }, "Versão final"), h("p", { class: "fey-texto" }, r.versoes[1]))));
    if (r.modelo) ap(card, h("div", { class: "label" }, "Como eu explicaria (compara com a tua)"), md(r.modelo));
    if (res.lacunas && res.lacunas.length) ap(card, h("div", { class: "label" }, "Foi para o caderno de erros do tema"),
      h("ul", null, res.lacunas.map(function (l) { return h("li", null, l.pergunta, l.certa ? h("span", { class: "hint small" }, " → " + l.certa) : null); })));
    ap(card, h("p", { class: "hint small" }, res.conceitoPlano ? "O conceito está no plano do tema: a próxima revisão foi agendada conforme o resultado." : "Este conceito não está no plano do tema, por isso não foi agendada revisão. Em Aprender um tema podes criar o plano."));
    ap(card, h("div", { class: "row" }, btn("Explicar outro conceito", "primary", function () { f.resultado = null; f.conceito = ""; f.auto = null; redesenhar(); }),
      it ? btn("Abrir o tema", "", function () { f.resultado = null; abrirTutor(it.cadeira, it.tema); }) : null), erroBox(f.erro));
    ap(box, card);
    setTimeout(function () { IA.matematica(card); }, 0);
  }

  /* =====================================================================
   * Separador
   * ===================================================================== */
  var desenhando = false;
  function desenhar() {
    var box = document.getElementById("v-ia"); if (!box || desenhando) return; // o seletor de cadeira pode pedir redesenho a meio
    desenhando = true;
    try { desenharJa(box); } finally { desenhando = false; }
  }
  function desenharJa(box) {
    box.replaceChildren();
    if (S.sub !== "programa" && !IA.pronto()) box.append(semIA());
    var corpo = h("div", { class: "stack" });
    if (S.sub === "programa") vistaPrograma(corpo);
    if (S.sub === "conversa") vistaConversa(corpo);
    if (S.sub === "material") vistaMaterial(corpo);
    if (S.sub === "tutor") vistaTutor(corpo);
    if (S.sub === "feynman") vistaFeynman(corpo);
    box.append(corpo);
  }

  window.Assistente = {
    render: function (api, sub) { P = api; if (sub) S.sub = sub; sincronizarFoco(); desenhar(); },
    abrirTutor: function (cid, tema, api) { if (!P) P = api; abrirTutor(cid, tema); },
    abrirFeynman: function (cid, tema, conceito, api) { if (!P) P = api; abrirFeynman(cid, tema, conceito); }
  };
})();
