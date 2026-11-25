const API_BASE = "http://localhost:8000";

const examples = {
  ex1: `// Precedência e associatividade aritmética\nint resultado = 10 + 5 * 2;\nint assoc = 20 - 5 - 3;\nint paren = (10 + 5) * 2;`,
  ex2: `// Estruturas de controle: while + if/else + return\nint i = 0;\nwhile (i < 10) {\n  if (i == 5) {\n    return i;\n  } else {\n    i = i + 1;\n  }\n}`,
  ex3: `// Declarações e tipos ETAC\nint base = 10;\nfloat altura = 5.5;\ni32 contador = 0;\nf64 taxa = 2.75;`,
  ex4: `// Erro léxico imposto (@ e # não pertencem ao alfabeto)\nint @taxa = 10;\nfloat valor# = 3.5;`,
  ex5: `// Erro sintático imposto (falta ';' na primeira linha)\nint numero = 10\nint dobro = numero * 2;`,
  ex6: `// Erro sintático imposto ('else' sem 'if')\nelse {\n  int x = 1;\n}`
};

// Estado global da aplicação
let isWorkspaceExpanded = false;
let lastAnalysisData = null;
let lastAnalyzedCode = "";
let activeTokenStep = -1; // -1 = exibir todos os tokens
let astTextMode = false;
let astNodeRegistry = new Map();
let astNodeCounter = 0;

// --- UTILITÁRIOS ---
function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function pulseButton(el) {
  if (!el) return;
  el.classList.remove("btn-pulse");
  void el.offsetWidth;
  el.classList.add("btn-pulse");
}

function buildLineOffsets(code) {
  const offsets = [0];
  for (let i = 0; i < code.length; i++) {
    if (code[i] === "\n") offsets.push(i + 1);
  }
  return offsets;
}

function lineColToOffset(offsets, codeLen, linha, coluna) {
  const lineIdx = Math.max(0, Math.min((linha || 1) - 1, offsets.length - 1));
  const raw = offsets[lineIdx] + Math.max(0, (coluna || 1) - 1);
  return Math.max(0, Math.min(codeLen, raw));
}

// --- TEMA CLARO / ESCURO ---
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("playground-theme", theme);
  const icon = document.getElementById("themeIcon");
  const label = document.getElementById("themeLabel");
  if (theme === "light") {
    icon.textContent = "🌙";
    label.textContent = "Tema Escuro";
  } else {
    icon.textContent = "☀️";
    label.textContent = "Tema Claro";
  }
}

function toggleTheme() {
  pulseButton(document.getElementById("btnTheme"));
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(current === "dark" ? "light" : "dark");
}

// --- PAINEL "SOBRE COMPILADORES" ---
function toggleAboutPanel(event) {
  if (event) event.stopPropagation();
  const panel = document.getElementById("aboutPanel");
  const btn = document.getElementById("btnAboutCompilers");
  pulseButton(btn);
  const willOpen = !panel.classList.contains("open");
  panel.classList.toggle("open", willOpen);
  panel.setAttribute("aria-hidden", String(!willOpen));
  btn.setAttribute("aria-expanded", String(willOpen));
}

function closeAboutPanel() {
  const panel = document.getElementById("aboutPanel");
  const btn = document.getElementById("btnAboutCompilers");
  panel.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");
  btn.setAttribute("aria-expanded", "false");
}

// --- DROPDOWN ANIMADO DE EXEMPLOS ---
function toggleExamplesDropdown(event) {
  if (event) event.stopPropagation();
  const wrapper = document.getElementById("examplesWrapper");
  const btn = document.getElementById("btnExamples");
  pulseButton(btn);
  const willOpen = !wrapper.classList.contains("open");
  wrapper.classList.toggle("open", willOpen);
  btn.setAttribute("aria-expanded", String(willOpen));
}

function closeExamplesDropdown() {
  const wrapper = document.getElementById("examplesWrapper");
  const btn = document.getElementById("btnExamples");
  wrapper.classList.remove("open");
  btn.setAttribute("aria-expanded", "false");
}

function selectExample(key) {
  const textarea = document.getElementById("codeInput");
  textarea.value = examples[key] || "";
  updateCharCounter();
  clearEditorHighlightBadge();
  closeExamplesDropdown();
  textarea.focus();
}

// --- EXPANSÃO DO WORKSPACE (EDITOR DESLIZA PARA A ESQUERDA E PERMANECE LÁ) ---
function expandWorkspace() {
  if (isWorkspaceExpanded) return;
  isWorkspaceExpanded = true;
  document.getElementById("workspace").classList.add("expanded");
  document.getElementById("heroHeader").classList.add("compact");
}

