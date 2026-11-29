/* Painel de Estudo: método FASTER (ideia principal do learn-faster-kit), sem interface.
 *  F Forget  → diagnóstico inicial: ver de onde partes (bases incluídas) antes de estudar
 *  A Act     → exercícios do tipo do teste, um de cada vez
 *  S State   → sessões curtas e com estrutura fixa
 *  T Teach   → explicar o conceito por palavras tuas, como se ensinasses um colega
 *  E Enter   → as revisões de conceitos aparecem no ecrã Hoje
 *  R Review  → revisão espaçada por conceito: 1, 3, 7, 14, 30, 60, 90 dias
 * Os dados ficam no item do tutor de cada tema (coleção "tutor"), por isso sincronizam como o resto.
 */
(function (g) {
  "use strict";
  var INTERVALOS = [1, 3, 7, 14, 30, 60, 90];
  var MAX_ERROS = 40;

  var MODOS = {
    exame: { nome: "Teste", desc: "Para passar no teste: exercícios do tipo do teste, mini-testes e caderno de erros.",
      prompt: "Modo TESTE: o objetivo é passar no teste. Pouca teoria, muitos exercícios do tipo dos testes do ISEP, a subir de dificuldade; mostra o que costuma sair e os erros que tiram pontos." },
    equilibrado: { nome: "Equilibrado", desc: "Perceber o porquê e praticar em partes iguais.",
      prompt: "Modo EQUILIBRADO: metade perceber (porquê, imagem mental), metade praticar com exercícios." },
    pratico: { nome: "Prático", desc: "Quase só exercícios; a teoria só quando encalhas.",
      prompt: "Modo PRÁTICO: quase só exercícios; explica teoria apenas quando ele encalhar, e o mínimo." },
    teoria: { nome: "Teoria", desc: "Perceber bem os conceitos (bom para perguntas teóricas).",
      prompt: "Modo TEORIA: foco em perceber o conceito e saber explicá-lo, com exercícios curtos para confirmar." }
  };

  function pad(n) { return String(n).padStart(2, "0"); }
  function somar(data, n) {
    var d = new Date(data + "T12:00:00"); d.setDate(d.getDate() + n);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function conceitos(it) { return (it && it.conceitos) || []; }
  function achar(lista, nome) {
    var n = norm(nome); if (!n) return -1;
    for (var i = 0; i < lista.length; i++) if (norm(lista[i].nome) === n) return i;
    for (i = 0; i < lista.length; i++) { var m = norm(lista[i].nome); if (m.indexOf(n) >= 0 || n.indexOf(m) >= 0) return i; }
    return -1;
  }

  /* Cria a lista de conceitos a partir dos nomes que a IA devolveu. */
  function novosConceitos(nomes) {
    return (nomes || []).filter(function (x) { return typeof x === "string" && x.trim(); }).slice(0, 10)
      .map(function (x, i) { return { id: uid() + i, nome: x.trim(), feito: false, aprendido: null, nrev: 0, proxima: null, ultima: null, falhas: 0 }; });
  }

  function devidos(it, hoje) { return conceitos(it).filter(function (c) { return c.feito && c.proxima && c.proxima <= hoje; }); }
  function proximoNovo(it) { return conceitos(it).filter(function (c) { return !c.feito; })[0] || null; }
  function aprendidos(it) { return conceitos(it).filter(function (c) { return c.feito; }); }

  function aprender(c, hoje) {
    if (c.feito) return c;
    return Object.assign({}, c, { feito: true, aprendido: hoje, nrev: 0, proxima: somar(hoje, INTERVALOS[0]), ultima: hoje });
  }
  /* Revisão de um conceito: correu bem → intervalo seguinte; correu mal → volta amanhã e recomeça a escada. */
  function rever(c, bem, hoje) {
    if (!c.feito) c = aprender(c, hoje);
    if (bem) {
      var n = (c.nrev || 0) + 1;
      return Object.assign({}, c, { nrev: n, proxima: somar(hoje, INTERVALOS[Math.min(n, INTERVALOS.length - 1)]), ultima: hoje });
    }
    return Object.assign({}, c, { nrev: 0, falhas: (c.falhas || 0) + 1, proxima: somar(hoje, 1), ultima: hoje });
  }

  function limparErro(e, hoje) {
    if (!e || typeof e !== "object") return null;
    var o = { d: hoje, conceito: String(e.conceito || "").trim(), pergunta: String(e.pergunta || "").trim(), tua: String(e.tua || "").trim(), certa: String(e.certa || "").trim(), porque: String(e.porque || "").trim() };
    return o.pergunta || o.porque ? o : null;
  }
  function juntarErros(antigos, novos, hoje) {
    var lim = (novos || []).map(function (e) { return limparErro(e, hoje); }).filter(Boolean);
    return lim.concat(antigos || []).slice(0, MAX_ERROS); // mais recentes primeiro
  }

  /* Resultado de "Terminar sessão" (JSON da IA) → alterações ao item. */
  function aplicarSessao(it, r, hoje) {
    var lista = conceitos(it).map(function (c) { return Object.assign({}, c); });
    var revistos = {};
    (r && r.revistos || []).forEach(function (x) {
      var i = achar(lista, x && x.conceito); if (i < 0 || revistos[i]) return;
      revistos[i] = true; lista[i] = rever(lista[i], x.bem === true || x.bem === "true", hoje);
    });
    (r && r.aprendidos || []).forEach(function (nome) {
      var i = achar(lista, nome); if (i >= 0 && !lista[i].feito) lista[i] = aprender(lista[i], hoje);
    });
    return { conceitos: lista, erros: juntarErros(it.erros, r && r.erros, hoje) };
  }

  function pct(perguntas, respostas) {
    var n = (perguntas || []).length; if (!n) return 0;
    var certas = perguntas.filter(function (q, i) { return respostas[i] === q.certa; }).length;
    return Math.round(certas / n * 100);
  }
  function erradas(perguntas, respostas) {
    return (perguntas || []).map(function (q, i) { return { q: q, r: respostas[i] }; }).filter(function (x) { return x.r !== x.q.certa; });
  }
  function opcao(q, j) { return j == null || j < 0 ? "Não sei" : (q.opcoes || [])[j] || ""; }

  /* Diagnóstico: guarda a percentagem de partida e as lacunas (conceitos/bases que falhaste). */
  function aplicarDiagnostico(it, perguntas, respostas, hoje) {
    var falhas = erradas(perguntas, respostas).map(function (x) { return String(x.q.conceito || "").trim(); }).filter(Boolean);
    var lac = falhas.filter(function (x, i) { return falhas.indexOf(x) === i; });
    return { diag: { pct: pct(perguntas, respostas), d: hoje, n: perguntas.length }, lacunas: lac, diagPendente: null };
  }

  /* Mini-teste: guarda a nota; cada pergunta errada vai para o caderno de erros e o conceito volta amanhã. */
  function aplicarTeste(it, perguntas, respostas, hoje) {
    var lista = conceitos(it).map(function (c) { return Object.assign({}, c); });
    var ers = erradas(perguntas, respostas);
    var marcados = {};
    ers.forEach(function (x) {
      var i = achar(lista, x.q.conceito);
      if (i >= 0 && lista[i].feito && !marcados[i]) { marcados[i] = true; lista[i] = rever(lista[i], false, hoje); }
    });
    var novosErros = ers.map(function (x) {
      return { conceito: x.q.conceito, pergunta: x.q.pergunta, tua: opcao(x.q, x.r), certa: opcao(x.q, x.q.certa), porque: x.q.explicacao || "" };
    });
    var p = pct(perguntas, respostas);
    return { conceitos: lista, erros: juntarErros(it.erros, novosErros, hoje), testes: (it.testes || []).concat([{ d: hoje, pct: p, n: perguntas.length }]).slice(-20) };
  }

  function ultimoTeste(it) { var t = it.testes || []; return t.length ? t[t.length - 1] : null; }
  function meta(it) { var m = parseInt(it.meta, 10); return m > 0 && m <= 100 ? m : 75; }
  /* Tema dominado: nível 4+ no tutor, ou todos os conceitos aprendidos e o último mini-teste na meta. */
  function dominado(it) {
    var cs = conceitos(it), t = ultimoTeste(it);
    if ((it.nivel || 0) >= 4) return true;
    return cs.length > 0 && cs.every(function (c) { return c.feito; }) && !!t && t.pct >= meta(it);
  }

  /* Perguntas de escolha múltipla devolvidas pela IA → só as válidas. */
  function perguntasValidas(lista) {
    return (lista || []).filter(function (q) {
      return q && typeof q.pergunta === "string" && Array.isArray(q.opcoes) && q.opcoes.length >= 2 &&
        typeof q.certa === "number" && q.certa >= 0 && q.certa < q.opcoes.length;
    }).slice(0, 10);
  }

  g.FASTER = {
    INTERVALOS: INTERVALOS, MODOS: MODOS, somar: somar, achar: achar, novosConceitos: novosConceitos,
    devidos: devidos, proximoNovo: proximoNovo, aprendidos: aprendidos, aprender: aprender, rever: rever,
    aplicarSessao: aplicarSessao, aplicarDiagnostico: aplicarDiagnostico, aplicarTeste: aplicarTeste,
    pct: pct, erradas: erradas, opcao: opcao, ultimoTeste: ultimoTeste, meta: meta, dominado: dominado, perguntasValidas: perguntasValidas
  };
})(typeof window !== "undefined" ? window : globalThis);
