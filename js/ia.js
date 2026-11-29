/* IA: um só sítio para falar com o Claude, o Gemini ou o ChatGPT.
 * Partilhado entre o Painel de Estudo e o site de Matemática (o mesmo ficheiro nos dois repositórios).
 * As chaves ficam só neste browser (localStorage). Os pedidos vão diretamente do browser para o fornecedor.
 *
 *   IA.pedir({ sistema, mensagens: [{ role: "user"|"assistant", conteudo }], json, maxTokens }) → Promise<string>
 *   conteudo = "texto" ou [{ tipo: "texto", texto }, { tipo: "imagem", mime, base64 }, { tipo: "pdf", base64, nome }]
 */
(function (global) {
  "use strict";
  var KEY = "ia-config:v1";

  var FORNECEDORES = {
    gemini: {
      nome: "Gemini (Google)", modelo: "gemini-3.8-flash", gratis: true, api: "gemini",
      modelos: ["gemini-3.8-flash", "gemini-3.5-flash-lite"],
      chaveUrl: "https://aistudio.google.com/apikey", chavePh: "AIza…",
      nota: "Gratuito, sem cartão, com limites diários. No plano gratuito a Google pode usar o que envias para melhorar os produtos dela."
    },
    geminipago: {
      nome: "Gemini (Google)", modelo: "gemini-4-argon", gratis: false, api: "gemini",
      modelos: ["gemini-4-argon", "gemini-3.8-flash"],
      chaveUrl: "https://aistudio.google.com/apikey", chavePh: "AIza…",
      nota: "Chave de um projeto do Google AI Studio com faturação ativa (Configurar faturação no AI Studio). Pagas por utilização, tens limites maiores e acesso aos modelos mais fortes. Podes usar a mesma chave do gratuito depois de ativares a faturação."
    },
    claude: {
      nome: "Claude (Anthropic)", modelo: "claude-sonnet-5-5", gratis: false, api: "claude",
      modelos: ["claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5"],
      chaveUrl: "https://console.anthropic.com/settings/keys", chavePh: "sk-ant-…",
      nota: "Pago por utilização na consola da Anthropic (é preciso carregar crédito). A subscrição do Claude.ai não inclui a API."
    },
    openai: {
      nome: "ChatGPT (OpenAI)", modelo: "gpt-5-mini", gratis: false, api: "openai",
      modelos: [],
      chaveUrl: "https://platform.openai.com/api-keys", chavePh: "sk-…",
      nota: "Pago por utilização na plataforma da OpenAI (é preciso carregar crédito). A subscrição do ChatGPT não inclui a API."
    }
  };

  function ler() {
    var c = {};
    try { c = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
    c.chaves = c.chaves || {}; c.modelos = c.modelos || {};
    // migração: chave Gemini antiga do site de Matemática
    try {
      if (!c.chaves.gemini && localStorage.getItem("geminiChave")) c.chaves.gemini = localStorage.getItem("geminiChave");
      var mAntigo = localStorage.getItem("geminiModelo");
      if (!c.modelos.gemini && mAntigo && !/^gemini-2\./.test(mAntigo)) c.modelos.gemini = mAntigo;
    } catch (e) {}
    if (!FORNECEDORES[c.fornecedor]) c.fornecedor = c.chaves.gemini ? "gemini" : (c.chaves.geminipago ? "geminipago" : (c.chaves.claude ? "claude" : (c.chaves.openai ? "openai" : "gemini")));
    return c;
  }
  function gravar(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} }

  function cfg() { return ler(); }
  function fornecedor() { return cfg().fornecedor; }
  function chave(f) { return (cfg().chaves[f || fornecedor()] || "").trim(); }
  function modelo(f) { f = f || fornecedor(); return (cfg().modelos[f] || "").trim() || FORNECEDORES[f].modelo; }
  function pronto() { return !!chave(); }

  function partes(conteudo) {
    if (typeof conteudo === "string") return [{ tipo: "texto", texto: conteudo }];
    return conteudo || [];
  }

  function erroHttp(nome, r, d) {
    var m = (d && d.error && (d.error.message || d.error.type)) || (d && d.message) || ("HTTP " + r.status);
    if (r.status === 401 || r.status === 403) m = "A chave do " + nome + " não foi aceite (" + m + "). Confirma-a em Definições.";
    else if (r.status === 429) m = "O " + nome + " limitou os pedidos por agora (ou acabou o crédito). Espera um pouco. Detalhe: " + m;
    else if (r.status === 404) m = "O modelo \"" + modelo() + "\" não existe ou mudou de nome. Troca-o em Definições. Detalhe: " + m;
    var e = new Error(m); e.status = r.status; return e;
  }

  async function lerJson(r) { var t = await r.text(); try { return JSON.parse(t); } catch (e) { return { message: t.slice(0, 300) }; } }

  /* ---------- Gemini ---------- */
  async function gemini(o, f) {
    f = f || "gemini";
    var url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(modelo(f)) + ":generateContent";
    var corpo = {
      contents: o.mensagens.map(function (m) {
        return { role: m.role === "assistant" ? "model" : "user", parts: partes(m.conteudo).map(function (p) {
          if (p.tipo === "imagem") return { inline_data: { mime_type: p.mime || "image/jpeg", data: p.base64 } };
          if (p.tipo === "pdf") return { inline_data: { mime_type: "application/pdf", data: p.base64 } };
          if (p.tipo === "youtube") return { file_data: { file_uri: p.url } };
          return { text: p.texto };
        }) };
      }),
      generationConfig: { maxOutputTokens: o.maxTokens || 8192 }
    };
    if (o.sistema) corpo.systemInstruction = { parts: [{ text: o.sistema }] };
    if (o.json) corpo.generationConfig.responseMimeType = "application/json";
    var r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": chave(f) }, body: JSON.stringify(corpo) });
    var d = await lerJson(r);
    if (!r.ok) throw erroHttp("Gemini", r, d);
    var c = d.candidates && d.candidates[0];
    if (!c) throw new Error("O Gemini não devolveu resposta" + (d.promptFeedback && d.promptFeedback.blockReason ? " (bloqueado: " + d.promptFeedback.blockReason + ")" : "") + ".");
    return ((c.content && c.content.parts) || []).map(function (p) { return p.text || ""; }).join("");
  }

  /* ---------- Claude ---------- */
  async function claude(o) {
    var corpo = {
      model: modelo("claude"), max_tokens: o.maxTokens || 8192,
      messages: o.mensagens.map(function (m) {
        return { role: m.role === "assistant" ? "assistant" : "user", content: partes(m.conteudo).map(function (p) {
          if (p.tipo === "imagem") return { type: "image", source: { type: "base64", media_type: p.mime || "image/jpeg", data: p.base64 } };
          if (p.tipo === "pdf") return { type: "document", source: { type: "base64", media_type: "application/pdf", data: p.base64 } };
          if (p.tipo === "youtube") throw new Error(SO_GEMINI);
          return { type: "text", text: p.texto };
        }) };
      })
    };
    var sis = o.sistema || "";
    if (o.json) sis += (sis ? "\n\n" : "") + "Responde APENAS com JSON válido, sem texto antes nem depois e sem blocos de código.";
    if (sis) corpo.system = sis;
    var r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json", "x-api-key": chave("claude"), "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify(corpo)
    });
    var d = await lerJson(r);
    if (!r.ok) throw erroHttp("Claude", r, d);
    return (d.content || []).filter(function (b) { return b.type === "text"; }).map(function (b) { return b.text; }).join("");
  }

  /* ---------- ChatGPT ---------- */
  async function openai(o) {
    var msgs = [];
    var sis = o.sistema || "";
    if (o.json) sis += (sis ? "\n\n" : "") + "Responde APENAS com um objeto JSON válido.";
    if (sis) msgs.push({ role: "system", content: sis });
    o.mensagens.forEach(function (m) {
      msgs.push({ role: m.role === "assistant" ? "assistant" : "user", content: partes(m.conteudo).map(function (p) {
        if (p.tipo === "imagem") return { type: "image_url", image_url: { url: "data:" + (p.mime || "image/jpeg") + ";base64," + p.base64 } };
        if (p.tipo === "pdf") return { type: "file", file: { filename: p.nome || "documento.pdf", file_data: "data:application/pdf;base64," + p.base64 } };
        if (p.tipo === "youtube") throw new Error(SO_GEMINI);
        return { type: "text", text: p.texto };
      }) });
    });
    var corpo = { model: modelo("openai"), messages: msgs, max_completion_tokens: o.maxTokens || 8192 };
    if (o.json) corpo.response_format = { type: "json_object" };
    var r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + chave("openai") }, body: JSON.stringify(corpo)
    });
    var d = await lerJson(r);
    if (!r.ok) throw erroHttp("ChatGPT", r, d);
    return (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || "";
  }

  var IMPL = { gemini: gemini, claude: claude, openai: openai };
  var SO_GEMINI = "Só o Gemini consegue ver vídeos do YouTube. Cola uma chave do Gemini (gratuito ou pago) em Definições.";

  /* Para vídeos: usa o Gemini mesmo que a IA escolhida seja outra (o pago, se tiver chave). */
  function fornecedorVideo() {
    var f = fornecedor();
    if (FORNECEDORES[f].api === "gemini" && chave(f)) return f;
    if (chave("geminipago")) return "geminipago";
    if (chave("gemini")) return "gemini";
    return null;
  }

  async function pedir(o) {
    var f = (o && o.fornecedor) || fornecedor();
    if (!f || !chave(f)) { var e = new Error(f ? "Falta a chave do " + FORNECEDORES[f].nome + ". Cola-a em Definições." : SO_GEMINI); e.semChave = true; throw e; }
    o = Object.assign({ mensagens: [] }, o);
    if (!o.mensagens.length && o.prompt) o.mensagens = [{ role: "user", conteudo: o.prompt }];
    try { return await IMPL[FORNECEDORES[f].api](o, f); }
    catch (err) {
      if (err instanceof TypeError) throw new Error("Não foi possível contactar o " + FORNECEDORES[f].nome + ". Confirma a ligação à internet.");
      throw err;
    }
  }

  /* Extrai o primeiro objeto/lista JSON de uma resposta (mesmo com ```json … ``` à volta). */
  function json(texto) {
    var t = String(texto || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    try { return JSON.parse(t); } catch (e) {}
    var i = t.search(/[\[{]/);
    if (i < 0) throw new Error("A resposta não trouxe dados no formato esperado.");
    var abre = t[i], fecha = abre === "{" ? "}" : "]", j = t.lastIndexOf(fecha);
    return JSON.parse(t.slice(i, j + 1));
  }

  async function pedirJson(o) { return json(await pedir(Object.assign({}, o, { json: true }))); }

  /* Lê um ficheiro como parte de uma mensagem (PDF, imagem ou texto). */
  function lerFicheiro(f) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      var tipo = f.type === "application/pdf" || /\.pdf$/i.test(f.name) ? "pdf" : /^image\//.test(f.type) ? "imagem" : "texto";
      r.onerror = function () { rej(new Error("Não consegui ler o ficheiro.")); };
      r.onload = function () {
        if (tipo === "texto") res({ tipo: "texto", texto: "[Ficheiro " + f.name + "]\n" + r.result, nome: f.name });
        else res({ tipo: tipo, mime: f.type || (tipo === "pdf" ? "application/pdf" : "image/jpeg"), base64: String(r.result).split(",")[1], nome: f.name });
      };
      if (tipo === "texto") r.readAsText(f); else r.readAsDataURL(f);
    });
  }

  /* ---------- Markdown simples → HTML seguro (mantém $…$ para o KaTeX) ---------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function inline(s) {
    // protege a matemática
    var mats = [];
    s = s.replace(/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]/g, function (m) { mats.push(m); return "\u0000" + (mats.length - 1) + "\u0000"; });
    s = esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<i>$2</i>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return esc(mats[+i]); });
  }
  function markdown(md) {
    var linhas = String(md || "").replace(/\r/g, "").split("\n"), out = [], i = 0;
    function lista(ordenada) {
      var tag = ordenada ? "ol" : "ul", itens = [];
      var re = ordenada ? /^\s*\d+[.)]\s+(.*)$/ : /^\s*[-*•]\s+(.*)$/;
      while (i < linhas.length && re.test(linhas[i])) {
        var t = linhas[i].replace(re, "$1"), chk = t.match(/^\[( |x)\]\s+(.*)$/i);
        itens.push("<li>" + (chk ? (chk[1] === " " ? "☐ " : "☑ ") + inline(chk[2]) : inline(t)) + "</li>"); i++;
      }
      out.push("<" + tag + ">" + itens.join("") + "</" + tag + ">");
    }
    while (i < linhas.length) {
      var l = linhas[i];
      if (!l.trim()) { i++; continue; }
      if (/^```/.test(l)) {
        var bloco = []; i++;
        while (i < linhas.length && !/^```/.test(linhas[i])) { bloco.push(linhas[i]); i++; }
        i++; out.push("<pre><code>" + esc(bloco.join("\n")) + "</code></pre>"); continue;
      }
      if (/^\$\$/.test(l.trim())) {
        var m = [l]; if (!/\$\$.*\$\$/.test(l.trim()) || l.trim() === "$$") { i++; while (i < linhas.length && !/\$\$/.test(linhas[i])) { m.push(linhas[i]); i++; } if (i < linhas.length) m.push(linhas[i]); }
        i++; out.push('<div class="md-math">' + esc(m.join("\n")) + "</div>"); continue;
      }
      var hd = l.match(/^(#{1,4})\s+(.*)$/);
      if (hd) { var n = Math.min(hd[1].length + 1, 5); out.push("<h" + n + ">" + inline(hd[2]) + "</h" + n + ">"); i++; continue; }
      if (/^\s*[-*•]\s+/.test(l)) { lista(false); continue; }
      if (/^\s*\d+[.)]\s+/.test(l)) { lista(true); continue; }
      if (/^>\s?/.test(l)) {
        var q = []; while (i < linhas.length && /^>\s?/.test(linhas[i])) { q.push(linhas[i].replace(/^>\s?/, "")); i++; }
        out.push("<blockquote>" + inline(q.join(" ")) + "</blockquote>"); continue;
      }
      if (/^\|.*\|\s*$/.test(l) && i + 1 < linhas.length && /^\|[\s:|-]+\|\s*$/.test(linhas[i + 1])) {
        var cab = l.split("|").slice(1, -1); i += 2; var rows = [];
        while (i < linhas.length && /^\|.*\|\s*$/.test(linhas[i])) { rows.push(linhas[i].split("|").slice(1, -1)); i++; }
        out.push("<table><thead><tr>" + cab.map(function (c) { return "<th>" + inline(c.trim()) + "</th>"; }).join("") + "</tr></thead><tbody>" +
          rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + inline(c.trim()) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>");
        continue;
      }
      var p = [];
      while (i < linhas.length && linhas[i].trim() && !/^(#{1,4}\s|```|\s*[-*•]\s|\s*\d+[.)]\s|>|\$\$|\|)/.test(linhas[i])) { p.push(linhas[i]); i++; }
      if (!p.length) { p.push(l); i++; }
      out.push("<p>" + inline(p.join("\n")).replace(/\n/g, "<br>") + "</p>");
    }
    return out.join("");
  }
  /* Desenha as fórmulas $…$ com o KaTeX, se estiver carregado. */
  function matematica(el) {
    if (global.renderMathInElement && el) {
      try {
        global.renderMathInElement(el, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }, { left: "\\(", right: "\\)", display: false }, { left: "\\[", right: "\\]", display: true }], throwOnError: false });
      } catch (e) {}
    }
  }

  /* ---------- Formulário de Definições (igual nos dois sites) ---------- */
  function montarDefinicoes(el, aoGuardar) {
    var c = ler();
    function opc(f) { return '<option value="' + f + '"' + (c.fornecedor === f ? " selected" : "") + ">" + FORNECEDORES[f].nome + (FORNECEDORES[f].gratis ? " — gratuito" : " — pago") + "</option>"; }
    el.innerHTML =
      '<div class="ia-def">' +
      '<label class="ia-def-l" for="ia-forn">Usar</label><select id="ia-forn">' + opc("gemini") + opc("geminipago") + opc("claude") + opc("openai") + "</select>" +
      '<p class="ia-def-nota" id="ia-nota"></p>' +
      '<label class="ia-def-l" for="ia-chave">Chave da API</label>' +
      '<input id="ia-chave" type="password" autocomplete="off" spellcheck="false">' +
      '<p class="ia-def-nota"><a id="ia-link" target="_blank" rel="noopener">Criar uma chave ↗</a> · Fica guardada só neste aparelho. Cada fornecedor guarda a sua chave: podes trocar quando quiseres.</p>' +
      '<label class="ia-def-l" for="ia-modelo">Modelo</label><input id="ia-modelo" list="ia-modelos" autocomplete="off" spellcheck="false"><datalist id="ia-modelos"></datalist>' +
      '<p class="ia-def-nota">Se o fornecedor mudar o nome dos modelos, troca aqui. Vazio = o modelo indicado.</p>' +
      '<div class="ia-def-botoes"><button type="button" id="ia-guardar">Guardar</button><button type="button" id="ia-testar">Testar ligação</button></div>' +
      '<p class="ia-def-msg" id="ia-msg" role="status"></p></div>';
    var $ = function (s) { return el.querySelector(s); };
    function mostrar() {
      var f = $("#ia-forn").value, F = FORNECEDORES[f], cc = ler();
      $("#ia-nota").textContent = F.nota;
      $("#ia-chave").placeholder = F.chavePh;
      $("#ia-chave").value = cc.chaves[f] || "";
      $("#ia-modelo").placeholder = F.modelo;
      $("#ia-modelo").value = cc.modelos[f] || "";
      $("#ia-link").href = F.chaveUrl;
      $("#ia-modelos").innerHTML = (F.modelos || []).map(function (m) { return '<option value="' + m + '">'; }).join("");
    }
    function guardar() {
      var cc = ler(), f = $("#ia-forn").value;
      cc.fornecedor = f; cc.chaves[f] = $("#ia-chave").value.trim(); cc.modelos[f] = $("#ia-modelo").value.trim();
      gravar(cc);
      if (aoGuardar) aoGuardar();
    }
    $("#ia-forn").addEventListener("change", function () { var cc = ler(); cc.fornecedor = $("#ia-forn").value; gravar(cc); mostrar(); if (aoGuardar) aoGuardar(); });
    $("#ia-guardar").addEventListener("click", function () { guardar(); $("#ia-msg").textContent = "Guardado neste aparelho."; });
    $("#ia-testar").addEventListener("click", async function () {
      guardar(); $("#ia-msg").textContent = "A testar…";
      try { var t = await pedir({ prompt: "Responde só com a palavra OK.", maxTokens: 50 }); $("#ia-msg").textContent = "A funcionar com " + FORNECEDORES[fornecedor()].nome + " (" + modelo() + "): " + t.trim().slice(0, 30); }
      catch (e) { $("#ia-msg").textContent = e.message; }
    });
    mostrar();
  }

  global.IA = {
    FORNECEDORES: FORNECEDORES, pedir: pedir, fornecedorVideo: fornecedorVideo, pedirJson: pedirJson, json: json, pronto: pronto,
    fornecedor: fornecedor, nome: function () { return FORNECEDORES[fornecedor()].nome; }, modelo: modelo,
    lerFicheiro: lerFicheiro, markdown: markdown, matematica: matematica, esc: esc, montarDefinicoes: montarDefinicoes
  };
})(typeof window !== "undefined" ? window : globalThis);