// --- ABAS DE FUNÇÕES ---
function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const isActive = btn.dataset.tab === tabName;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });

  document.querySelectorAll(".tab-pane").forEach((pane) => {
    pane.classList.toggle("active", pane.id === `pane-${tabName}`);
  });
}

function showEmptyTabsState() {
  document.getElementById("resultStatusBanner").classList.add("hidden");
  document.getElementById("tokensEmptyState").classList.remove("hidden");
  document.getElementById("tokensContent").classList.add("hidden");

  document.getElementById("astEmptyTitle").textContent = "Digite o seu código antes";
  document.getElementById("astEmptyDesc").textContent =
    "A Árvore Sintática Abstrata será exibida aqui quando o código não possuir erros léxicos nem sintáticos.";
  document.getElementById("astEmptyState").classList.remove("hidden");
  document.getElementById("astContent").classList.add("hidden");

  document.getElementById("tabTokensBadge").textContent = "0";
  document.getElementById("tabAstBadge").textContent = "—";
  switchTab("tokens");
}

// --- CONEXÃO COM O BACKEND ---
async function checkStatus() {
  const indicator = document.getElementById("statusIndicator");
  const text = document.getElementById("statusText");
  try {
    const res = await fetch(`${API_BASE}/api/hello`);
    if (res.ok) {
      indicator.className = "status-indicator connected";
      text.textContent = "Compilador Online";
    } else {
      throw new Error("Status inválido");
    }
  } catch {
    indicator.className = "status-indicator error";
    text.textContent = "Backend Offline";
  }
}

function updateCharCounter() {
  const len = document.getElementById("codeInput").value.length;
  document.getElementById("charCounter").textContent = `${len} / 20000 caracteres`;
}

function clearEditorHighlightBadge() {
  const badge = document.getElementById("editorHighlightBadge");
  if (badge) {
    badge.classList.add("hidden");
    badge.textContent = "";
  }
}

function highlightRangeInEditor(startOffset, endOffset, labelText) {
  const textarea = document.getElementById("codeInput");
  const card = document.getElementById("editorCard");
  const badge = document.getElementById("editorHighlightBadge");

  if (!textarea) return;
  const maxLen = textarea.value.length;
  const safeStart = Math.max(0, Math.min(startOffset, maxLen));
  const safeEnd = Math.max(safeStart, Math.min(endOffset, maxLen));

  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(safeStart, safeEnd);

  // Rola o editor até a linha aproximada do trecho
  const linesBefore = textarea.value.slice(0, safeStart).split("\n").length - 1;
  const lineHeight = 24;
  textarea.scrollTop = Math.max(0, linesBefore * lineHeight - textarea.clientHeight / 3);

  if (badge && labelText) {
    badge.textContent = labelText;
    badge.classList.remove("hidden");
  }

  if (card) {
    card.classList.add("code-flash");
    setTimeout(() => card.classList.remove("code-flash"), 500);
  }
}

// --- ERROS ABAIXO DO EDITOR ---
function clearErrors() {
  const panel = document.getElementById("errorPanel");
  panel.classList.remove("visible");
  document.getElementById("errorList").innerHTML = "";
  document.getElementById("errorCountBadge").textContent = "0";
}

function renderErrors(errosLexicos, errosSintaticos) {
  const todos = [
    ...(errosLexicos || []).map((e) => ({ ...e, origem: "Erro Léxico" })),
    ...(errosSintaticos || []).map((e) => ({ ...e, origem: "Erro Sintático" }))
  ];

  if (todos.length === 0) {
    clearErrors();
    return;
  }

  const list = document.getElementById("errorList");
  list.innerHTML = "";

  todos.forEach((err) => {
    const card = document.createElement("article");
    card.className = "error-card";
    card.innerHTML = `
      <div class="error-card-top">
        <span class="error-kind">${escapeHtml(err.origem)}</span>
        <span class="error-loc">Linha ${escapeHtml(err.linha)}, Coluna ${escapeHtml(err.coluna)}</span>
      </div>
      <div class="error-msg">${escapeHtml(err.mensagem)}</div>
      ${err.explicacao ? `<div class="error-detail"><strong>Explicação:</strong> ${escapeHtml(err.explicacao)}</div>` : ""}
      ${err.regra_ebnf ? `<div class="error-rule"><strong>Regra:</strong> ${escapeHtml(err.regra_ebnf)}</div>` : ""}
      ${err.solucao ? `<div class="error-solution"><strong>Possível solução:</strong> ${escapeHtml(err.solucao)}</div>` : ""}
    `;
    list.appendChild(card);
  });

  document.getElementById("errorCountBadge").textContent = String(todos.length);
  document.getElementById("errorPanel").classList.add("visible");
}

