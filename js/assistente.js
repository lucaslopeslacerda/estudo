/* Painel de Estudo: separador "Assistente" (IA).
 *  - Programa: temas de cada cadeira, estado e ritmo até ao teste (ideia do learn-faster-kit)
 *  - Conversa: assistente do semestre que conhece o plano, a fila e as revisões (ideia do OpenStudy)
 *  - Material: guia de estudo, cartões + quiz + metas, mini-curso (lecture-to-study-guide, study-skills, lesson-generator)
 *  - Tutor: professor em várias sessões, com resumo e cheat sheet (teach)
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
    tut: { id: null, cad: "", tema: "", texto: "", imagem: null, aEsperar: false, erro: "", verCheat: false }
  };

  function lerConversa() { try { return JSON.parse(localStorage.getItem(CONV_KEY) || "[]") || []; } catch (e) { return []; } }
  function gravarConversa() { try { localStorage.setItem(CONV_KEY, JSON.stringify(S.conversa.slice(-40))); } catch (e) {} }

  /* ---------- utilitários ---------- */
  function h() { return P.h.apply(null, arguments); }
  function btn(txt, cls, fn, extra) { return P.botao(txt, cls, fn, extra); }
  function cads() { return P.ativas(); }
  function temasDe(cid) {
    return P.Store.lista("temas").filter(function (t) { return t.cadeira === cid; })
      .sort(function (a, b) { return (a.ordem || 0) - (b.ordem || 0); });
  }
  function md(texto) { var d = h("div", { class: "md" }); d.innerHTML = IA.markdown(texto); return d; }
  function semIA() {
    return h("div", { class: "notice" }, "Para usar o Assistente, escolhe a IA (Gemini, ChatGPT, Claude, Qwen ou DeepSeek) e cola a chave em ",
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
  function datalistTemas(id, cid) {
    return h("datalist", { id: id }, temasDe(cid).map(function (t) { return h("option", { value: t.nome }); }));
  }

  /* Redesenha só este separador, mantendo o foco e o cursor (as respostas da IA chegam enquanto se escreve). */
  function redesenhar() {
    if (!P || location.hash.slice(1) !== "ia") return;
    var a = document.activeElement, id = a && a.id, s0 = null, s1 = null;
    try { s0 = a.selectionStart; s1 = a.selectionEnd; } catch (e) {}
    desenhar();
    if (id) { var n = document.getElementById(id); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) {} } }
  }

  /* ---------- contexto do semestre (para a Conversa e o Tutor) ---------- */
  function contexto() {
    var St = P.Store, hoje = P.hoje(), d = P.diaSemana(), L = [];
    var plano = St.plano();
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
            btn("Tutor", "ghost", function () { abrirTutor(c.id, t.nome); }),
            btn("Material", "ghost", function () { S.sub = "material"; S.mat.cad = c.id; S.mat.tema = t.nome; S.mat.resultado = null; redesenhar(); }),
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
   * TUTOR (várias sessões, com resumo e cheat sheet)
   * ===================================================================== */
  function abrirTutor(cid, tema) {
    var ex = P.Store.lista("tutor").filter(function (t) { return t.cadeira === cid && t.tema.toLowerCase() === tema.toLowerCase(); })[0];
    if (!ex) { ex = { id: P.uid(), cadeira: cid, tema: tema, mensagens: [], sessoes: [], cheatsheet: "", nivel: 0, criado: P.hoje() }; P.Store.por("tutor", ex); }
    S.sub = "tutor"; S.tut.id = ex.id; S.tut.erro = ""; S.tut.verCheat = false;
    location.hash = "#ia"; redesenhar(); window.scrollTo(0, 0);
    if (!ex.mensagens.length) enviarTutor("Olá! Quero aprender este tema. Começa.", true);
  }
  function vistaTutor(box) {
    var t = S.tut, it = t.id ? P.Store.item("tutor", t.id) : null;
    if (!it) {
      box.append(h("p", { class: "hint lead" }, "Um professor particular por tema, em várias sessões. Não te dá as respostas: faz-te perguntas, dá-te um exercício de cada vez e pistas quando encalhas. No fim de cada sessão guarda um resumo e uma cheat sheet."));
      var tema = h("input", { type: "text", id: "tut-tema", list: "tut-temas", value: t.tema, placeholder: "Ex.: Método das tensões nos nós", autocomplete: "off", on: { input: function (e) { t.tema = e.target.value; } } });
      box.append(h("div", { class: "card" }, h("div", { class: "fields" },
        h("div", { class: "field narrow-2" }, h("label", { class: "label", for: "tut-cad" }, "Cadeira"), selCadeira("tut-cad", t.cad, function (v) { t.cad = v; })),
        campo("tut-tema", "Tema", tema), datalistTemas("tut-temas", t.cad)),
        h("div", { class: "row" }, btn("Começar", "primary", function () { if (t.cad && t.tema.trim()) { if (!IA.pronto()) { t.erro = "Falta escolher a IA e colar a chave em Definições."; redesenhar(); return; } abrirTutor(t.cad, t.tema.trim()); } })),
        erroBox(t.erro)));
      var todos = P.Store.lista("tutor").sort(function (a, b) { return b.u - a.u; });
      if (todos.length) {
        var l = h("div", { class: "list" });
        todos.forEach(function (x) {
          l.append(h("div", { class: "item" }, P.chip(x.cadeira),
            h("div", { class: "body" }, h("div", { class: "t" }, x.tema), h("div", { class: "hint small" }, P.plural((x.sessoes || []).length, "sessão", "sessões") + " · nível " + (x.nivel || 0) + "/5")),
            h("div", { class: "acts" }, btn("Continuar", "", function () { S.tut.id = x.id; S.tut.erro = ""; redesenhar(); if (!x.mensagens.length) enviarTutor("Vamos continuar de onde ficámos.", true); }),
              P.botaoApagar("tut" + x.id, function () { P.acao("Tutor apagado.", function () { P.Store.apagar("tutor", x.id); }); }))));
        });
        box.append(h("section", null, h("h2", null, "Os teus temas"), l));
      }
      return;
    }
    var c = P.cad(it.cadeira) || P.Store.get().cadeiras[it.cadeira];
    box.append(h("div", { class: "row" }, btn("← Temas", "ghost", function () { S.tut.id = null; redesenhar(); }), h("span", { class: "spacer" }),
      P.chip(it.cadeira), h("b", null, it.tema)));
    box.append(h("div", { class: "row" }, h("span", { class: "label" }, "Nível " + (it.nivel || 0) + "/5"),
      h("div", { class: "progress grow" }, h("div", { style: "width:" + ((it.nivel || 0) / 5 * 100) + "%" })),
      h("span", { class: "hint" }, P.plural((it.sessoes || []).length, "sessão", "sessões"))));
    if (it.cheatsheet) box.append(h("details", { class: "feitos", open: t.verCheat || null, on: { toggle: function (e) { t.verCheat = e.target.open; } } },
      h("summary", null, "Cheat sheet deste tema"), h("div", { class: "card material" }, md(it.cheatsheet))));
    var chat = h("div", { class: "chat", id: "chat-tut" });
    it.mensagens.forEach(function (m, i) { if (!(i === 0 && m.oculta)) chat.append(bolha(m)); });
    if (t.aEsperar) chat.append(h("div", { class: "msg assistant a-pensar" }, "A pensar…"));
    box.append(chat);
    if (t.erro) box.append(erroBox(t.erro));
    var ta = h("textarea", { id: "tut-in", rows: "2", placeholder: "A tua resposta ou dúvida… (podes anexar uma foto da tua resolução)", on: {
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
      btn(t.aEsperar ? "…" : "Terminar sessão", "", terminarSessao, { disabled: t.aEsperar || it.mensagens.length < 3 || null, title: "Guarda um resumo, atualiza a cheat sheet e o nível" })));
    setTimeout(function () { var el = document.getElementById("chat-tut"); if (el) { el.scrollTop = el.scrollHeight; IA.matematica(el); } }, 0);
  }
  function sistemaTutor(it) {
    var c = P.cad(it.cadeira) || P.Store.get().cadeiras[it.cadeira] || { sigla: "", nome: "" };
    var ant = (it.sessoes || []).slice(-4).map(function (s, i) { return "- " + s.d + ": " + s.resumo; }).join("\n");
    return "És um professor particular de " + c.nome + " (" + c.sigla + ", ISEP) para um estudante do 1.º ano de engenharia. Tema: «" + it.tema + "». Português de Portugal.\n" +
      "MÉTODO (cumpre sempre, mesmo que o aluno peça o contrário):\n" +
      "1. Na primeira mensagem de uma sessão, faz um diagnóstico rápido: uma pergunta ou mini-exercício para ver o que ele já sabe.\n" +
      "2. Explica só o mínimo necessário, com uma imagem mental, esquema ou analogia visual. Nunca blocos longos de teoria.\n" +
      "3. Depois dá UM exercício do tipo dos testes e espera pela tentativa dele.\n" +
      "4. Nunca dês a resolução completa antes de ele tentar. Se errar, aponta onde está o erro e dá uma pista; se encalhar duas vezes, mostra só o passo seguinte.\n" +
      "5. Mensagens curtas (máx. ~120 palavras), um passo de cada vez, e termina com uma pergunta ou tarefa concreta.\n" +
      "6. Matemática em LaTeX entre $…$. Se ele enviar uma foto da resolução, corrige-a linha a linha.\n" +
      "7. Ele usa formulário nos testes: o objetivo é saber aplicar e resolver, não decorar.\n\n" +
      "SOBRE O ALUNO:\n" + perfil() + "\n" +
      (ant ? "\nSESSÕES ANTERIORES (resumos):\n" + ant + "\n" : "") +
      (it.cheatsheet ? "\nCHEAT SHEET ATUAL:\n" + it.cheatsheet + "\n" : "") +
      "\nNível atual do aluno neste tema: " + (it.nivel || 0) + "/5.";
  }
  async function enviarTutor(texto, oculta) {
    var t = S.tut, it = P.Store.item("tutor", t.id);
    if (!it || t.aEsperar) return;
    texto = (texto || t.texto || "").trim();
    if (!texto && !t.imagem) return;
    if (!IA.pronto()) { t.erro = "Falta escolher a IA e colar a chave em Definições."; redesenhar(); return; }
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
      var r = await IA.pedir({ sistema: sistemaTutor(it), mensagens: hist, maxTokens: 1500 });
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
      var r = await IA.pedirJson({
        sistema: sistemaTutor(it),
        prompt: "A sessão terminou. Conversa da sessão:\n\n" + conversa + "\n\nResponde só com JSON: {\"resumo\": \"2-3 frases: o que se trabalhou, o que ele já faz bem e o que falhou\", " +
          "\"cheatsheet\": \"cheat sheet COMPLETA e atualizada do tema em Markdown (fórmulas, método em passos, erros a evitar), máx. 250 palavras, juntando a anterior\", " +
          "\"nivel\": 0-5 (0 = nada, 3 = faz exercícios típicos com pistas, 5 = faz sozinho exercícios de teste), \"proximo\": \"o que fazer na próxima sessão, numa frase\"}",
        maxTokens: 3000
      });
      var nivel = Math.max(0, Math.min(5, parseInt(r.nivel, 10) || it.nivel || 0));
      P.Store.alterar("tutor", it.id, {
        sessoes: (it.sessoes || []).concat([{ d: P.hoje(), resumo: (r.resumo || "") + (r.proximo ? " Próxima: " + r.proximo : "") }]).slice(-20),
        cheatsheet: r.cheatsheet || it.cheatsheet || "", nivel: nivel, mensagens: []
      });
      // nível 4+ → tema dominado no Programa
      var tm = temasDe(it.cadeira).filter(function (x) { return x.nome.toLowerCase() === it.tema.toLowerCase(); })[0];
      if (tm && nivel >= 4 && tm.estado !== "dominado") P.Store.alterar("temas", tm.id, { estado: "dominado", desde: P.hoje() });
      else if (tm && tm.estado === "por-comecar") P.Store.alterar("temas", tm.id, { estado: "a-estudar", desde: P.hoje() });
      P.toast("Sessão guardada. Nível " + nivel + "/5." + (r.proximo ? " Próxima: " + r.proximo : ""));
      t.verCheat = true;
    } catch (e) { t.erro = e.message; }
    t.aEsperar = false; redesenhar();
  }

  /* =====================================================================
   * Separador
   * ===================================================================== */
  var SUBS = [["programa", "Programa"], ["conversa", "Conversa"], ["material", "Material"], ["tutor", "Tutor"]];
  function desenhar() {
    var box = document.getElementById("v-ia"); if (!box) return;
    box.replaceChildren();
    box.append(h("div", { class: "subtabs", role: "tablist" }, SUBS.map(function (s) {
      return h("button", { type: "button", role: "tab", "aria-selected": S.sub === s[0] ? "true" : "false", class: "subtab", on: { click: function () { S.sub = s[0]; redesenhar(); } } }, s[1]);
    })));
    if (S.sub !== "programa" && !IA.pronto()) box.append(semIA());
    var corpo = h("div", { class: "stack" });
    if (S.sub === "programa") vistaPrograma(corpo);
    if (S.sub === "conversa") vistaConversa(corpo);
    if (S.sub === "material") vistaMaterial(corpo);
    if (S.sub === "tutor") vistaTutor(corpo);
    box.append(corpo);
  }

  window.Assistente = {
    render: function (api) { P = api; desenhar(); },
    abrirTutor: function (cid, tema) { abrirTutor(cid, tema); }
  };
})();