function setStatusBanner(type, message) {
  const banner = document.getElementById("resultStatusBanner");
  banner.className = `status-banner ${type}`;
  banner.textContent = message;
}

// ===================================================================
// ABA 1: TOKENS (LEXEMAS COLORIDOS + PASSO A PASSO ANTERIOR / PRÓXIMO)
// ===================================================================

function renderColoredCode(code, tokens) {
  const container = document.getElementById("coloredCodeView");
  const offsets = buildLineOffsets(code);
  let html = "";
  let cursor = 0;

  tokens.forEach((tok, idx) => {
    const start = lineColToOffset(offsets, code.length, tok.linha, tok.coluna);
    const lexemaStr = String(tok.lexema);
    const end = Math.min(code.length, start + lexemaStr.length);

    if (start > cursor) {
      html += escapeHtml(code.slice(cursor, start));
    }

    if (start >= cursor) {
      const slice = code.slice(start, end) || lexemaStr;
      html += `<span class="code-tok type-${escapeHtml(tok.tipo)}" data-token-index="${idx}" title="${escapeHtml(tok.tipo)} (L${tok.linha}:C${tok.coluna})" onclick="selectTokenStep(${idx})">${escapeHtml(slice)}</span>`;
      cursor = end;
    }
  });

  if (cursor < code.length) {
    html += escapeHtml(code.slice(cursor));
  }

  container.innerHTML = html || escapeHtml(code);
}

function renderTokensPanel(lexico, code) {
  const tokens = lexico.tokens || [];
  const contagem = lexico.contagem || {};
  activeTokenStep = -1;

  document.getElementById("tabTokensBadge").textContent = String(tokens.length);

  if (tokens.length === 0) {
    document.getElementById("tokensEmptyState").classList.remove("hidden");
    document.getElementById("tokensContent").classList.add("hidden");
    return;
  }

  document.getElementById("tokensEmptyState").classList.add("hidden");
  document.getElementById("tokensContent").classList.remove("hidden");

  // Badges de contagem por categoria
  const summary = document.getElementById("categorySummary");
  summary.innerHTML = Object.entries(contagem)
    .map(
      ([cat, qtd]) =>
        `<span class="cat-chip"><span class="type-${escapeHtml(cat)}">${escapeHtml(cat)}</span>: ${qtd}</span>`
    )
    .join("");

  // Código com lexemas coloridos
  renderColoredCode(code, tokens);

  // Tabela de tokens clicável
  const tbody = document.getElementById("tokenTableBody");
  tbody.innerHTML = tokens
    .map(
      (t, idx) => `
      <tr data-token-index="${idx}" onclick="selectTokenStep(${idx})">
        <td>${idx + 1}</td>
        <td>${t.linha}</td>
        <td>${t.coluna}</td>
        <td><span class="type-${escapeHtml(t.tipo)}">${escapeHtml(t.tipo)}</span></td>
        <td>${escapeHtml(t.lexema)}</td>
      </tr>
    `
    )
    .join("");

  syncTokenStepUI();
}

function stepToken(delta) {
  if (!lastAnalysisData || !lastAnalysisData.lexico) return;
  const tokens = lastAnalysisData.lexico.tokens || [];
  if (tokens.length === 0) return;

  if (activeTokenStep === -1) {
    activeTokenStep = delta > 0 ? 0 : tokens.length - 1;
  } else {
    activeTokenStep = Math.max(0, Math.min(tokens.length - 1, activeTokenStep + delta));
  }
  syncTokenStepUI(true);
}

function selectTokenStep(index) {
  activeTokenStep = index;
  syncTokenStepUI(true);
}

function resetTokenStep() {
  activeTokenStep = -1;
  syncTokenStepUI(false);
}

function syncTokenStepUI(shouldScroll = false) {
  const tokens = lastAnalysisData?.lexico?.tokens || [];
  const btnPrev = document.getElementById("btnStepPrev");
  const btnNext = document.getElementById("btnStepNext");
  const indicator = document.getElementById("stepIndicator");
  const infoBar = document.getElementById("activeTokenInfo");

  const total = tokens.length;

  if (activeTokenStep === -1) {
    indicator.textContent = `Todos (${total} tokens)`;
    btnPrev.disabled = true;
    btnNext.disabled = total === 0;
    infoBar.classList.add("hidden");
  } else {
    const tok = tokens[activeTokenStep];
    indicator.textContent = `Passo ${activeTokenStep + 1} / ${total}`;
    btnPrev.disabled = activeTokenStep <= 0;
    btnNext.disabled = activeTokenStep >= total - 1;
    infoBar.classList.remove("hidden");
    infoBar.innerHTML = `Token #${activeTokenStep + 1}: <strong>${escapeHtml(tok.tipo)}</strong> &rarr; <code>${escapeHtml(tok.lexema)}</code> (Linha ${tok.linha}, Coluna ${tok.coluna})`;
  }

  // Sincroniza lexemas no código colorido
  document.querySelectorAll("#coloredCodeView .code-tok").forEach((el) => {
    const idx = Number(el.dataset.tokenIndex);
    el.classList.toggle("tok-active", activeTokenStep !== -1 && idx === activeTokenStep);
    el.classList.toggle("tok-future", activeTokenStep !== -1 && idx > activeTokenStep);
    if (shouldScroll && idx === activeTokenStep) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    }
  });

  // Sincroniza linhas da tabela
  document.querySelectorAll("#tokenTableBody tr").forEach((tr) => {
    const idx = Number(tr.dataset.tokenIndex);
    tr.classList.toggle("row-active", activeTokenStep !== -1 && idx === activeTokenStep);
    tr.classList.toggle("row-future", activeTokenStep !== -1 && idx > activeTokenStep);
    if (shouldScroll && idx === activeTokenStep) {
      tr.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  });
}

// ===================================================================
// ABA 2: ÁRVORE AST INTERATIVA, VISÃO TEXTUAL E EXPORTAÇÃO JSON
// ===================================================================

function buildAstDom(node) {
  const li = document.createElement("li");
  const nodeId = `ast-node-${++astNodeCounter}`;
  astNodeRegistry.set(nodeId, node);

  const hasChildren = Array.isArray(node.filhos) && node.filhos.length > 0;
  const attrs = node.atributos
    ? Object.entries(node.atributos)
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ")
    : "";

  const posText = node.linha ? `L${node.linha}:C${node.coluna}` : "";

  const row = document.createElement("div");
  row.className = "ast-row";

  if (hasChildren) {
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "ast-toggle";
    toggleBtn.textContent = "▾";
    toggleBtn.setAttribute("aria-label", "Expandir ou recolher nó");
    toggleBtn.onclick = (e) => {
      e.stopPropagation();
      li.classList.toggle("collapsed");
    };
    row.appendChild(toggleBtn);
  } else {
    const spacer = document.createElement("span");
    spacer.className = "ast-toggle-spacer";
    row.appendChild(spacer);
  }

  const label = document.createElement("span");
  label.className = "ast-node-label";
  label.dataset.nodeId = nodeId;
  label.innerHTML = `
    <span class="ast-type">${escapeHtml(node.tipo)}</span>
    ${attrs ? `<span class="ast-attr">(${escapeHtml(attrs)})</span>` : ""}
    ${posText ? `<span class="ast-pos">${escapeHtml(posText)}</span>` : ""}
  `;
  label.onclick = () => selectAstNode(nodeId, label);
  row.appendChild(label);
  li.appendChild(row);

  if (hasChildren) {
    const ul = document.createElement("ul");
    node.filhos.forEach((child) => ul.appendChild(buildAstDom(child)));
    li.appendChild(ul);
  }
  return li;
}

function buildAstAscii(node, prefix = "", isLast = true, isRoot = true) {
  const attrs = node.atributos && Object.keys(node.atributos).length > 0
    ? ` (${Object.entries(node.atributos).map(([k, v]) => `${k}: ${v}`).join(", ")})`
    : "";
  const pos = node.linha ? ` [L${node.linha}:C${node.coluna}-L${node.linhaFim || node.linha}:C${node.colunaFim || node.coluna}]` : "";
  const connector = isRoot ? "" : isLast ? "└── " : "├── ";
  let output = `${prefix}${connector}${node.tipo}${attrs}${pos}\n`;

  const filhos = node.filhos || [];
  const nextPrefix = isRoot ? "" : prefix + (isLast ? "    " : "│   ");
  filhos.forEach((child, index) => {
    output += buildAstAscii(child, nextPrefix, index === filhos.length - 1, false);
  });
  return output;
}

function renderAstPanel(lexico, sintatico) {
  const container = document.getElementById("astContainer");
  container.innerHTML = "";
  astNodeRegistry.clear();
  astNodeCounter = 0;
  astTextMode = false;

  document.getElementById("astTreeWrapper").classList.remove("hidden");
  document.getElementById("astTextWrapper").classList.add("hidden");
  document.getElementById("btnAstToggleView").textContent = "Visão textual";
  document.getElementById("inspectorPlaceholder").classList.remove("hidden");
  document.getElementById("inspectorDetails").classList.add("hidden");

  if (!lexico.sucesso) {
    document.getElementById("tabAstBadge").textContent = "Bloqueada";
    document.getElementById("astEmptyTitle").textContent = "Parser não executado devido a erro léxico";
    document.getElementById("astEmptyDesc").textContent =
      "Corrija os erros léxicos exibidos abaixo do editor para que o analisador sintático possa construir a AST.";
    document.getElementById("astEmptyState").classList.remove("hidden");
    document.getElementById("astContent").classList.add("hidden");
    return;
  }

  if (!sintatico.sucesso || !sintatico.ast) {
    document.getElementById("tabAstBadge").textContent = "Erro";
    document.getElementById("astEmptyTitle").textContent = "Não foi possível construir a AST";
    document.getElementById("astEmptyDesc").textContent =
      "Consulte o diagnóstico sintático abaixo do editor para corrigir a regra violada.";
    document.getElementById("astEmptyState").classList.remove("hidden");
    document.getElementById("astContent").classList.add("hidden");
    return;
  }

  document.getElementById("tabAstBadge").textContent = "OK";
  document.getElementById("astEmptyState").classList.add("hidden");
  document.getElementById("astContent").classList.remove("hidden");

  container.appendChild(buildAstDom(sintatico.ast));
  document.getElementById("astTextOutput").textContent = buildAstAscii(sintatico.ast).trimEnd();
}

function selectAstNode(nodeId, labelEl) {
  const node = astNodeRegistry.get(nodeId);
  if (!node) return;

  document.querySelectorAll(".ast-node-label.selected").forEach((el) => el.classList.remove("selected"));
  labelEl.classList.add("selected");

  const linhaIni = node.linha || 1;
  const colIni = node.coluna || 1;
  const linhaFim = node.linhaFim || linhaIni;
  const colFim = node.colunaFim || colIni;

  // Atualiza painel inspetor com regra EBNF e trecho destacado
  document.getElementById("inspectorPlaceholder").classList.add("hidden");
  document.getElementById("inspectorDetails").classList.remove("hidden");
  document.getElementById("inspectorNodeType").textContent = node.tipo;
  document.getElementById("inspectorNodePos").textContent = `L${linhaIni}:C${colIni} → L${linhaFim}:C${colFim}`;
  document.getElementById("inspectorNodeRule").textContent = node.regra_ebnf || "Regra não informada";

  const attrsEl = document.getElementById("inspectorNodeAttrs");
  const entries = node.atributos ? Object.entries(node.atributos) : [];
  if (entries.length > 0) {
    attrsEl.textContent = "Atributos: " + entries.map(([k, v]) => `${k} = ${v}`).join(" | ");
    attrsEl.classList.remove("hidden");
  } else {
    attrsEl.classList.add("hidden");
  }

  // Calcula offsets no código analisado para destaque duplo (no inspetor e no editor)
  const code = lastAnalyzedCode;
  const offsets = buildLineOffsets(code);
  const start = lineColToOffset(offsets, code.length, linhaIni, colIni);
  const end = Math.min(code.length, lineColToOffset(offsets, code.length, linhaFim, colFim) + 1);

  // Recorte contextual das linhas envolvidas no inspetor
  const snippetStart = offsets[Math.max(0, linhaIni - 1)] ?? 0;
  const nextLineIdx = linhaFim;
  const snippetEnd = nextLineIdx < offsets.length ? offsets[nextLineIdx] - 1 : code.length;

  const before = escapeHtml(code.slice(snippetStart, start));
  const highlighted = escapeHtml(code.slice(start, end));
  const after = escapeHtml(code.slice(end, Math.max(end, snippetEnd)));

  document.getElementById("inspectorCodeSnippet").innerHTML =
    `${before}<mark class="code-highlight-mark">${highlighted || " "}</mark>${after}`;

  // Destaca diretamente no editor à esquerda
  highlightRangeInEditor(start, end, `AST: ${node.tipo} (L${linhaIni}:C${colIni})`);
}

function expandAllAst() {
  pulseButton(document.getElementById("btnAstExpandAll"));
  document.querySelectorAll("#astContainer li.collapsed").forEach((li) => li.classList.remove("collapsed"));
}

function collapseAllAst() {
  pulseButton(document.getElementById("btnAstCollapseAll"));
  // Mantém a raiz PROGRAMA aberta e recolhe os filhos internos para boa leitura
  document.querySelectorAll("#astContainer > li ul li").forEach((li) => {
    if (li.querySelector("ul")) li.classList.add("collapsed");
  });
}

function toggleAstViewMode() {
  pulseButton(document.getElementById("btnAstToggleView"));
  astTextMode = !astTextMode;
  document.getElementById("astTreeWrapper").classList.toggle("hidden", astTextMode);
  document.getElementById("astTextWrapper").classList.toggle("hidden", !astTextMode);
  document.getElementById("btnAstToggleView").textContent = astTextMode ? "Visão árvore" : "Visão textual";
}

function exportAstJson() {
  pulseButton(document.getElementById("btnAstExportJson"));
  const ast = lastAnalysisData?.sintatico?.ast;
  if (!ast) return;

  const blob = new Blob([JSON.stringify(ast, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "ast-mini-c.json";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ===================================================================
// AÇÃO PRINCIPAL: EXECUTAR COMPILAÇÃO (SCANNER + PARSER)
// ===================================================================

async function analyzeCode() {
  pulseButton(document.getElementById("btnAnalyze"));
  closeExamplesDropdown();
  clearEditorHighlightBadge();
  expandWorkspace();

  const rawCode = document.getElementById("codeInput").value;
  if (!rawCode.trim()) {
    clearErrors();
    lastAnalysisData = null;
    lastAnalyzedCode = "";
    showEmptyTabsState();
    return;
  }

  const normalizedCode = rawCode.replace(/\r\n/g, "\n");

  try {
    const response = await fetch(`${API_BASE}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codigo: normalizedCode })
    });

    const data = await response.json();
    if (!response.ok) {
      setStatusBanner("error", data.detail || "Falha ao analisar o código informado.");
      return;
    }

    lastAnalysisData = data;
    lastAnalyzedCode = normalizedCode;

    // Primeira aba (Tokens) é executada e exibida automaticamente
    switchTab("tokens");

    renderTokensPanel(data.lexico, normalizedCode);
    renderAstPanel(data.lexico, data.sintatico);
    renderErrors(data.lexico.erros, data.sintatico.erros);

    if (data.lexico.sucesso && data.sintatico.sucesso) {
      setStatusBanner("success", "Análise léxica e sintática concluídas sem erros. AST gerada com sucesso.");
    } else if (!data.lexico.sucesso) {
      setStatusBanner("error", "Erros léxicos detectados. O analisador sintático não foi executado.");
    } else {
      setStatusBanner("error", "Análise léxica aprovada, mas foi encontrado um erro sintático.");
    }
  } catch (err) {
    console.error("Erro de comunicação:", err);
    setStatusBanner("error", "Não foi possível conectar ao backend (verifique se o Docker está ativo).");
  }
}

// ===================================================================
// TUTORIAL GUIADO ("COMO UTILIZAR") — HIGHLIGHT COM SETAS
// ===================================================================

const tourSteps = [
  {
    target: null,
    title: "Bem-vindo ao TAC to Stack Playground",
    text: "Este ambiente educacional demonstra na prática como um compilador analisa códigos em Mini-C. Você poderá inspecionar a Análise Léxica (tokens), navegar pela Árvore Sintática Abstrata (AST) e entender mensagens de erro baseadas na gramática EBNF."
  },
  {
    target: "#editorCard",
    placement: "right",
    title: "Editor de Código Mini-C",
    text: "Escreva aqui seu código-fonte usando declarações, expressões aritméticas, if/else, while e return. Caso o código possua erros léxicos ou sintáticos, um bloco de diagnóstico com explicação e solução aparecerá logo abaixo deste editor."
  },
  {
    target: "#btnExamples",
    placement: "top",
    title: "Menu de Exemplos",
    text: "Use este menu para carregar rapidamente códigos prontos — tanto programas válidos (com precedência e laços) quanto códigos com erros propositais para ver o diagnóstico do compilador."
  },
  {
    target: "#btnAnalyze",
    placement: "top",
    title: "Botão Executar",
    text: "Dispara o Scanner (análise léxica) e o Parser descendente recursivo (análise sintática). Quando houver erro léxico, o parser é pausado automaticamente para evitar erros em cascata."
  },
  {
    target: "#resultsPanel",
    placement: "left",
    title: "Painel de Abas (Tokens e AST)",
    text: "Sem código digitado, as abas exibem 'Digite o seu código antes'. Após executar, a aba Tokens abre automaticamente com lexemas coloridos e passo a passo (Anterior/Próximo), e a aba Árvore AST permite clicar nos nós para destacar o código, ver a regra EBNF e exportar em JSON."
  },
  {
    target: "#btnAboutCompilers",
    placement: "bottom",
    title: "Sobre Compiladores",
    text: "Precisa revisar a teoria? Clique aqui a qualquer momento para expandir um resumo flutuante com os conceitos e fases de um compilador."
  }
];

let tourIndex = -1;
let tourRafId = null;

function stopTourTracking() {
  if (tourRafId !== null) {
    cancelAnimationFrame(tourRafId);
    tourRafId = null;
  }
}

function startTourTracking() {
  stopTourTracking();
  const tick = () => {
    if (tourIndex <= 0) return;
    updateTourPosition();
    tourRafId = requestAnimationFrame(tick);
  };
  tourRafId = requestAnimationFrame(tick);
}

function handleHowToUse() {
  pulseButton(document.getElementById("btnHowToUse"));
  closeAboutPanel();
  closeExamplesDropdown();
  expandWorkspace();

  if (!document.getElementById("codeInput").value.trim()) {
    clearErrors();
    showEmptyTabsState();
  }

  setTimeout(() => {
    startTutorialTour();
  }, 320);
}

function startTutorialTour() {
  const layer = document.getElementById("tourLayer");
  // Garante que o overlay esteja direto no body (imune a containers com transform)
  if (layer && layer.parentElement !== document.body) {
    document.body.appendChild(layer);
  }
  tourIndex = 0;
  layer.classList.remove("hidden");
  renderTutorialStep();
}

function endTutorialTour() {
  stopTourTracking();
  tourIndex = -1;
  document.getElementById("tourLayer").classList.add("hidden");
  document.getElementById("tourSpotlight").classList.add("hidden");
}

function moveTutorialStep(delta) {
  if (tourIndex === -1) return;
  const next = tourIndex + delta;
  if (next >= tourSteps.length) {
    endTutorialTour();
    return;
  }
  if (next < 0) return;
  tourIndex = next;
  renderTutorialStep();
}

function renderTutorialStep() {
  if (tourIndex < 0 || tourIndex >= tourSteps.length) return;

  const step = tourSteps[tourIndex];
  const backdrop = document.getElementById("tourBackdrop");
  const spotlight = document.getElementById("tourSpotlight");
  const tooltip = document.getElementById("tourTooltip");
  const arrow = document.getElementById("tourArrow");

  document.getElementById("tourStepCounter").textContent = `${tourIndex + 1} / ${tourSteps.length}`;
  document.getElementById("tourTitle").textContent = step.title;
  document.getElementById("tourText").textContent = step.text;

  document.getElementById("btnTourPrev").disabled = tourIndex === 0;
  document.getElementById("btnTourNext").textContent =
    tourIndex === tourSteps.length - 1 ? "Concluir ✓" : "Avançar ▶";

  // Etapa 1: card centralizado
  if (!step.target) {
    stopTourTracking();
    backdrop.classList.remove("spotlight-mode");
    spotlight.classList.add("hidden");
    arrow.classList.add("hidden");
    tooltip.classList.add("centered");
    tooltip.style.top = "";
    tooltip.style.left = "";
    return;
  }

  const targetEl = document.querySelector(step.target);
  if (!targetEl) return;

  tooltip.classList.remove("centered");
  backdrop.classList.add("spotlight-mode");
  spotlight.classList.remove("hidden");
  arrow.classList.remove("hidden");

  // Traz o alvo para a área visível antes de travar o recorte
  if (step.target !== "#btnAboutCompilers") {
    targetEl.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
  }

  updateTourPosition();
  startTourTracking();
}

function updateTourPosition() {
  if (tourIndex <= 0 || tourIndex >= tourSteps.length) return;
  const step = tourSteps[tourIndex];
  const targetEl = step.target ? document.querySelector(step.target) : null;
  if (!targetEl) return;

  const spotlight = document.getElementById("tourSpotlight");
  const tooltip = document.getElementById("tourTooltip");
  const arrow = document.getElementById("tourArrow");

  const rect = targetEl.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 6;
  const gap = 16;

  // Limita o recorte iluminado às bordas visíveis da tela
  const spotLeft = Math.max(6, rect.left - pad);
  const spotTop = Math.max(6, rect.top - pad);
  const spotRight = Math.min(vw - 6, rect.right + pad);
  const spotBottom = Math.min(vh - 6, rect.bottom + pad);
  const spotWidth = Math.max(24, spotRight - spotLeft);
  const spotHeight = Math.max(24, spotBottom - spotTop);

  spotlight.style.top = `${spotTop}px`;
  spotlight.style.left = `${spotLeft}px`;
  spotlight.style.width = `${spotWidth}px`;
  spotlight.style.height = `${spotHeight}px`;

  // Escolhe automaticamente o lado com mais espaço disponível
  const tipRect = tooltip.getBoundingClientRect();
  const tipW = tipRect.width || 350;
  const tipH = tipRect.height || 180;

  const spaces = {
    right: vw - spotRight - gap,
    left: spotLeft - gap,
    bottom: vh - spotBottom - gap,
    top: spotTop - gap
  };

  let placement = step.placement || "bottom";
  const fits = {
    right: spaces.right >= tipW + 12,
    left: spaces.left >= tipW + 12,
    bottom: spaces.bottom >= tipH + 12,
    top: spaces.top >= tipH + 12
  };

  if (!fits[placement]) {
    const order = ["right", "left", "bottom", "top"];
    placement =
      order.find((p) => fits[p]) ||
      order.sort((a, b) => spaces[b] - spaces[a])[0];
  }

  let top = 12;
  let left = 12;
  const centerX = spotLeft + spotWidth / 2;
  const centerY = spotTop + spotHeight / 2;

  arrow.className = "tour-arrow";
  arrow.style.top = "";
  arrow.style.left = "";

  if (placement === "right") {
    left = Math.min(vw - tipW - 12, spotRight + gap);
    top = Math.max(12, Math.min(vh - tipH - 12, centerY - tipH / 2));
    arrow.classList.add("arrow-left");
    arrow.style.top = `${Math.max(20, Math.min(tipH - 36, centerY - top - 8))}px`;
  } else if (placement === "left") {
    left = Math.max(12, spotLeft - gap - tipW);
    top = Math.max(12, Math.min(vh - tipH - 12, centerY - tipH / 2));
    arrow.classList.add("arrow-right");
    arrow.style.top = `${Math.max(20, Math.min(tipH - 36, centerY - top - 8))}px`;
  } else if (placement === "top") {
    top = Math.max(12, spotTop - gap - tipH);
    left = Math.max(12, Math.min(vw - tipW - 12, centerX - tipW / 2));
    arrow.classList.add("arrow-bottom");
    arrow.style.left = `${Math.max(20, Math.min(tipW - 36, centerX - left - 8))}px`;
  } else {
    top = Math.min(vh - tipH - 12, spotBottom + gap);
    left = Math.max(12, Math.min(vw - tipW - 12, centerX - tipW / 2));
    arrow.classList.add("arrow-top");
    arrow.style.left = `${Math.max(20, Math.min(tipW - 36, centerX - left - 8))}px`;
  }

  tooltip.style.top = `${top}px`;
  tooltip.style.left = `${left}px`;
}

// ===================================================================
// INICIALIZAÇÃO E EVENTOS GLOBAIS
// ===================================================================

window.addEventListener("DOMContentLoaded", () => {
  const savedTheme = localStorage.getItem("playground-theme") || "dark";
  applyTheme(savedTheme);
  checkStatus();
  updateCharCounter();

  document.getElementById("codeInput").addEventListener("input", () => {
    updateCharCounter();
    clearEditorHighlightBadge();
  });
});

window.addEventListener("resize", () => {
  if (tourIndex > 0) renderTutorialStep();
});

document.addEventListener("click", (event) => {
  if (!event.target.closest("#examplesWrapper")) {
    closeExamplesDropdown();
  }
  if (!event.target.closest(".about-wrapper")) {
    closeAboutPanel();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeExamplesDropdown();
    closeAboutPanel();
    if (tourIndex !== -1) endTutorialTour();
  } else if (tourIndex !== -1 && event.key === "ArrowRight") {
    moveTutorialStep(1);
  } else if (tourIndex !== -1 && event.key === "ArrowLeft") {
    moveTutorialStep(-1);
  }
});