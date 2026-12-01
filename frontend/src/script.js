const API_BASE = "http://localhost:8000";

const examples = {
  ex1: `// Precedência e associatividade aritmética\nint resultado = 10 + 5 * 2;\nint assoc = 20 - 5 - 3;\nint paren = (10 + 5) * 2;`,
  ex2: `// Estruturas de controle: while + if/else + return\nint i = 0;\nwhile (i < 10) {\n  if (i == 5) {\n    return i;\n  } else {\n    i = i + 1;\n  }\n}`,
  ex3: `// Escopos, sombreamento e mapeamento Mini-C -> ETAC\nint x = 10;\nfloat media = x + 2.5;\nbool dentro = x < 20;\n{\n  float x = 3.5;\n  float dobro = x * 2;\n}`,
  ex4: `// Erro léxico imposto (@ e # não pertencem ao alfabeto)\nint @taxa = 10;\nfloat valor# = 3.5;`,
  ex5: `// Erro sintático imposto (falta ';' na primeira linha)\nint numero = 10\nint dobro = numero * 2;`,
  ex6: `// Erro semântico: variável não declarada e redeclaração\nint x = 10;\ntotal = x + 5;\nint x = 20;`,
  ex7: `// Erro semântico: float -> int e condição não booleana\nint inteiro = 3.14;\nint contador = 1;\nif (contador + 2) {\n  contador = 0;\n}`,
  ex8: `// Erro semântico: leitura antes de inicializar e variável fora de escopo\nint valor;\nint copia = valor + 1;\n{\n  int interno = 5;\n}\nint fora = interno;`
};

// Estado global da aplicação
let isWorkspaceExpanded = false;
let lastAnalysisData = null;
let lastAnalyzedCode = "";
let activeTokenStep = -1; // -1 = exibir todos os tokens
let astViewMode = "visual"; // "visual" | "list" | "text"
let astZoomLevel = 1;
let astShowAnnotations = true;
let astEvalTimers = [];
let astEvalRunning = false;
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

// --- PAINEL "SOBRE COMPILADORES" (OPÇÕES + MODO TEÓRICO) ---
function showAboutMenu() {
  const panel = document.getElementById("aboutPanel");
  const menuView = document.getElementById("aboutMenuView");
  const theoryView = document.getElementById("aboutTheoryView");
  if (!panel || !menuView || !theoryView) return;

  panel.classList.remove("theory-expanded");
  menuView.classList.remove("hidden");
  theoryView.classList.add("hidden");
}

function showAboutTheory() {
  const panel = document.getElementById("aboutPanel");
  const menuView = document.getElementById("aboutMenuView");
  const theoryView = document.getElementById("aboutTheoryView");
  if (!panel || !menuView || !theoryView) return;

  panel.classList.add("theory-expanded");
  menuView.classList.add("hidden");
  theoryView.classList.remove("hidden");
  panel.scrollTop = 0;
}

function toggleAboutPanel(event) {
  if (event) event.stopPropagation();
  const panel = document.getElementById("aboutPanel");
  const btn = document.getElementById("btnAboutCompilers");
  const topBar = document.querySelector(".top-bar");
  pulseButton(btn);
  const willOpen = !panel.classList.contains("open");
  // Sempre retorna às duas opções ao abrir ou fechar
  showAboutMenu();
  if (willOpen && topBar) {
    const barBottom = Math.ceil(topBar.getBoundingClientRect().bottom + 8);
    panel.style.top = `${barBottom}px`;
  }
  panel.classList.toggle("open", willOpen);
  panel.setAttribute("aria-hidden", String(!willOpen));
  btn.setAttribute("aria-expanded", String(willOpen));
}

function closeAboutPanel() {
  const panel = document.getElementById("aboutPanel");
  const btn = document.getElementById("btnAboutCompilers");
  if (!panel || !btn) return;
  panel.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");
  btn.setAttribute("aria-expanded", "false");
  showAboutMenu();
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
  dockHowToButton();
  textarea.focus();
}

// --- EXPANSÃO DO WORKSPACE (EDITOR DESLIZA PARA A ESQUERDA E PERMANECE LÁ) ---
function expandWorkspace() {
  if (isWorkspaceExpanded) return;
  isWorkspaceExpanded = true;
  document.getElementById("workspace").classList.add("expanded");
  document.getElementById("heroHeader").classList.add("compact");
}

let isHowToDocked = false;

function dockHowToButton() {
  if (isHowToDocked) return;
  const btn = document.getElementById("btnHowToUse");
  const topLeft = document.querySelector(".top-left");
  const heroActions = document.getElementById("heroActions");
  if (!btn || !topLeft) return;

  isHowToDocked = true;

  // FIRST: captura posição original no centro antes de mover no DOM
  const firstRect = btn.getBoundingClientRect();

  // Move para o topo esquerdo (à direita do status online)
  btn.classList.add("docked");
  topLeft.appendChild(btn);
  if (heroActions) {
    heroActions.classList.add("docked-out");
  }

  // Se o botão já não estava visível, acopla direto sem animação
  if (firstRect.width === 0 || firstRect.height === 0) return;

  // LAST: captura a nova posição dentro da barra superior
  const lastRect = btn.getBoundingClientRect();

  // INVERT: desloca visualmente de volta à posição inicial
  const deltaX = firstRect.left - lastRect.left;
  const deltaY = firstRect.top - lastRect.top;
  const scaleX = lastRect.width > 0 ? firstRect.width / lastRect.width : 1;
  const scaleY = lastRect.height > 0 ? firstRect.height / lastRect.height : 1;

  btn.style.transition = "none";
  btn.style.transformOrigin = "top left";
  btn.style.zIndex = "1500";
  btn.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(${scaleX}, ${scaleY})`;

  void btn.offsetWidth;

  // PLAY: sobe suavemente até o topo esquerdo
  requestAnimationFrame(() => {
    btn.style.transition = "transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)";
    btn.style.transform = "translate(0, 0) scale(1, 1)";

    const cleanup = () => {
      btn.style.transition = "";
      btn.style.transform = "";
      btn.style.transformOrigin = "";
      btn.style.zIndex = "";
      btn.removeEventListener("transitionend", cleanup);
    };
    btn.addEventListener("transitionend", cleanup);
  });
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

// --- SEMÁFORO VISUAL DO PIPELINE (ETAPA B) ---
function setPipeStageState(stageId, statusId, stateClass, text) {
  const stage = document.getElementById(stageId);
  const status = document.getElementById(statusId);
  if (stage) stage.className = `pipe-stage ${stateClass}`;
  if (status) status.textContent = text;
}

function resetPipelineSemaphore() {
  setPipeStageState("pipeStageLex", "pipeStatusLex", "state-idle", "Aguardando");
  setPipeStageState("pipeStageSyn", "pipeStatusSyn", "state-idle", "Aguardando");
  setPipeStageState("pipeStageSem", "pipeStatusSem", "state-idle", "Aguardando");
  const c1 = document.getElementById("pipeConn1");
  const c2 = document.getElementById("pipeConn2");
  if (c1) c1.className = "pipe-connector";
  if (c2) c2.className = "pipe-connector";
}

function updatePipelineSemaphore(data) {
  if (!data) {
    resetPipelineSemaphore();
    return;
  }

  const lexOk = Boolean(data.lexico?.sucesso);
  const synOk = Boolean(data.sintatico?.sucesso);
  const semOk = Boolean(data.semantico?.sucesso);
  const semExec = Boolean(data.semantico?.executado);

  const c1 = document.getElementById("pipeConn1");
  const c2 = document.getElementById("pipeConn2");

  // 1. Léxica
  if (lexOk) {
    const qtdTok = data.lexico?.tokens?.length || 0;
    setPipeStageState("pipeStageLex", "pipeStatusLex", "state-ok", `✓ ${qtdTok} tokens`);
    if (c1) c1.className = "pipe-connector conn-ok";
  } else {
    const qtdErr = data.lexico?.erros?.length || 1;
    setPipeStageState("pipeStageLex", "pipeStatusLex", "state-err-lex", `✖ ${qtdErr} erro(s)`);
    if (c1) c1.className = "pipe-connector conn-blocked";
  }

  // 2. Sintática
  if (!lexOk) {
    setPipeStageState("pipeStageSyn", "pipeStatusSyn", "state-blocked", "🔒 Bloqueada");
    if (c2) c2.className = "pipe-connector conn-blocked";
  } else if (synOk) {
    setPipeStageState("pipeStageSyn", "pipeStatusSyn", "state-ok", "✓ AST gerada");
    if (c2) c2.className = "pipe-connector conn-ok";
  } else {
    setPipeStageState("pipeStageSyn", "pipeStatusSyn", "state-err-syn", "▲ Erro EBNF");
    if (c2) c2.className = "pipe-connector conn-blocked";
  }

  // 3. Semântica
  if (!lexOk || !synOk || !semExec) {
    setPipeStageState("pipeStageSem", "pipeStatusSem", "state-blocked", "🔒 Bloqueada");
  } else if (semOk) {
    const qtdSim = data.semantico?.tabelaSimbolos?.length || 0;
    setPipeStageState("pipeStageSem", "pipeStatusSem", "state-ok", `✓ ${qtdSim} símbolo(s)`);
  } else {
    const qtdErrSem = data.semantico?.erros?.length || 1;
    setPipeStageState("pipeStageSem", "pipeStatusSem", "state-err-sem", `◆ ${qtdErrSem} erro(s)`);
  }
}

function handlePipelineClick(phase) {
  if (phase === "lexico") switchTab("tokens");
  else if (phase === "sintatico") switchTab("ast");
  else if (phase === "semantico") switchTab("simbolos");

  // Se a fase clicada possui erro, rola suavemente até o diagnóstico
  if (!lastAnalysisData) return;
  const hasPhaseError =
    (phase === "lexico" && !lastAnalysisData.lexico?.sucesso) ||
    (phase === "sintatico" && lastAnalysisData.lexico?.sucesso && !lastAnalysisData.sintatico?.sucesso) ||
    (phase === "semantico" && lastAnalysisData.semantico?.executado && !lastAnalysisData.semantico?.sucesso);

  if (hasPhaseError) {
    const errPanel = document.getElementById("errorPanel");
    if (errPanel) errPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function showEmptyTabsState(hasTypedCode = false) {
  stopAstEvalAnimation();
  resetPipelineSemaphore();
  closeSymbolLifecycle();
  document.getElementById("resultStatusBanner").classList.add("hidden");

  const tokTitle = document.querySelector("#tokensEmptyState .empty-title");
  const tokDesc = document.querySelector("#tokensEmptyState .empty-desc");
  const astTitle = document.getElementById("astEmptyTitle");
  const astDesc = document.getElementById("astEmptyDesc");
  const symTitle = document.getElementById("symbolsEmptyTitle");
  const symDesc = document.getElementById("symbolsEmptyDesc");

  if (hasTypedCode) {
    if (tokTitle) tokTitle.textContent = "Código pronto para análise";
    if (tokDesc) {
      tokDesc.innerHTML =
        "Clique em <strong>Executar</strong> no canto inferior direito do editor para visualizar os tokens.";
    }
    astTitle.textContent = "Código pronto para análise";
    astDesc.textContent =
      "Clique em Executar para construir e navegar pela Árvore Sintática Abstrata.";
    symTitle.textContent = "Código pronto para análise";
    symDesc.textContent =
      "Clique em Executar para gerar a tabela de símbolos organizada por escopo.";
  } else {
    if (tokTitle) tokTitle.textContent = "Digite o seu código antes";
    if (tokDesc) {
      tokDesc.innerHTML =
        "Escreva instruções Mini-C no editor à esquerda ou selecione um item em <strong>Exemplos</strong> e clique em <strong>Executar</strong>.";
    }
    astTitle.textContent = "Digite o seu código antes";
    astDesc.textContent =
      "A Árvore Sintática Abstrata será exibida aqui quando o código não possuir erros léxicos nem sintáticos.";
    symTitle.textContent = "Digite o seu código antes";
    symDesc.textContent =
      "A tabela de símbolos organizada por escopo aparecerá aqui após a análise semântica.";
  }

  document.getElementById("tokensEmptyState").classList.remove("hidden");
  document.getElementById("tokensContent").classList.add("hidden");
  document.getElementById("astEmptyState").classList.remove("hidden");
  document.getElementById("astContent").classList.add("hidden");
  document.getElementById("symbolsEmptyState").classList.remove("hidden");
  document.getElementById("symbolsContent").classList.add("hidden");

  document.getElementById("tabTokensBadge").textContent = "0";
  document.getElementById("tabAstBadge").textContent = "—";
  document.getElementById("tabSymbolsBadge").textContent = "0";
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

function highlightSpanFromLines(linhaIni, colIni, linhaFim, colFim, labelText, fallbackLength = 1) {
  const code = lastAnalyzedCode || document.getElementById("codeInput").value.replace(/\r\n/g, "\n");
  if (!code) return;
  const offsets = buildLineOffsets(code);
  const start = lineColToOffset(offsets, code.length, linhaIni || 1, colIni || 1);
  let end;
  if (linhaFim && colFim) {
    end = Math.min(code.length, lineColToOffset(offsets, code.length, linhaFim, colFim) + 1);
  } else {
    end = Math.min(code.length, start + Math.max(1, fallbackLength));
  }
  highlightRangeInEditor(start, Math.max(start + 1, end), labelText);
}

// ===================================================================
// BLOCO DE ERROS ABAIXO DO EDITOR (LÉXICO / SINTÁTICO / SEMÂNTICO)
// ===================================================================

const ERROR_PHASE_META = {
  lexico: {
    icon: "✖",
    label: "Erro Léxico",
    headerTitle: "Erros Léxicos encontrados (Scanner)",
    cardClass: "error-lexico",
    pillClass: "kind-lexico",
    panelClass: "phase-lexico"
  },
  sintatico: {
    icon: "▲",
    label: "Erro Sintático",
    headerTitle: "Erro Sintático encontrado (Parser)",
    cardClass: "error-sintatico",
    pillClass: "kind-sintatico",
    panelClass: "phase-sintatico"
  },
  semantico: {
    icon: "◆",
    label: "Erro Semântico",
    headerTitle: "Erros Semânticos encontrados (Análise Semântica)",
    cardClass: "error-semantico",
    pillClass: "kind-semantico",
    panelClass: "phase-semantico"
  }
};

function clearErrors() {
  const panel = document.getElementById("errorPanel");
  panel.className = "error-panel";
  document.getElementById("errorList").innerHTML = "";
  document.getElementById("errorCountBadge").textContent = "0";
}

function renderErrors(errosLexicos, errosSintaticos, errosSemanticos) {
  const todos = [
    ...(errosLexicos || []).map((e) => ({ ...e, categoria: "lexico" })),
    ...(errosSintaticos || []).map((e) => ({ ...e, categoria: "sintatico" })),
    ...(errosSemanticos || []).map((e) => ({ ...e, categoria: "semantico" }))
  ];

  if (todos.length === 0) {
    clearErrors();
    return;
  }

  const faseDominante = todos[0].categoria;
  const metaDominante = ERROR_PHASE_META[faseDominante];
  const panel = document.getElementById("errorPanel");
  panel.className = `error-panel visible ${metaDominante.panelClass}`;
  document.getElementById("errorPanelTitle").textContent = metaDominante.headerTitle;
  document.getElementById("errorCountBadge").textContent = String(todos.length);

  const iconEl = panel.querySelector(".error-icon");
  if (iconEl) iconEl.textContent = metaDominante.icon;

  const list = document.getElementById("errorList");
  list.innerHTML = "";

  const astDisponivel = Boolean(lastAnalysisData?.sintatico?.sucesso && lastAnalysisData?.sintatico?.ast);

  todos.forEach((err) => {
    const meta = ERROR_PHASE_META[err.categoria];
    const regraTexto = err.regra || err.regra_ebnf || "";
    const regraTitulo = err.categoria === "semantico" ? "Regra violada" : "Regra";

    const card = document.createElement("article");
    card.className = `error-card ${meta.cardClass}`;
    card.title = "Clique para destacar este trecho no editor de código";

    card.innerHTML = `
      <div class="error-card-top">
        <span class="error-kind-pill ${meta.pillClass}">
          <span aria-hidden="true">${meta.icon}</span>
          <span>${escapeHtml(meta.label)}</span>
        </span>
        <div class="error-card-meta">
          ${err.noAst ? `<span class="error-ast-badge">Nó AST: ${escapeHtml(err.noAst)}</span>` : ""}
          <span class="error-loc">Linha ${escapeHtml(err.linha)}, Coluna ${escapeHtml(err.coluna)}</span>
        </div>
      </div>
      <div class="error-msg">${escapeHtml(err.mensagem)}</div>
      ${err.explicacao ? `<div class="error-detail"><strong>Explicação:</strong> ${escapeHtml(err.explicacao)}</div>` : ""}
      ${regraTexto ? `<div class="error-rule"><strong>${regraTitulo}:</strong> ${escapeHtml(regraTexto)}</div>` : ""}
      ${err.solucao ? `<div class="error-solution"><strong>Possível solução:</strong> ${escapeHtml(err.solucao)}</div>` : ""}
      <div class="error-card-actions">
        <button type="button" class="btn-mini-link btn-highlight-err">Destacar no código</button>
        ${err.noAst && astDisponivel ? `<button type="button" class="btn-mini-link btn-jump-ast">Ver nó na AST</button>` : ""}
      </div>
    `;

    const highlightErr = () => {
      const tokenLen =
        err.lexema && err.lexema !== "Fim de Arquivo (EOF)"
          ? String(err.lexema).length
          : err.encontrado && err.encontrado !== "Fim de Arquivo (EOF)"
            ? String(err.encontrado).length
            : 1;

      highlightSpanFromLines(
        err.linha,
        err.coluna,
        err.linhaFim,
        err.colunaFim,
        `${meta.label} (L${err.linha}:C${err.coluna})`,
        tokenLen
      );
    };

    card.addEventListener("click", highlightErr);

    const btnHighlight = card.querySelector(".btn-highlight-err");
    if (btnHighlight) {
      btnHighlight.addEventListener("click", (e) => {
        e.stopPropagation();
        highlightErr();
      });
    }

    const btnJumpAst = card.querySelector(".btn-jump-ast");
    if (btnJumpAst) {
      btnJumpAst.addEventListener("click", (e) => {
        e.stopPropagation();
        focusAstNodeByLocation(err.noAst, err.linha, err.coluna);
      });
    }

    list.appendChild(card);
  });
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

  const summary = document.getElementById("categorySummary");
  summary.innerHTML = Object.entries(contagem)
    .map(
      ([cat, qtd]) =>
        `<span class="cat-chip"><span class="type-${escapeHtml(cat)}">${escapeHtml(cat)}</span>: ${qtd}</span>`
    )
    .join("");

  renderColoredCode(code, tokens);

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

  document.querySelectorAll("#coloredCodeView .code-tok").forEach((el) => {
    const idx = Number(el.dataset.tokenIndex);
    el.classList.toggle("tok-active", activeTokenStep !== -1 && idx === activeTokenStep);
    el.classList.toggle("tok-future", activeTokenStep !== -1 && idx > activeTokenStep);
    if (shouldScroll && idx === activeTokenStep) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    }
  });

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
// ABA 2: ÁRVORE AST (VISUAL RAIZ->FOLHAS, LISTA HIERÁRQUICA E TEXTUAL)
// ===================================================================

function indexAstNodes(node) {
  const nodeId = `ast-node-${++astNodeCounter}`;
  node.__nodeId = nodeId;
  astNodeRegistry.set(nodeId, node);
  if (Array.isArray(node.filhos)) {
    node.filhos.forEach((child) => indexAstNodes(child));
  }
}

function getAstNodeRole(tipo) {
  if (tipo === "PROGRAMA") return "role-root";
  if (["ADICAO", "SUBTRACAO", "MULTIPLICACAO", "DIVISAO", "COMPARACAO"].includes(tipo)) {
    return "role-op";
  }
  if (["NUMERO", "VARIAVEL"].includes(tipo)) return "role-leaf";
  return "role-stmt";
}

function formatAstNodeSubtitle(node) {
  const a = node.atributos || {};
  if (node.tipo === "DECLARACAO") return `${a.tipoDado || ""} ${a.nome || ""}`.trim();
  if (node.tipo === "ATRIBUICAO") return `${a.nome || ""} =`;
  if (node.tipo === "NUMERO") return String(a.valor ?? "");
  if (node.tipo === "VARIAVEL") return String(a.nome ?? "");
  if (a.operador) return `op: ${a.operador}`;
  if (node.tipo === "CONDICIONAL") return a.possuiElse ? "if / else" : "if";
  if (node.tipo === "LACO") return a.estrutura || "while";
  if (node.tipo === "BLOCO") return a.contexto || "{ ... }";
  if (node.tipo === "PROGRAMA") {
    const qtd = a.totalInstrucoes ?? (node.filhos ? node.filhos.length : 0);
    return `${qtd} ${qtd === 1 ? "instrução" : "instruções"}`;
  }
  return "";
}

function buildAstVisualDom(node) {
  const li = document.createElement("li");
  const nodeId = node.__nodeId;
  const filhos = Array.isArray(node.filhos) ? node.filhos : [];
  const hasChildren = filhos.length > 0;
  const roleClass = getAstNodeRole(node.tipo);
  const subtitle = formatAstNodeSubtitle(node);
  const posText = node.linha ? `L${node.linha}:C${node.coluna}` : "";

  const anot = node.anotacaoSemantica || null;
  const scopeLevel = anot && typeof anot.nivelEscopo === "number" ? anot.nivelEscopo : 0;
  const scopeClass = scopeLevel > 0 ? `scope-lvl-${Math.min(scopeLevel, 3)}` : "";
  const errClass = anot && anot.erroSem ? "has-sem-error" : "";

  let semBadgesHtml = "";
  if (anot) {
    const badges = [];
    if (anot.tipoEtac) {
      badges.push(`<span class="vsem-pill vsem-etac-${escapeHtml(anot.tipoEtac)}">${escapeHtml(anot.tipoEtac)}</span>`);
    }
    if (anot.promocao) {
      badges.push(`<span class="vsem-pill vsem-promo" title="Promoção implícita segura">⚡ ${escapeHtml(anot.promocao)}</span>`);
    }
    if (anot.erroSem) {
      badges.push(`<span class="vsem-pill vsem-err" title="${escapeHtml(anot.erroSem)}">◆ Erro</span>`);
    }
    if (badges.length > 0) {
      semBadgesHtml = `<div class="vtree-sem-badges">${badges.join("")}</div>`;
    }
  }

  let scopePillHtml = "";
  if (anot && (node.tipo === "BLOCO" || scopeLevel > 0)) {
    const scopeLabel =
      node.tipo === "BLOCO"
        ? `Escopo: ${anot.escopo} (N${scopeLevel})`
        : `Nível ${scopeLevel}`;
    scopePillHtml = `<span class="vtree-scope-pill">${escapeHtml(scopeLabel)}</span>`;
  }

  const wrap = document.createElement("div");
  wrap.className = "vtree-node-wrap";

  const card = document.createElement("div");
  card.className = `vtree-card ${roleClass} ${scopeClass} ${errClass}`.trim();
  card.dataset.nodeId = nodeId;
  card.innerHTML = `
    <span class="vtree-type">${escapeHtml(node.tipo)}</span>
    ${subtitle ? `<span class="vtree-sub">${escapeHtml(subtitle)}</span>` : ""}
    ${semBadgesHtml}
    ${scopePillHtml}
    ${posText ? `<span class="vtree-pos">${escapeHtml(posText)}</span>` : ""}
  `;
  card.onclick = () => selectAstNode(nodeId);
  wrap.appendChild(card);

  if (hasChildren) {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "vtree-toggle";
    toggle.textContent = "−";
    toggle.title = "Recolher ou expandir subárvore";
    toggle.onclick = (e) => {
      e.stopPropagation();
      const collapsed = li.classList.toggle("collapsed");
      toggle.textContent = collapsed ? `+${filhos.length}` : "−";
    };
    wrap.appendChild(toggle);
  }

  li.appendChild(wrap);

  if (hasChildren) {
    const ul = document.createElement("ul");
    filhos.forEach((child) => ul.appendChild(buildAstVisualDom(child)));
    li.appendChild(ul);
  }
  return li;
}

function buildAstDom(node) {
  const li = document.createElement("li");
  const nodeId = node.__nodeId;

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
  label.onclick = () => selectAstNode(nodeId);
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
  const attrs =
    node.atributos && Object.keys(node.atributos).length > 0
      ? ` (${Object.entries(node.atributos)
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ")})`
      : "";
  const pos = node.linha
    ? ` [L${node.linha}:C${node.coluna}-L${node.linhaFim || node.linha}:C${node.colunaFim || node.coluna}]`
    : "";
  const connector = isRoot ? "" : isLast ? "└── " : "├── ";
  let output = `${prefix}${connector}${node.tipo}${attrs}${pos}\n`;

  const filhos = node.filhos || [];
  const nextPrefix = isRoot ? "" : prefix + (isLast ? "    " : "│   ");
  filhos.forEach((child, index) => {
    output += buildAstAscii(child, nextPrefix, index === filhos.length - 1, false);
  });
  return output;
}

function switchAstSubTab(mode) {
  astViewMode = mode;

  document.querySelectorAll(".ast-subtab-btn").forEach((btn) => {
    const isActive = btn.dataset.astView === mode;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });

  document.getElementById("astVisualWrapper").classList.toggle("hidden", mode !== "visual");
  document.getElementById("astTreeWrapper").classList.toggle("hidden", mode !== "list");
  document.getElementById("astTextWrapper").classList.toggle("hidden", mode !== "text");

  // Controles de expandir/recolher valem para Visual e Lista; Zoom vale só para Visual
  const treeControls = document.getElementById("astTreeControls");
  const zoomControls = document.getElementById("astZoomControls");
  if (treeControls) treeControls.classList.toggle("hidden", mode === "text");
  if (zoomControls) zoomControls.classList.toggle("hidden", mode !== "visual");
}

function applyAstZoom() {
  const container = document.getElementById("astVisualContainer");
  const resetBtn = document.getElementById("btnAstZoomReset");
  if (container) container.style.setProperty("--ast-zoom", String(astZoomLevel));
  if (resetBtn) resetBtn.textContent = `${Math.round(astZoomLevel * 100)}%`;
}

function adjustAstZoom(delta) {
  astZoomLevel = Math.max(0.55, Math.min(1.5, Number((astZoomLevel + delta).toFixed(2))));
  applyAstZoom();
}

function resetAstZoom() {
  astZoomLevel = 1;
  applyAstZoom();
}

function toggleAstAnnotations() {
  astShowAnnotations = !astShowAnnotations;
  const container = document.getElementById("astVisualContainer");
  const btn = document.getElementById("btnAstToggleAnnotations");
  if (container) container.classList.toggle("hide-annotations", !astShowAnnotations);
  if (btn) {
    btn.classList.toggle("active-toggle", astShowAnnotations);
    btn.textContent = astShowAnnotations ? "🏷️ Tipos & Escopos: ON" : "🏷️ Tipos & Escopos: OFF";
    pulseButton(btn);
  }
}

function collectPostOrderNodes(node, result = []) {
  if (!node) return result;
  const filhos = Array.isArray(node.filhos) ? node.filhos : [];
  filhos.forEach((child) => collectPostOrderNodes(child, result));
  result.push(node);
  return result;
}

function clearAstEvalVisuals() {
  document.querySelectorAll("#astVisualContainer .vtree-card").forEach((card) => {
    card.classList.remove("eval-current", "eval-visited");
  });
  document.querySelectorAll("#astVisualContainer .vtree-eval-order").forEach((b) => b.remove());
}

function stopAstEvalAnimation(keepVisuals = false) {
  astEvalTimers.forEach((id) => clearTimeout(id));
  astEvalTimers = [];
  astEvalRunning = false;

  const btn = document.getElementById("btnAstAnimateEval");
  if (btn) btn.textContent = "▶ Animar avaliação";

  if (!keepVisuals) {
    clearAstEvalVisuals();
    const banner = document.getElementById("astEvalBanner");
    if (banner) banner.classList.add("hidden");
  }
}

function toggleAstEvalAnimation() {
  if (astEvalRunning) {
    stopAstEvalAnimation(false);
    return;
  }

  const ast = lastAnalysisData?.sintatico?.ast;
  if (!ast) return;

  switchAstSubTab("visual");
  expandAllAst();
  clearAstEvalVisuals();

  const order = collectPostOrderNodes(ast, []);
  const banner = document.getElementById("astEvalBanner");
  const statusEl = document.getElementById("astEvalStatus");
  const btn = document.getElementById("btnAstAnimateEval");

  if (order.length <= 1) {
    if (banner && statusEl) {
      banner.classList.remove("hidden");
      statusEl.textContent = "Adicione declarações ou expressões no editor para animar a ordem de avaliação.";
    }
    return;
  }

  astEvalRunning = true;
  if (btn) btn.textContent = "⏹ Parar animação";
  if (banner) banner.classList.remove("hidden");

  const stepDelay = order.length > 18 ? 480 : 720;

  order.forEach((node, idx) => {
    const id = setTimeout(() => {
      // Marca passo anterior como concluído
      document.querySelectorAll("#astVisualContainer .vtree-card.eval-current").forEach((c) => {
        c.classList.remove("eval-current");
        c.classList.add("eval-visited");
      });

      const card = document.querySelector(`#astVisualContainer .vtree-card[data-node-id="${node.__nodeId}"]`);
      if (card) {
        card.classList.add("eval-current");
        const oldBadge = card.querySelector(".vtree-eval-order");
        if (oldBadge) oldBadge.remove();
        const badge = document.createElement("span");
        badge.className = "vtree-eval-order";
        badge.textContent = `${idx + 1}º`;
        card.appendChild(badge);
        card.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
      }

      selectAstNode(node.__nodeId);

      const anot = node.anotacaoSemantica;
      const sub = formatAstNodeSubtitle(node);
      const tipoTxt = anot?.tipoEtac ? ` [${anot.tipoEtac}${anot.promocao ? ` • ⚡ ${anot.promocao}` : ""}]` : "";
      if (statusEl) {
        statusEl.textContent = `Passo ${idx + 1}/${order.length} (Bottom-Up): ${node.tipo}${sub ? ` (${sub})` : ""}${tipoTxt}`;
      }

      if (idx === order.length - 1) {
        const endId = setTimeout(() => {
          document.querySelectorAll("#astVisualContainer .vtree-card.eval-current").forEach((c) => {
            c.classList.remove("eval-current");
            c.classList.add("eval-visited");
          });
          astEvalRunning = false;
          if (btn) btn.textContent = "▶ Animar novamente";
          if (statusEl) {
            statusEl.textContent = `✓ Avaliação bottom-up concluída (${order.length} nós percorridos das folhas até a raiz).`;
          }
        }, stepDelay);
        astEvalTimers.push(endId);
      }
    }, idx * stepDelay);

    astEvalTimers.push(id);
  });
}

function renderAstPanel(lexico, sintatico) {
  stopAstEvalAnimation();
  const listContainer = document.getElementById("astContainer");
  const visualContainer = document.getElementById("astVisualContainer");
  listContainer.innerHTML = "";
  visualContainer.innerHTML = "";
  astNodeRegistry.clear();
  astNodeCounter = 0;
  resetAstZoom();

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

  // Indexa IDs únicos compartilhados entre Árvore Visual e Lista Hierárquica
  indexAstNodes(sintatico.ast);

  // Monta Árvore Visual (Raiz -> Folhas)
  const rootUl = document.createElement("ul");
  rootUl.appendChild(buildAstVisualDom(sintatico.ast));
  visualContainer.appendChild(rootUl);
  visualContainer.classList.toggle("hide-annotations", !astShowAnnotations);

  // Monta Lista Hierárquica e Visão Textual
  listContainer.appendChild(buildAstDom(sintatico.ast));
  document.getElementById("astTextOutput").textContent = buildAstAscii(sintatico.ast).trimEnd();

  switchAstSubTab(astViewMode || "visual");
}

function selectAstNode(nodeId) {
  const node = astNodeRegistry.get(nodeId);
  if (!node) return;

  // Sincroniza seleção tanto na Árvore Visual quanto na Lista Hierárquica
  document.querySelectorAll(".ast-node-label.selected, .vtree-card.selected").forEach((el) => {
    el.classList.remove("selected");
  });
  document
    .querySelectorAll(`.ast-node-label[data-node-id="${nodeId}"], .vtree-card[data-node-id="${nodeId}"]`)
    .forEach((el) => el.classList.add("selected"));

  const linhaIni = node.linha || 1;
  const colIni = node.coluna || 1;
  const linhaFim = node.linhaFim || linhaIni;
  const colFim = node.colunaFim || colIni;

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

  const semEl = document.getElementById("inspectorNodeSemantic");
  if (semEl) {
    const anot = node.anotacaoSemantica;
    if (anot) {
      const parts = [];
      if (anot.escopo) parts.push(`<span><strong>Escopo:</strong> ${escapeHtml(anot.escopo)} (Nível ${anot.nivelEscopo ?? 0})</span>`);
      if (anot.tipoInferido && anot.tipoInferido !== "ERRO") {
        parts.push(`<span><strong>Tipo:</strong> ${escapeHtml(anot.tipoInferido)} &rarr; <code>${escapeHtml(anot.tipoEtac || "")}</code></span>`);
      }
      if (anot.promocao) parts.push(`<span><strong>Promoção:</strong> ⚡ ${escapeHtml(anot.promocao)}</span>`);
      if (anot.erroSem) parts.push(`<span style="color: var(--err-sem);"><strong>Erro semântico:</strong> ◆ ${escapeHtml(anot.erroSem)}</span>`);
      semEl.innerHTML = parts.join(" • ");
      semEl.classList.toggle("hidden", parts.length === 0);
    } else {
      semEl.classList.add("hidden");
    }
  }

  const code = lastAnalyzedCode;
  const offsets = buildLineOffsets(code);
  const start = lineColToOffset(offsets, code.length, linhaIni, colIni);
  const end = Math.min(code.length, lineColToOffset(offsets, code.length, linhaFim, colFim) + 1);

  const snippetStart = offsets[Math.max(0, linhaIni - 1)] ?? 0;
  const nextLineIdx = linhaFim;
  const snippetEnd = nextLineIdx < offsets.length ? offsets[nextLineIdx] - 1 : code.length;

  const before = escapeHtml(code.slice(snippetStart, start));
  const highlighted = escapeHtml(code.slice(start, end));
  const after = escapeHtml(code.slice(end, Math.max(end, snippetEnd)));

  document.getElementById("inspectorCodeSnippet").innerHTML =
    `${before}<mark class="code-highlight-mark">${highlighted || " "}</mark>${after}`;

  highlightRangeInEditor(start, end, `AST: ${node.tipo} (L${linhaIni}:C${colIni})`);
}

function focusAstNodeByLocation(tipoNo, linha, coluna) {
  let matchedId = null;

  for (const [id, node] of astNodeRegistry.entries()) {
    if (node.tipo === tipoNo && node.linha === linha && node.coluna === coluna) {
      matchedId = id;
      break;
    }
  }

  if (!matchedId) {
    for (const [id, node] of astNodeRegistry.entries()) {
      if (node.linha === linha && node.coluna === coluna) {
        matchedId = id;
        break;
      }
    }
  }

  if (!matchedId) {
    for (const [id, node] of astNodeRegistry.entries()) {
      if (node.tipo === tipoNo && node.linha === linha) {
        matchedId = id;
        break;
      }
    }
  }

  if (!matchedId) return;

  switchTab("ast");
  if (astViewMode === "text") switchAstSubTab("visual");

  // Expande ancestrais recolhidos em ambas as árvores
  const selector =
    astViewMode === "list"
      ? `.ast-node-label[data-node-id="${matchedId}"]`
      : `.vtree-card[data-node-id="${matchedId}"]`;
  const targetEl = document.querySelector(selector);
  if (!targetEl) return;

  let parentLi = targetEl.closest("li");
  while (parentLi) {
    parentLi.classList.remove("collapsed");
    const toggle = parentLi.querySelector(":scope > .vtree-node-wrap > .vtree-toggle");
    if (toggle) toggle.textContent = "−";
    parentLi = parentLi.parentElement ? parentLi.parentElement.closest("li") : null;
  }

  selectAstNode(matchedId);
  targetEl.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
}

function expandAllAst() {
  pulseButton(document.getElementById("btnAstExpandAll"));
  document.querySelectorAll("#astContainer li.collapsed, #astVisualContainer li.collapsed").forEach((li) => {
    li.classList.remove("collapsed");
    const toggle = li.querySelector(":scope > .vtree-node-wrap > .vtree-toggle");
    if (toggle) toggle.textContent = "−";
  });
}

function collapseAllAst() {
  pulseButton(document.getElementById("btnAstCollapseAll"));
  document.querySelectorAll("#astContainer > li ul li, #astVisualContainer > ul > li > ul li").forEach((li) => {
    const childUl = li.querySelector(":scope > ul");
    if (childUl) {
      li.classList.add("collapsed");
      const toggle = li.querySelector(":scope > .vtree-node-wrap > .vtree-toggle");
      if (toggle) toggle.textContent = `+${childUl.children.length}`;
    }
  });
}

function exportAstJson() {
  pulseButton(document.getElementById("btnAstExportJson"));
  const ast = lastAnalysisData?.sintatico?.ast;
  if (!ast) return;

  // Remove a propriedade auxiliar interna __nodeId antes de exportar
  const cleanJson = JSON.stringify(
    ast,
    (key, value) => (key === "__nodeId" ? undefined : value),
    2
  );
  const blob = new Blob([cleanJson], { type: "application/json;charset=utf-8" });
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
// ABA 3: TABELA DE SÍMBOLOS INTERATIVA POR ESCOPO (ETAPA 5)
// ===================================================================

function renderSymbolsPanel(lexico, sintatico, semantico) {
  closeSymbolLifecycle();
  const emptyState = document.getElementById("symbolsEmptyState");
  const content = document.getElementById("symbolsContent");
  const emptyTitle = document.getElementById("symbolsEmptyTitle");
  const emptyDesc = document.getElementById("symbolsEmptyDesc");
  const badge = document.getElementById("tabSymbolsBadge");
  const warningNotice = document.getElementById("symbolsWarningNotice");
  const summaryEl = document.getElementById("symbolsSummary");
  const listEl = document.getElementById("symbolsScopeList");

  listEl.innerHTML = "";
  summaryEl.innerHTML = "";
  warningNotice.classList.add("hidden");

  if (!lexico.sucesso) {
    badge.textContent = "Bloqueada";
    emptyTitle.textContent = "Análise semântica não executada (erro léxico)";
    emptyDesc.textContent =
      "Corrija os erros léxicos exibidos abaixo do editor para que o parser e o analisador semântico possam construir a tabela de símbolos.";
    emptyState.classList.remove("hidden");
    content.classList.add("hidden");
    return;
  }

  if (!sintatico.sucesso) {
    badge.textContent = "Bloqueada";
    emptyTitle.textContent = "Análise semântica não executada (erro sintático)";
    emptyDesc.textContent =
      "A análise semântica exige uma AST válida. Corrija o erro sintático abaixo do editor e execute novamente.";
    emptyState.classList.remove("hidden");
    content.classList.add("hidden");
    return;
  }

  const simbolos = semantico?.tabelaSimbolos || [];
  const errosSem = semantico?.erros || [];
  badge.textContent = String(simbolos.length);

  if (simbolos.length === 0) {
    emptyTitle.textContent =
      errosSem.length > 0 ? "Nenhum símbolo válido registrado" : "Nenhuma variável declarada";
    emptyDesc.textContent =
      errosSem.length > 0
        ? "Foram encontrados erros semânticos antes de qualquer declaração válida. Consulte o painel de erros abaixo do editor."
        : "O código foi validado sem erros, mas não contém declarações de identificadores.";
    emptyState.classList.remove("hidden");
    content.classList.add("hidden");
    return;
  }

  emptyState.classList.add("hidden");
  content.classList.remove("hidden");

  if (errosSem.length > 0) {
    warningNotice.textContent = `◆ Tabela parcial: foram detectados ${errosSem.length} erro(s) semântico(s). Consulte os diagnósticos detalhados abaixo do editor.`;
    warningNotice.classList.remove("hidden");
  }

  // Agrupa símbolos preservando a ordem de declaração por escopo
  const escoposMap = new Map();
  const etacCounts = {};

  simbolos.forEach((simb) => {
    const key = `${simb.nivelEscopo ?? 0}::${simb.escopo}`;
    if (!escoposMap.has(key)) {
      escoposMap.set(key, {
        nome: simb.escopo,
        nivel: simb.nivelEscopo ?? 0,
        itens: []
      });
    }
    escoposMap.get(key).itens.push(simb);
    etacCounts[simb.tipoEtac] = (etacCounts[simb.tipoEtac] || 0) + 1;
  });

  // Resumo superior (total, escopos e distribuição ETAC)
  const chips = [
    `<span class="cat-chip">Símbolos: <strong>${simbolos.length}</strong></span>`,
    `<span class="cat-chip">Escopos: <strong>${escoposMap.size}</strong></span>`,
    ...Object.entries(etacCounts).map(
      ([etac, qtd]) => `<span class="cat-chip">ETAC <strong>${escapeHtml(etac)}</strong>: ${qtd}</span>`
    )
  ];
  summaryEl.innerHTML = chips.join("");

  // Renderiza cada grupo de escopo
  escoposMap.forEach((grupo) => {
    const section = document.createElement("section");
    section.className = "scope-group";

    const header = document.createElement("div");
    header.className = "scope-group-header";
    header.innerHTML = `
      <span class="scope-name">${escapeHtml(grupo.nome)}</span>
      <span class="scope-meta">
        <span class="scope-level-badge">Nível ${grupo.nivel}</span>
        <span>${grupo.itens.length} ${grupo.itens.length === 1 ? "símbolo" : "símbolos"}</span>
      </span>
    `;
    section.appendChild(header);

    const tableWrap = document.createElement("div");
    tableWrap.className = "scope-table-wrap";
    tableWrap.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Nome</th>
            <th>Tipo</th>
            <th>ETAC</th>
            <th>Posição</th>
            <th>Estado</th>
            <th>AST</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
    `;

    const tbody = tableWrap.querySelector("tbody");
   grupo.itens.forEach((simb) => {
      const tr = document.createElement("tr");
      tr.className = "symbol-row";
      tr.title = "Clique para destacar esta declaração e abrir o ciclo de vida";

      const flagsHtml = [
        simb.inicializado
          ? `<span class="sym-flag flag-ok">Inicializada</span>`
          : `<span class="sym-flag flag-warn">Não inicializada</span>`,
        simb.usado
          ? `<span class="sym-flag flag-ok">Usada</span>`
          : `<span class="sym-flag flag-muted">Não usada</span>`,
        simb.sombreia
          ? `<span class="sym-flag flag-shadow" title="Sombreia variável declarada em ${escapeHtml(simb.sombreia)}">Sombreia ${escapeHtml(simb.sombreia)}</span>`
          : ""
      ].join("");

      const qtdEventos = Array.isArray(simb.eventos) ? simb.eventos.length : 0;

      tr.innerHTML = `
        <td><strong>${escapeHtml(simb.nome)}</strong></td>
        <td><span class="type-PALAVRA_RESERVADA">${escapeHtml(simb.tipo)}</span></td>
        <td><span class="etac-pill">${escapeHtml(simb.tipoEtac)}</span></td>
        <td>L${simb.linha}:C${simb.coluna}</td>
        <td><div class="sym-flags">${flagsHtml}</div></td>
        <td>
          <div class="sym-actions-cell">
            <button type="button" class="btn-mini-link btn-sym-life" title="Ver onde nasceu, foi lida/alterada e encerrada">🕒 Ciclo (${qtdEventos})</button>
            <button type="button" class="btn-mini-link btn-sym-ast">Ver na AST</button>
          </div>
        </td>
      `;

      const openRowSelection = () => {
        document.querySelectorAll(".symbol-row.selected-symbol").forEach((r) => r.classList.remove("selected-symbol"));
        tr.classList.add("selected-symbol");
        highlightSpanFromLines(
          simb.linha,
          simb.coluna,
          simb.linhaFim,
          simb.colunaFim,
          `Símbolo: ${simb.nome} (${simb.tipo} → ${simb.tipoEtac})`
        );
        renderSymbolLifecycle(simb);
      };

      tr.addEventListener("click", openRowSelection);

      tr.querySelector(".btn-sym-life").addEventListener("click", (e) => {
        e.stopPropagation();
        openRowSelection();
      });

      tr.querySelector(".btn-sym-ast").addEventListener("click", (e) => {
        e.stopPropagation();
        focusAstNodeByLocation(simb.noAst || "DECLARACAO", simb.linha, simb.coluna);
      });

      tbody.appendChild(tr);
    });

    section.appendChild(tableWrap);
    listEl.appendChild(section);
  });
}

function closeSymbolLifecycle() {
  const panel = document.getElementById("symbolLifecyclePanel");
  if (panel) panel.classList.add("hidden");
}

function renderSymbolLifecycle(simb) {
  const panel = document.getElementById("symbolLifecyclePanel");
  const titleEl = document.getElementById("lifecycleVarTitle");
  const metaEl = document.getElementById("lifecycleMeta");
  const shadowEl = document.getElementById("lifecycleShadowNote");
  const listEl = document.getElementById("lifecycleTimeline");
  if (!panel || !titleEl || !metaEl || !listEl) return;

  titleEl.textContent = `${simb.nome} (${simb.tipo} → ${simb.tipoEtac})`;
  metaEl.innerHTML = `
    <span class="cat-chip">Escopo: <strong>${escapeHtml(simb.escopo)}</strong> (Nível ${simb.nivelEscopo ?? 0})</span>
    <span class="cat-chip">Vida ativa: <strong>Linha ${simb.linha} → Linha ${simb.linhaFimEscopo || simb.linha}</strong></span>
  `;

  if (shadowEl) {
    if (simb.sombreia) {
      shadowEl.textContent =
        `◆ Sombreamento (shadowing): esta linha do tempo isola apenas a variável '${simb.nome}' deste escopo, diferenciando-a da variável homônima declarada em ${simb.sombreia}.`;
      shadowEl.classList.remove("hidden");
    } else {
      shadowEl.classList.add("hidden");
    }
  }

  const acaoMeta = {
    DECLARACAO: { icon: "🟢", label: "Nasceu", cls: "ev-decl" },
    LEITURA: { icon: "👁️", label: "Leitura", cls: "ev-read" },
    ATRIBUICAO: { icon: "✏️", label: "Atualização", cls: "ev-write" },
    FIM_ESCOPO: { icon: "🔴", label: "Fim do escopo", cls: "ev-end" }
  };

  const eventos = Array.isArray(simb.eventos) ? simb.eventos : [];
  listEl.innerHTML = "";

  eventos.forEach((ev) => {
    const info = acaoMeta[ev.acao] || { icon: "•", label: ev.acao, cls: "" };
    const li = document.createElement("li");
    li.className = `lifecycle-event ${info.cls}`;
    li.title = "Clique para destacar este momento no editor de código";
    li.innerHTML = `
      <div class="lifecycle-ev-main">
        <span class="lifecycle-ev-tag">${info.icon} ${info.label}</span>
        <span>${escapeHtml(ev.detalhe)}</span>
      </div>
      <span class="lifecycle-ev-pos">L${ev.linha}:C${ev.coluna}</span>
    `;
    li.addEventListener("click", () => {
      highlightSpanFromLines(
        ev.linha,
        ev.coluna,
        ev.linhaFim,
        ev.colunaFim,
        `${simb.nome}: ${info.label} (L${ev.linha}:C${ev.coluna})`
      );
    });
    listEl.appendChild(li);
  });

  panel.classList.remove("hidden");
  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// ===================================================================
// AÇÃO PRINCIPAL: EXECUTAR COMPILAÇÃO (SCANNER + PARSER + SEMÂNTICO)
// ===================================================================

async function analyzeCode() {
  pulseButton(document.getElementById("btnAnalyze"));
  closeExamplesDropdown();
  clearEditorHighlightBadge();
  dockHowToButton();
  expandWorkspace();
  stopAstEvalAnimation();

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
    renderSymbolsPanel(data.lexico, data.sintatico, data.semantico);
    renderErrors(data.lexico.erros, data.sintatico.erros, data.semantico?.erros || []);
    updatePipelineSemaphore(data);
    evaluateActiveChallenge(data);

    if (data.lexico.sucesso && data.sintatico.sucesso && data.semantico?.sucesso) {
      const totalSimbolos = data.semantico.tabelaSimbolos?.length || 0;
      setStatusBanner(
        "success",
        `Análises léxica, sintática e semântica concluídas sem erros (${totalSimbolos} símbolo(s) registrados).`
      );
    } else if (!data.lexico.sucesso) {
      setStatusBanner(
        "error",
        "✖ Erros léxicos detectados. O parser e o analisador semântico não foram executados."
      );
    } else if (!data.sintatico.sucesso) {
      setStatusBanner(
        "warning",
        "▲ Análise léxica aprovada, mas há erro sintático. A análise semântica foi bloqueada."
      );
    } else {
      const qtdSem = data.semantico?.erros?.length || 0;
      setStatusBanner(
        "semantic",
        `◆ Léxico e AST válidos, mas foram encontrados ${qtdSem} erro(s) semântico(s). Confira a aba Tabela de Símbolos e o painel abaixo do editor.`
      );
    }
    // No mobile (layout empilhado), rola suavemente para os erros ou resultados
    if (window.innerWidth <= 960) {
      const hasAnyError =
        !data.lexico.sucesso ||
        !data.sintatico.sucesso ||
        (data.semantico && !data.semantico.sucesso);
      const scrollTarget = document.getElementById(hasAnyError ? "errorPanel" : "resultsPanel");
      if (scrollTarget) {
        setTimeout(() => {
          scrollTarget.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 260);
      }
    }
  } catch (err) {
    console.error("Erro de comunicação:", err);
    setStatusBanner("error", "Não foi possível conectar ao backend (verifique se o Docker está ativo).");
  }
}

// ===================================================================
// TUTORIAL GUIADO ("COMO UTILIZAR") — HIGHLIGHT COM SETAS EM TEMPO REAL
// ===================================================================

const tourSteps = [
  {
    target: null,
    title: "CompilaVis",
    text: "Ambiente educacional interativo para acompanhar a compilação de Mini-C para ETAC em tempo real. Ele conecta código-fonte, tokens, árvore sintática (AST), tabela de símbolos e diagnósticos didáticos em um único lugar."
  },
  {
    target: "#editorCard",
    placement: "right",
    title: "Editor Mini-C",
    text: "Área onde você escreve ou edita o código-fonte. Quando houver falhas, um painel surge logo abaixo diferenciando erros léxicos (✖), sintáticos (▲) e semânticos (◆) com explicação da regra e sugestão de correção."
  },
  {
    target: "#btnExamples",
    placement: "top",
    title: "Menu de Exemplos",
    text: "Carrega rapidamente códigos prontos para testar o compilador. Inclui programas válidos (precedência, laços e escopos) e códigos com erros propositais para observar cada tipo de diagnóstico."
  },
  {
    target: "#btnAnalyze",
    placement: "top",
    title: "Botão Executar",
    text: "Inicia o pipeline completo (Scanner → Parser → Analisador Semântico) sobre o código digitado. Caso ocorra erro léxico ou sintático, as fases seguintes são bloqueadas para evitar erros em cascata."
  },
  {
    target: '.tab-btn[data-tab="tokens"]',
    placement: "bottom",
    onEnter: () => switchTab("tokens"),
    title: "Aba Tokens (Análise Léxica)",
    text: "Exibe o resultado do scanner com contagem por categoria, código colorido por lexema e navegação passo a passo (Anterior / Próximo) sincronizada com a tabela de tokens."
  },
  {
    target: '.tab-btn[data-tab="ast"]',
    placement: "bottom",
    onEnter: () => switchTab("ast"),
    title: "Aba Árvore AST (Análise Sintática)",
    text: "Mostra a estrutura gramatical gerada pelo parser em três modos: Árvore Visual (raiz no topo até as folhas, com zoom e cores por categoria), Lista Hierárquica e Visão Textual. Clicar em qualquer nó destaca o trecho no editor e exibe a regra EBNF, além de permitir expandir/recolher e exportar em JSON."
  },
  {
    target: '.tab-btn[data-tab="simbolos"]',
    placement: "bottom",
    onEnter: () => switchTab("simbolos"),
    title: "Aba Tabela de Símbolos (Análise Semântica)",
    text: "Lista as variáveis agrupadas por escopo com tipo Mini-C, mapeamento ETAC (i32, f64, bool), estado de uso/inicialização e sombreamento. Clicar em um símbolo destaca a declaração no editor e permite ir direto ao nó na AST."
  },
  {
    target: "#btnAboutCompilers",
    placement: "bottom",
    title: "Sobre Compiladores",
    text: "Clique aqui para acessar o hub didático do CompilaVis: Modo Teórico (resumo completo das fases), Modo Mágico (animação interativa em 8 etapas) e Modo Desafios (4 missões práticas de caça ao bug)."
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

let tabBeforeTour = "tokens";

function handleHowToUse() {
  if (tourIndex !== -1) return;

  pulseButton(document.getElementById("btnHowToUse"));
  closeAboutPanel();
  closeExamplesDropdown();
  dockHowToButton();

  const wasExpanded = isWorkspaceExpanded;
  expandWorkspace();

  // Mantém tudo intacto se já houver resultado compilado
  if (!lastAnalysisData) {
    const hasTypedCode = Boolean(document.getElementById("codeInput").value.trim());
    clearErrors();
    showEmptyTabsState(hasTypedCode);
  }

  setTimeout(() => {
    startTutorialTour();
  }, wasExpanded ? 120 : 380);
}

function startTutorialTour() {
  const activeBtn = document.querySelector(".tab-btn.active");
  tabBeforeTour = activeBtn ? activeBtn.dataset.tab : "tokens";

  const layer = document.getElementById("tourLayer");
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
  switchTab(tabBeforeTour || "tokens");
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

  if (typeof step.onEnter === "function") {
    step.onEnter();
  }

  document.getElementById("tourStepCounter").textContent = `${tourIndex + 1} / ${tourSteps.length}`;
  document.getElementById("tourTitle").textContent = step.title;
  document.getElementById("tourText").textContent = step.text || "";

  document.getElementById("btnTourPrev").disabled = tourIndex === 0;
  document.getElementById("btnTourNext").textContent =
    tourIndex === tourSteps.length - 1 ? "Concluir ✓" : "Avançar ▶";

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

  if (step.target !== "#btnAboutCompilers") {
    const isTabTarget = step.target.includes("data-tab");
    targetEl.scrollIntoView({
      behavior: "smooth",
      block: isTabTarget ? "nearest" : "center",
      inline: "nearest"
    });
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

  const tipRect = tooltip.getBoundingClientRect();
  const tipW = tipRect.width || 350;
  const tipH = tipRect.height || 180;

  const spaces = {
    right: vw - spotRight - gap,
    left: spotLeft - gap,
    bottom: vh - spotBottom - gap,
    top: spotTop - gap
  };

  // Layout mobile: encaixa acima/abaixo com seta se couber, ou fixa na borda sem cortar
  if (vw <= 640) {
    const margin = 10;
    const mobileW = Math.min(vw - margin * 2, tipW);
    const left = Math.round((vw - mobileW) / 2);
    const centerX = spotLeft + spotWidth / 2;
    const preferTop = spotBottom > vh * 0.56 && spaces.top >= spaces.bottom;

    let top = preferTop ? margin : Math.max(margin, vh - tipH - margin);
    arrow.className = "tour-arrow hidden";
    arrow.style.top = "";
    arrow.style.left = "";

    if (!preferTop && spotBottom + gap + tipH <= vh - margin) {
      top = spotBottom + gap;
      arrow.className = "tour-arrow arrow-top";
      arrow.style.left = `${Math.max(20, Math.min(mobileW - 36, centerX - left - 8))}px`;
    } else if (preferTop && spotTop - gap - tipH >= margin) {
      top = spotTop - gap - tipH;
      arrow.className = "tour-arrow arrow-bottom";
      arrow.style.left = `${Math.max(20, Math.min(mobileW - 36, centerX - left - 8))}px`;
    }

    tooltip.style.top = `${top}px`;
    tooltip.style.left = `${left}px`;
    return;
  }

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
    if (document.getElementById("codeInput").value.length > 0) {
      dockHowToButton();
    }
  });
});

window.addEventListener("resize", () => {
  if (tourIndex > 0) updateTourPosition();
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
    if (magicStepIndex !== -1) {
      closeMagicMode();
      return;
    }
    if (tourIndex !== -1) endTutorialTour();
    return;
  }

  if (magicStepIndex !== -1) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      moveMagicStep(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveMagicStep(-1);
    }
    return;
  }

  if (tourIndex !== -1) {
    if (event.key === "ArrowRight") moveTutorialStep(1);
    else if (event.key === "ArrowLeft") moveTutorialStep(-1);
  }
});

// ===================================================================
// MODO DESAFIOS (CAÇA AO BUG) — VALIDAÇÃO REAL PELO PIPELINE
// ===================================================================

const CHALLENGES = [
  {
    id: "precedencia",
    title: "Missão 1: Precedência na AST",
    goal: "Use apenas parênteses para que a AST resolva a soma (10 + 5) antes da multiplicação por 2 (ADICAO abaixo de MULTIPLICACAO).",
    hint: "Envolva 10 + 5 entre parênteses: int r = (10 + 5) * 2;",
    starterCode: `// Missão 1: altere apenas com parênteses\nint r = 10 + 5 * 2;`,
    successMsg:
      "🏆 Desafio concluído! Os parênteses elevaram a precedência da soma, empurrando o nó ADICAO para dentro de MULTIPLICACAO na AST.",
    check: (data) => {
      if (!data.lexico?.sucesso || !data.sintatico?.sucesso || !data.semantico?.sucesso) {
        return { ok: false, msg: "O código ainda possui erro de compilação. Corrija e clique em Executar." };
      }
      const filhos = data.sintatico?.ast?.filhos || [];
      const decl = filhos.find((n) => n.tipo === "DECLARACAO" && n.atributos?.nome === "r");
      const expr = decl?.filhos?.[0];
      const hasAddChild =
        expr?.tipo === "MULTIPLICACAO" &&
        Array.isArray(expr.filhos) &&
        expr.filhos.some((c) => c.tipo === "ADICAO");
      if (hasAddChild) return { ok: true };
      return {
        ok: false,
        msg: "Quase lá! O código compilou, mas na AST a MULTIPLICACAO ainda está abaixo da ADICAO. Use parênteses em (10 + 5)."
      };
    }
  },
  {
    id: "sintatico",
    title: "Missão 2: Desbloqueie a Sintática",
    goal: "Corrija o erro gramatical (EBNF) abaixo para que o parser desbloqueie a AST e a Análise Semântica.",
    hint: "Confira o painel âmbar (▲ Erro Sintático): falta o delimitador ';' no final da primeira declaração.",
    starterCode: `// Missão 2: corrija o erro sintático\nint numero = 10\nint dobro = numero * 2;`,
    successMsg:
      "🏆 Desafio concluído! Com a gramática EBNF respeitada, o semáforo liberou a construção da AST e a Tabela de Símbolos.",
    check: (data) => {
      if (!data.sintatico?.sucesso) {
        return { ok: false, msg: "Ainda há um erro bloqueando o Parser. Confira o diagnóstico abaixo do editor." };
      }
      const nomes = (data.semantico?.tabelaSimbolos || []).map((s) => s.nome);
      if (data.semantico?.sucesso && nomes.includes("numero") && nomes.includes("dobro")) {
        return { ok: true };
      }
      return {
        ok: false,
        msg: "A sintaxe passou, mas mantenha as variáveis 'numero' e 'dobro' válidas sem erros semânticos."
      };
    }
  },
  {
    id: "truncamento",
    title: "Missão 3: Semântica e Truncamento",
    goal: "Resolva o erro de tipo (float → int) mantendo a variável 'x' como inteira (int ou i32) e 'y' como float.",
    hint: "Troque 3.14 por um literal inteiro (ex.: 3). Repare que 'float y = x + 1;' continua válida pela promoção segura i32 → f64!",
    starterCode: `// Missão 3: elimine a perda de precisão mantendo x inteiro\nint x = 3.14;\nfloat y = x + 1;`,
    successMsg:
      "🏆 Desafio concluído! O compilador bloqueia perda de precisão (f64 → i32), mas permite promoção implícita segura (i32 → f64).",
    check: (data) => {
      if (!data.semantico?.sucesso) {
        return { ok: false, msg: "Ainda existe erro semântico. Veja o cartão roxo (◆) abaixo do editor." };
      }
      const tabela = data.semantico?.tabelaSimbolos || [];
      const x = tabela.find((s) => s.nome === "x");
      const y = tabela.find((s) => s.nome === "y");
      if (x && x.tipoEtac === "i32" && y && y.tipoEtac === "f64") {
        return { ok: true };
      }
      return {
        ok: false,
        msg: "Quase lá! Mantenha 'x' com tipo inteiro (int/i32) e 'y' com tipo real (float/f64)."
      };
    }
  },
  {
    id: "escopo",
    title: "Missão 4: Vazamento de Escopo",
    goal: "Corrija o escopo abaixo para que 'fora' consiga ler 'interno' sem erro semântico.",
    hint: "Declare 'int interno = 10;' fora do bloco { ... } ou mova 'int fora = interno;' para dentro do mesmo bloco.",
    starterCode: `// Missão 4: faça 'fora' enxergar 'interno'\n{\n  int interno = 10;\n}\nint fora = interno;`,
    successMsg:
      "🏆 Desafio concluído! Variáveis locais só existem até o fechamento do bloco — confira o Ciclo de Vida delas na Tabela de Símbolos!",
    check: (data) => {
      if (!data.semantico?.sucesso) {
        return { ok: false, msg: "Ainda há erro de escopo/declaração. Confira o diagnóstico semântico abaixo." };
      }
      const tabela = data.semantico?.tabelaSimbolos || [];
      const interno = tabela.find((s) => s.nome === "interno");
      const fora = tabela.find((s) => s.nome === "fora");
      if (interno && interno.usado && fora && fora.inicializado) {
        return { ok: true };
      }
      return {
        ok: false,
        msg: "Compilou, mas garanta que 'fora' esteja usando a variável 'interno' em sua inicialização."
      };
    }
  }
];

let activeChallengeIndex = -1;
const solvedChallenges = new Set();

function acceptTutorialChallenge() {
  endTutorialTour();
  openChallengesMode(0);
}

function openChallengesMode(index = 0) {
  closeExamplesDropdown();
  closeAboutPanel();
  dockHowToButton();
  expandWorkspace();

  activeChallengeIndex = Math.max(0, Math.min(CHALLENGES.length - 1, index));
  renderChallengeBanner(true);
}

function closeChallengesMode() {
  activeChallengeIndex = -1;
  const banner = document.getElementById("challengeBanner");
  if (banner) banner.classList.add("hidden");
}

function renderChallengeBanner(loadStarterCode = false) {
  const banner = document.getElementById("challengeBanner");
  if (!banner || activeChallengeIndex < 0) return;

  const ch = CHALLENGES[activeChallengeIndex];
  banner.classList.remove("hidden");

  document.getElementById("challengeTitle").textContent = ch.title;
  document.getElementById("challengeGoal").textContent = ch.goal;

  const hintBox = document.getElementById("challengeHintBox");
  hintBox.textContent = `💡 Dica: ${ch.hint}`;
  hintBox.classList.add("hidden");

  const feedback = document.getElementById("challengeFeedback");
  feedback.classList.add("hidden");
  document.getElementById("btnChallengeNext").classList.add("hidden");

  const dotsEl = document.getElementById("challengeDots");
  dotsEl.innerHTML = CHALLENGES.map(
    (c, idx) => `
      <button
        type="button"
        class="challenge-dot ${idx === activeChallengeIndex ? "active" : ""} ${solvedChallenges.has(c.id) ? "solved" : ""}"
        title="${escapeHtml(c.title)}"
        onclick="openChallengesMode(${idx})"
      >${solvedChallenges.has(c.id) ? "✓" : idx + 1}</button>
    `
  ).join("");

  if (loadStarterCode) {
    const textarea = document.getElementById("codeInput");
    textarea.value = ch.starterCode;
    updateCharCounter();
    clearEditorHighlightBadge();
    clearErrors();
    lastAnalysisData = null;
    lastAnalyzedCode = "";
    showEmptyTabsState(true);
    textarea.focus();
  }
}

function toggleChallengeHint() {
  const hintBox = document.getElementById("challengeHintBox");
  if (hintBox) hintBox.classList.toggle("hidden");
}

function resetCurrentChallenge() {
  if (activeChallengeIndex < 0) return;
  renderChallengeBanner(true);
}

function nextChallenge() {
  if (activeChallengeIndex < 0) return;
  const next = (activeChallengeIndex + 1) % CHALLENGES.length;
  openChallengesMode(next);
}

function evaluateActiveChallenge(data) {
  if (activeChallengeIndex < 0) return;
  const ch = CHALLENGES[activeChallengeIndex];
  const feedback = document.getElementById("challengeFeedback");
  const nextBtn = document.getElementById("btnChallengeNext");
  if (!ch || !feedback) return;

  const res = ch.check(data);
  feedback.classList.remove("hidden", "ok", "pending");

  if (res.ok) {
    solvedChallenges.add(ch.id);
    feedback.classList.add("ok");
    feedback.textContent = ch.successMsg;
    if (nextBtn) {
      nextBtn.textContent =
        activeChallengeIndex < CHALLENGES.length - 1 ? "Próximo desafio ▶" : "↺ Rever Missão 1";
      nextBtn.classList.remove("hidden");
    }
    // Atualiza os selos ✓ nos botões das missões sem apagar o código do usuário
    document.querySelectorAll(".challenge-dot").forEach((dot, idx) => {
      const id = CHALLENGES[idx]?.id;
      if (id && solvedChallenges.has(id)) {
        dot.classList.add("solved");
        dot.textContent = "✓";
      }
    });
  } else {
    feedback.classList.add("pending");
    feedback.textContent = res.msg;
    if (nextBtn) nextBtn.classList.add("hidden");
  }
}

// ===================================================================
// MODO MÁGICO — ANIMAÇÃO INTERATIVA DAS 8 FASES DE UM COMPILADOR
// ===================================================================

const MAGIC_STAGES = [
  {
    short: "Léxica",
    macro: "Front-end (Compilador)",
    macroClass: "",
    title: "1. Análise Léxica (Scanner)",
    didactic:
      "O <strong>Scanner</strong> lê o código caractere por caractere, descarta espaços em branco e agrupa palavras válidas em <strong>tokens</strong> tipados."
  },
  {
    short: "Sintática",
    macro: "Front-end (Compilador)",
    macroClass: "",
    title: "2. Análise Sintática (Parser)",
    didactic:
      "O <strong>Parser</strong> verifica se a sequência de tokens respeita a <strong>gramática EBNF</strong> e define a precedência das operações (<code>*</code> antes de <code>+</code>)."
  },
  {
    short: "Árvore AST",
    macro: "Front-end (Compilador)",
    macroClass: "",
    title: "3. Construção da Árvore (AST)",
    didactic:
      "O texto linear ganha estrutura hierárquica na <strong>Árvore Sintática Abstrata (AST)</strong>: nós mais profundos representam operações resolvidas primeiro."
  },
  {
    short: "Semântica",
    macro: "Front-end (Compilador)",
    macroClass: "",
    title: "4. Análise Semântica",
    didactic:
      "A <strong>Análise Semântica</strong> verifica se o programa faz sentido: valida declarações, escopos e compatibilidade de tipos, registrando variáveis na <strong>Tabela de Símbolos</strong>."
  },
  {
    short: "ETAC",
    macro: "Middle-end (Compilador)",
    macroClass: "",
    title: "5. Código Intermediário (ETAC)",
    didactic:
      "A AST é traduzida para <strong>ETAC</strong> (código de três endereços): expressões compostas viram instruções lineares usando variáveis temporárias (<code>t1</code>, <code>t2</code>)."
  },
  {
    short: "Otimização",
    macro: "Middle-end (Compilador)",
    macroClass: "",
    title: "6. Otimização de Código",
    didactic:
      "O <strong>Otimizador</strong> pré-calcula expressões constantes antes da execução (<em>constant folding</em>), reduzindo instruções sem alterar o resultado."
  },
  {
    short: "Obj (.o)",
    macro: "Back-end — Fim do Compilador",
    macroClass: "badge-end",
    title: "7. Geração de Código e Programa Objeto",
    didactic:
      "O compilador gera Assembly/código de máquina e o Montador produz o <strong>Programa Objeto (<code>.o</code>/<code>.obj</code>)</strong>. <strong>Aqui termina o compilador</strong>, mas o arquivo ainda precisa de bibliotecas externas."
  },
  {
    short: "Executável",
    macro: "Pós-Compilação (Toolchain / Execução)",
    macroClass: "badge-post",
    title: "8. Linker, Executável e Programa Usável",
    didactic:
      "O <strong>Linker</strong> une o programa objeto às bibliotecas criando o <strong>Executável</strong>, que o sistema carrega na RAM. Em linguagens baseadas em VM (como o <strong>CompilaVis</strong>), o código roda direto em uma <strong>Máquina de Pilha</strong>."
  }
];

let magicStepIndex = -1;
let magicTimers = [];
let magicSyntaxErrorSim = false;
let magicSemanticErrorSim = false;
let magicOptimizedState = false;
let magicFinalPath = "native"; // "native" | "stack"
let magicSourceMode = "guided"; // "guided" | "user"
let magicUserData = null;
let magicUserCode = "";

function scheduleMagic(fn, delay) {
  const id = setTimeout(fn, delay);
  magicTimers.push(id);
  return id;
}

function clearMagicTimers() {
  magicTimers.forEach((id) => clearTimeout(id));
  magicTimers = [];
}

// --- Mini-Semáforo em Tempo Real dentro do Modo Mágico ---
function updateMagicMiniSemaphore(override = null) {
  const container = document.getElementById("magicMiniSemaphore");
  if (!container) return;

  const pills = [
    { key: "lex", label: "1. Léxica", state: "idle" },
    { key: "syn", label: "2. Sintática/AST", state: "idle" },
    { key: "sem", label: "3. Semântica", state: "idle" },
    { key: "etac", label: "4. ETAC/Opt", state: "idle" },
    { key: "obj", label: "5. Obj (.o)", state: "idle" },
    { key: "run", label: "6. Execução", state: "idle" }
  ];

  // Mapeia etapa 0..7 para índice do mini-semáforo 0..5
  const stageToPill = [0, 1, 1, 2, 3, 3, 4, 5];
  const currentPillIdx = stageToPill[magicStepIndex] ?? 0;

  if (override?.blockedAt === "lex") {
    pills[0].state = "err-lex";
    for (let i = 1; i < pills.length; i++) pills[i].state = "blocked";
  } else if (override?.blockedAt === "syn") {
    pills[0].state = "ok";
    pills[1].state = "err-syn";
    for (let i = 2; i < pills.length; i++) pills[i].state = "blocked";
  } else if (override?.blockedAt === "sem") {
    pills[0].state = "ok";
    pills[1].state = "ok";
    pills[2].state = "err-sem";
    for (let i = 3; i < pills.length; i++) pills[i].state = "blocked";
  } else {
    pills.forEach((p, idx) => {
      if (idx < currentPillIdx) p.state = "ok";
      else if (idx === currentPillIdx) p.state = "active";
    });
  }

  const icons = {
    idle: "•",
    active: "▶",
    ok: "✓",
    "err-lex": "✖",
    "err-syn": "▲",
    "err-sem": "◆",
    blocked: "🔒"
  };

  container.innerHTML = pills
    .map((p, i) => {
      const cls = p.state === "idle" ? "" : `ms-${p.state}`;
      const sep = i < pills.length - 1 ? `<span class="m-sem-sep">→</span>` : "";
      return `<span class="m-sem-pill ${cls}">${icons[p.state]} ${p.label}</span>${sep}`;
    })
    .join("");
}

function getUserCodeBlockReason() {
  if (!magicUserData) return null;
  if (!magicUserData.lexico?.sucesso) return "lex";
  if (!magicUserData.sintatico?.sucesso) return "syn";
  if (!magicUserData.semantico?.sucesso) return "sem";
  return null;
}

async function setMagicSourceMode(mode) {
  magicSourceMode = mode;
  document.getElementById("btnMagicModeGuided")?.classList.toggle("active", mode === "guided");
  document.getElementById("btnMagicModeUser")?.classList.toggle("active", mode === "user");

  if (mode === "user") {
    const raw = (document.getElementById("codeInput")?.value || "").replace(/\r\n/g, "\n");
    if (!raw.trim()) {
      magicUserData = null;
      magicUserCode = "";
      renderMagicStage();
      return;
    }

    if (lastAnalysisData && lastAnalyzedCode === raw) {
      magicUserData = lastAnalysisData;
      magicUserCode = raw;
      renderMagicStage();
      return;
    }

    // Analisa automaticamente o código digitado no editor para o Modo Mágico
    const stage = document.getElementById("magicStage");
    if (stage) {
      stage.innerHTML = `<div class="m-user-notice">Analisando o seu código no backend para montar a animação...</div>`;
    }
    try {
      const resp = await fetch(`${API_BASE}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo: raw })
      });
      if (resp.ok) {
        magicUserData = await resp.json();
        magicUserCode = raw;
      } else {
        magicUserData = null;
      }
    } catch {
      magicUserData = null;
    }
  }

  renderMagicStage();
}

function openMagicMode() {
  closeAboutPanel();
  closeExamplesDropdown();
  if (typeof tourIndex !== "undefined" && tourIndex !== -1 && typeof endTutorialTour === "function") {
    endTutorialTour();
  }

  const layer = document.getElementById("magicModalLayer");
  if (!layer) return;
  if (layer.parentElement !== document.body) {
    document.body.appendChild(layer);
  }

  document.body.style.overflow = "hidden";
  layer.classList.remove("hidden");

  // Inicia no Exemplo Guiado (o usuário pode alternar para "Usar meu código" a qualquer momento)
  magicSourceMode = "guided";
  document.getElementById("btnMagicModeGuided")?.classList.add("active");
  document.getElementById("btnMagicModeUser")?.classList.remove("active");

  magicStepIndex = 0;
  renderMagicStepper();
  renderMagicStage();
}

function closeMagicMode() {
  clearMagicTimers();
  magicStepIndex = -1;
  const layer = document.getElementById("magicModalLayer");
  if (layer) layer.classList.add("hidden");
  document.body.style.overflow = "";
}

function moveMagicStep(delta) {
  if (magicStepIndex === -1) return;
  const next = magicStepIndex + delta;
  if (next >= MAGIC_STAGES.length) {
    closeMagicMode();
    return;
  }
  if (next < 0) return;
  magicStepIndex = next;
  renderMagicStage();
}

function goToMagicStep(idx) {
  if (idx < 0 || idx >= MAGIC_STAGES.length) return;
  magicStepIndex = idx;
  renderMagicStage();
}

function renderMagicStepper() {
  const nav = document.getElementById("magicStepper");
  if (!nav) return;
  nav.innerHTML = MAGIC_STAGES.map(
    (s, i) => `
      <button type="button" class="magic-step-dot" data-magic-step="${i}" onclick="goToMagicStep(${i})">
        <span class="magic-step-num">${i + 1}</span>
        <span>${s.short}</span>
      </button>
    `
  ).join("");
}

function updateMagicSourceHighlight(html) {
  const el = document.getElementById("magicSourceCode");
  if (el) el.innerHTML = html;
}

function getUserCodePreviewLine() {
  if (!magicUserCode) return "(nenhum código digitado no editor)";
  const lines = magicUserCode.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return "(vazio)";
  return lines.length > 1 ? `${lines[0]}  (+${lines.length - 1} linha(s))` : lines[0];
}

// --- Gerador Dinâmico de ETAC, Otimização e Pilha a partir da AST do Usuário ---
function generateDynamicEtacFromAst(ast) {
  const instructions = [];
  let tempCounter = 0;
  let labelCounter = 0;

  function genExpr(node) {
    if (!node) return "0";
    if (node.tipo === "NUMERO") return String(node.atributos?.valor ?? "0");
    if (node.tipo === "VARIAVEL") return String(node.atributos?.nome ?? "v");

    if (["ADICAO", "SUBTRACAO", "MULTIPLICACAO", "DIVISAO", "COMPARACAO"].includes(node.tipo)) {
      const a = genExpr(node.filhos?.[0]);
      const b = genExpr(node.filhos?.[1]);
      const op = node.atributos?.operador || "+";
      const t = `t${++tempCounter}`;
      instructions.push({
        kind: "BINOP",
        dest: t,
        a,
        b,
        op,
        text: `${t} = ${a} ${op} ${b}`,
        nodeTipo: node.tipo,
        linha: node.linha || 1
      });
      return t;
    }
    return "0";
  }

  function genStmt(node) {
    if (!node) return;
    if (node.tipo === "PROGRAMA" || node.tipo === "BLOCO") {
      (node.filhos || []).forEach(genStmt);
      return;
    }
    if (node.tipo === "DECLARACAO") {
      const nome = node.atributos?.nome || "x";
      if (node.filhos && node.filhos.length > 0) {
        const val = genExpr(node.filhos[0]);
        instructions.push({
          kind: "ASSIGN",
          dest: nome,
          a: val,
          text: `${nome} = ${val}`,
          nodeTipo: "DECLARACAO",
          linha: node.linha || 1
        });
      } else {
        instructions.push({
          kind: "DECL",
          dest: nome,
          text: `DECL ${nome} (${node.atributos?.tipoDado || "int"})`,
          nodeTipo: "DECLARACAO",
          linha: node.linha || 1
        });
      }
      return;
    }
    if (node.tipo === "ATRIBUICAO") {
      const nome = node.atributos?.nome || "x";
      const val = genExpr(node.filhos?.[0]);
      instructions.push({
        kind: "ASSIGN",
        dest: nome,
        a: val,
        text: `${nome} = ${val}`,
        nodeTipo: "ATRIBUICAO",
        linha: node.linha || 1
      });
      return;
    }
    if (node.tipo === "CONDICIONAL") {
      const cond = genExpr(node.filhos?.[0]);
      const hasElse = (node.filhos || []).length > 2;
      const lElse = hasElse ? `L${++labelCounter}` : null;
      const lEnd = `L${++labelCounter}`;
      instructions.push({
        kind: "IF_FALSE",
        a: cond,
        target: hasElse ? lElse : lEnd,
        text: `IF_FALSE ${cond} GOTO ${hasElse ? lElse : lEnd}`,
        nodeTipo: "CONDICIONAL",
        linha: node.linha || 1
      });
      genStmt(node.filhos?.[1]);
      if (hasElse) {
        instructions.push({ kind: "GOTO", target: lEnd, text: `GOTO ${lEnd}`, nodeTipo: "CONDICIONAL", linha: node.linha || 1 });
        instructions.push({ kind: "LABEL", label: lElse, text: `${lElse}:`, nodeTipo: "CONDICIONAL", linha: node.linha || 1 });
        genStmt(node.filhos?.[2]);
      }
      instructions.push({ kind: "LABEL", label: lEnd, text: `${lEnd}:`, nodeTipo: "CONDICIONAL", linha: node.linha || 1 });
      return;
    }
    if (node.tipo === "LACO") {
      const lStart = `L${++labelCounter}`;
      const lEnd = `L${++labelCounter}`;
      instructions.push({ kind: "LABEL", label: lStart, text: `${lStart}:`, nodeTipo: "LACO", linha: node.linha || 1 });
      const cond = genExpr(node.filhos?.[0]);
      instructions.push({ kind: "IF_FALSE", a: cond, target: lEnd, text: `IF_FALSE ${cond} GOTO ${lEnd}`, nodeTipo: "LACO", linha: node.linha || 1 });
      genStmt(node.filhos?.[1]);
      instructions.push({ kind: "GOTO", target: lStart, text: `GOTO ${lStart}`, nodeTipo: "LACO", linha: node.linha || 1 });
      instructions.push({ kind: "LABEL", label: lEnd, text: `${lEnd}:`, nodeTipo: "LACO", linha: node.linha || 1 });
      return;
    }
    if (node.tipo === "RETORNO") {
      const val = genExpr(node.filhos?.[0]);
      instructions.push({ kind: "RETURN", a: val, text: `RETURN ${val}`, nodeTipo: "RETORNO", linha: node.linha || 1 });
    }
  }

  genStmt(ast);
  return instructions;
}

function optimizeDynamicEtac(rawList) {
  const isNum = (v) => /^\d+(\.\d+)?$/.test(String(v));
  const constTemps = {};
  const annotated = [];

  rawList.forEach((ins) => {
    if (ins.kind === "BINOP") {
      const a = constTemps[ins.a] ?? ins.a;
      const b = constTemps[ins.b] ?? ins.b;
      if (isNum(a) && isNum(b)) {
        const na = Number(a);
        const nb = Number(b);
        let res = null;
        if (ins.op === "+") res = na + nb;
        else if (ins.op === "-") res = na - nb;
        else if (ins.op === "*") res = na * nb;
        else if (ins.op === "/" && nb !== 0) res = Number((na / nb).toFixed(4));
        else if (ins.op === "<") res = na < nb ? "true" : "false";
        else if (ins.op === ">") res = na > nb ? "true" : "false";
        else if (ins.op === "<=") res = na <= nb ? "true" : "false";
        else if (ins.op === ">=") res = na >= nb ? "true" : "false";
        else if (ins.op === "==") res = na === nb ? "true" : "false";
        else if (ins.op === "!=") res = na !== nb ? "true" : "false";

        if (res !== null) {
          const resStr = String(res);
          constTemps[ins.dest] = resStr;
          annotated.push({ ...ins, eliminated: true, optText: ins.text, note: `pré-calculado → ${resStr}` });
          return;
        }
      }
      const changed = a !== ins.a || b !== ins.b;
      annotated.push({
        ...ins,
        eliminated: false,
        optimized: changed,
        optText: `${ins.dest} = ${a} ${ins.op} ${b}`,
        note: changed ? "constante propagada" : "mantida"
      });
      return;
    }

    if (ins.kind === "ASSIGN") {
      const a = constTemps[ins.a] ?? ins.a;
      const changed = a !== ins.a;
      annotated.push({
        ...ins,
        eliminated: false,
        optimized: changed,
        optText: `${ins.dest} = ${a}`,
        note: changed ? "✓ Otimizado" : "atribuição"
      });
      return;
    }

    if (ins.kind === "RETURN") {
      const a = constTemps[ins.a] ?? ins.a;
      const changed = a !== ins.a;
      annotated.push({
        ...ins,
        eliminated: false,
        optimized: changed,
        optText: `RETURN ${a}`,
        note: changed ? "✓ Otimizado" : "retorno"
      });
      return;
    }

    annotated.push({ ...ins, eliminated: false, optimized: false, optText: ins.text, note: "controle de fluxo" });
  });

  const kept = annotated.filter((x) => !x.eliminated);
  return { annotated, kept, reducedCount: rawList.length - kept.length };
}

function buildMiniUserAstElement(node) {
  const li = document.createElement("li");
  const roleClass = getAstNodeRole(node.tipo);
  const sub = formatAstNodeSubtitle(node);
  const anot = node.anotacaoSemantica;
  const etacTag = anot?.tipoEtac
    ? `<span class="vsem-pill vsem-etac-${escapeHtml(anot.tipoEtac)}">${escapeHtml(anot.tipoEtac)}</span>`
    : "";
  const errTag = anot?.erroSem ? `<span class="vsem-pill vsem-err">◆</span>` : "";

  const wrap = document.createElement("div");
  wrap.className = "vtree-node-wrap";
  const card = document.createElement("div");
  card.className = `vtree-card ${roleClass} ${anot?.erroSem ? "has-sem-error" : ""}`.trim();
  card.dataset.magicNodeTipo = node.tipo;
  card.dataset.magicNodeLine = String(node.linha || 1);
  card.innerHTML = `
    <span class="vtree-type">${escapeHtml(node.tipo)}</span>
    ${sub ? `<span class="vtree-sub">${escapeHtml(sub)}</span>` : ""}
    ${etacTag || errTag ? `<div class="vtree-sem-badges">${etacTag}${errTag}</div>` : ""}
  `;
  card.addEventListener("click", () => {
    card.closest(".m-mini-tree")?.querySelectorAll(".vtree-card.selected").forEach((c) => c.classList.remove("selected"));
    card.classList.add("selected");
    const info = document.getElementById("mUserAstInfo");
    if (info) {
      const rule = node.regra_ebnf || "Regra EBNF";
      const tipoTxt = anot?.tipoEtac ? ` | Tipo ETAC: ${anot.tipoEtac}` : "";
      info.textContent = `${node.tipo}${sub ? ` (${sub})` : ""} [L${node.linha || 1}:C${node.coluna || 1}]${tipoTxt} — ${rule}`;
    }
  });
  wrap.appendChild(card);
  li.appendChild(wrap);

  const filhos = Array.isArray(node.filhos) ? node.filhos : [];
  if (filhos.length > 0) {
    const ul = document.createElement("ul");
    filhos.forEach((c) => ul.appendChild(buildMiniUserAstElement(c)));
    li.appendChild(ul);
  }
  return li;
}

function renderMagicStage() {
  clearMagicTimers();
  if (magicStepIndex < 0 || magicStepIndex >= MAGIC_STAGES.length) return;

  const meta = MAGIC_STAGES[magicStepIndex];
  const badge = document.getElementById("magicMacroBadge");
  badge.textContent = meta.macro;
  badge.className = `magic-macro-badge ${meta.macroClass || ""}`.trim();

  document.getElementById("magicStageTitle").textContent = meta.title;
  document.getElementById("magicStepPill").textContent = `Etapa ${magicStepIndex + 1} / ${MAGIC_STAGES.length}`;
  document.getElementById("magicDidacticText").innerHTML = meta.didactic;

  document.getElementById("btnMagicPrev").disabled = magicStepIndex === 0;
  document.getElementById("btnMagicNext").textContent =
    magicStepIndex === MAGIC_STAGES.length - 1 ? "Concluir ✓" : "Próxima fase ▶";

  document.querySelectorAll(".magic-step-dot").forEach((dot) => {
    const i = Number(dot.dataset.magicStep);
    dot.classList.toggle("active", i === magicStepIndex);
    dot.classList.toggle("done", i < magicStepIndex);
  });

  const stage = document.getElementById("magicStage");
  const actions = document.getElementById("magicStageActions");
  stage.innerHTML = "";
  actions.innerHTML = "";

  if (magicSourceMode === "user") {
    updateMagicSourceHighlight(escapeHtml(getUserCodePreviewLine()));
    renderMagicUserModeStage(stage, actions);
    return;
  }

  updateMagicSourceHighlight("int resultado = 10 + 5 * 2;");
  updateMagicMiniSemaphore();

  const renderers = [
    renderMagicStage1Lexical,
    renderMagicStage2Syntax,
    renderMagicStage3Ast,
    renderMagicStage4Semantic,
    renderMagicStage5Etac,
    renderMagicStage6Optimization,
    renderMagicStage7ObjectCode,
    renderMagicStage8ExecutableVsStack
  ];
  renderers[magicStepIndex](stage, actions);
}

// --- MODO MÁGICO COM O CÓDIGO REAL DO USUÁRIO (8 ETAPAS DINÂMICAS) ---
function renderMagicUserModeStage(stage, actions) {
  if (!magicUserCode.trim() || !magicUserData) {
    updateMagicMiniSemaphore();
    stage.innerHTML = `
      <div class="m-user-notice">
        Digite um programa Mini-C no editor atrás (ou selecione um exemplo) para acompanhar o <strong>seu próprio código</strong> passando pelas 8 etapas do compilador.
      </div>
    `;
    actions.innerHTML = `
      <button type="button" class="btn-tool btn-tool-primary btn-animated" onclick="setMagicSourceMode('guided')">
        ✨ Voltar ao Exemplo Guiado
      </button>
    `;
    return;
  }

  const blockReason = getUserCodeBlockReason();
  updateMagicMiniSemaphore(blockReason ? { blockedAt: blockReason } : null);

  const lex = magicUserData.lexico;
  const syn = magicUserData.sintatico;
  const sem = magicUserData.semantico;

  // Etapa 1: Léxica (Tokens reais do usuário)
  if (magicStepIndex === 0) {
    const tokens = (lex.tokens || []).slice(0, 18);
    const hasMore = (lex.tokens || []).length > tokens.length;
    const lexErrHtml = !lex.sucesso
      ? `<div class="m-user-notice notice-lex">✖ Erro Léxico detectado no seu código: ${escapeHtml(lex.erros[0]?.mensagem || "caractere inválido")}. Observe no semáforo acima que as próximas fases foram bloqueadas!</div>`
      : "";

    stage.innerHTML = `
      ${lexErrHtml}
      <div class="m-scan-track">
        <div id="mScanBeam" class="m-scan-beam"></div>
        <span>${escapeHtml(getUserCodePreviewLine())}</span>
      </div>
      <div class="m-token-grid">
        ${tokens
          .map(
            (t, i) => `
            <button type="button" class="m-tok-chip" data-idx="${i}">
              <span class="m-tok-lex type-${escapeHtml(t.tipo)}">${escapeHtml(t.lexema)}</span>
              <span class="m-tok-cat">${escapeHtml(t.tipo)}</span>
            </button>
          `
          )
          .join("")}
      </div>
      <div class="m-info-strip" id="mLexInfo">
        ${lex.tokens.length} token(s) gerados pelo Scanner${hasMore ? " (exibindo os 18 primeiros)" : ""}. Clique em um token para inspecionar.
      </div>
    `;

    const play = () => {
      clearMagicTimers();
      const beam = document.getElementById("mScanBeam");
      const chips = stage.querySelectorAll(".m-tok-chip");
      beam.classList.remove("sweeping");
      chips.forEach((c) => c.classList.remove("revealed", "selected"));
      void beam.offsetWidth;
      beam.classList.add("sweeping");
      chips.forEach((c, idx) => scheduleMagic(() => c.classList.add("revealed"), 140 + idx * 80));
    };

    stage.querySelectorAll(".m-tok-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const t = tokens[Number(chip.dataset.idx)];
        stage.querySelectorAll(".m-tok-chip").forEach((c) => c.classList.remove("selected"));
        chip.classList.add("selected");
        document.getElementById("mLexInfo").innerHTML =
          `Lexema: <strong>${escapeHtml(t.lexema)}</strong> | Categoria: <strong>${escapeHtml(t.tipo)}</strong> (L${t.linha}:C${t.coluna})`;
      });
    });

    actions.innerHTML = `<button type="button" class="btn-tool btn-tool-primary btn-animated" id="btnReplayUserLex">⚡ Disparar Scanner</button>`;
    document.getElementById("btnReplayUserLex").addEventListener("click", play);
    play();
    return;
  }

  // Bloqueio léxico impede fases 2..8
  if (!lex.sucesso) {
    stage.innerHTML = `
      <div class="m-user-notice notice-lex">
        🔒 Esta fase foi <strong>bloqueada</strong> porque o seu código possui erro léxico (${escapeHtml(lex.erros[0]?.mensagem || "")}). Corrija o caractere inválido no editor ou alterne para o Exemplo Guiado.
      </div>
    `;
    return;
  }

  // Etapa 2: Sintática (regras reais do código do usuário)
  if (magicStepIndex === 1) {
    if (!syn.sucesso) {
      const err = syn.erros[0] || {};
      stage.innerHTML = `
        <div class="m-user-notice notice-err">
          <strong>▲ Erro Sintático no seu código (L${err.linha || 1}:C${err.coluna || 1}):</strong><br/>
          ${escapeHtml(err.mensagem || "Erro gramatical encontrado.")}<br/>
          <small>Regra violada: ${escapeHtml(err.regra_ebnf || "EBNF")}</small>
        </div>
        <div class="m-info-strip">Observe no semáforo acima que a AST e a Análise Semântica foram bloqueadas automaticamente.</div>
      `;
      return;
    }

    const stmts = (syn.ast?.filhos || []).slice(0, 6);
    stage.innerHTML = `
      <div class="m-ebnf-rule">Parser validou <strong>${(syn.ast?.filhos || []).length}</strong> instrução(ões) na raiz <strong>PROGRAMA</strong> conforme a gramática EBNF.</div>
      <div class="m-slots-row">
        ${stmts
          .map(
            (st, idx) => `
            <div class="m-slot" data-slot="${idx}">
              <span class="m-slot-label">Instrução #${idx + 1}</span>
              <span class="m-slot-val">${escapeHtml(st.tipo)}</span>
              <span class="m-slot-status">✓ L${st.linha}:C${st.coluna}</span>
            </div>
          `
          )
          .join("")}
      </div>
    `;
    stage.querySelectorAll(".m-slot").forEach((slot, idx) => {
      scheduleMagic(() => slot.classList.add("matched"), 120 + idx * 150);
    });
    return;
  }

  // Bloqueio sintático impede fases 3..8
  if (!syn.sucesso || !syn.ast) {
    stage.innerHTML = `
      <div class="m-user-notice notice-err">
        🔒 Esta fase foi <strong>bloqueada</strong> porque o seu código possui erro sintático. Corrija a gramática no editor para gerar a AST e avançar.
      </div>
    `;
    return;
  }

  // Etapa 3: AST real do usuário com animação Bottom-Up no palco
  if (magicStepIndex === 2) {
    stage.innerHTML = `
      <div class="m-user-tree-scroll">
        <div id="mUserAstTree" class="vtree m-mini-tree"></div>
      </div>
      <div class="m-info-strip" id="mUserAstInfo">Clique em qualquer nó da sua AST ou acione a animação Bottom-Up abaixo.</div>
    `;
    const ul = document.createElement("ul");
    ul.appendChild(buildMiniUserAstElement(syn.ast));
    document.getElementById("mUserAstTree").appendChild(ul);

    const playBottomUp = () => {
      clearMagicTimers();
      const cards = Array.from(stage.querySelectorAll(".vtree-card")).reverse();
      cards.forEach((c) => {
        c.classList.remove("eval-current", "eval-visited", "selected");
        c.querySelector(".vtree-eval-order")?.remove();
      });
      const delay = cards.length > 14 ? 380 : 600;
      cards.forEach((card, idx) => {
        scheduleMagic(() => {
          cards.forEach((c) => {
            if (c.classList.contains("eval-current")) {
              c.classList.remove("eval-current");
              c.classList.add("eval-visited");
            }
          });
          card.classList.add("eval-current");
          const b = document.createElement("span");
          b.className = "vtree-eval-order";
          b.textContent = `${idx + 1}º`;
          card.appendChild(b);
          card.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
          const info = document.getElementById("mUserAstInfo");
          if (info) {
            info.textContent = `Ordem Bottom-Up (${idx + 1}/${cards.length}): ${card.dataset.magicNodeTipo} (Linha ${card.dataset.magicNodeLine})`;
          }
        }, idx * delay);
      });
    };

    actions.innerHTML = `<button type="button" class="btn-tool btn-tool-primary btn-animated" id="btnMagicUserBottomUp">▶ Animar ordem (Bottom-Up)</button>`;
    document.getElementById("btnMagicUserBottomUp").addEventListener("click", playBottomUp);
    return;
  }

  // Etapa 4: Análise Semântica real (Tabela de Símbolos + Erros reais)
  if (magicStepIndex === 3) {
    const simbolos = sem?.tabelaSimbolos || [];
    const erros = sem?.erros || [];

    stage.innerHTML = `
      <div class="m-split-layout">
        <div class="m-side-panel">
          <div class="m-side-title">Tabela de Símbolos do seu código (${simbolos.length})</div>
          <div class="m-etac-list" style="max-height: 190px; overflow-y: auto;">
            ${
              simbolos.length === 0
                ? `<div class="m-node-sub">Nenhuma variável declarada.</div>`
                : simbolos
                    .map(
                      (s) => `
                    <div class="m-sym-card">
                      <div><strong>${escapeHtml(s.nome)}</strong> : ${escapeHtml(s.tipo)} &rarr; <strong>${escapeHtml(s.tipoEtac)}</strong></div>
                      <div class="m-node-sub">Escopo: ${escapeHtml(s.escopo)} (N${s.nivelEscopo ?? 0}) ${s.sombreia ? `• Sombreia ${escapeHtml(s.sombreia)}` : ""}</div>
                    </div>
                  `
                    )
                    .join("")
            }
          </div>
        </div>

        <div class="m-side-panel">
          <div class="m-side-title">Veredito Semântico</div>
          ${
            erros.length === 0
              ? `<div class="m-verdict-badge ok">✓ Sem erros semânticos! Todos os tipos, escopos e declarações do seu código estão válidos.</div>`
              : erros
                  .slice(0, 3)
                  .map(
                    (e) =>
                      `<div class="m-verdict-badge fail">◆ L${e.linha}: ${escapeHtml(e.regra)} — ${escapeHtml(e.explicacao || e.mensagem)}</div>`
                  )
                  .join("")
          }
        </div>
      </div>
    `;
    return;
  }

  // Bloqueio semântico impede fases 5..8
  if (!sem?.sucesso) {
    stage.innerHTML = `
      <div class="m-user-notice notice-err" style="border-color: var(--err-sem-border); background: var(--err-sem-bg); color: var(--err-sem);">
        🔒 Esta fase foi <strong>bloqueada</strong> porque o seu código contém ${sem?.erros?.length || 1} erro(s) semântico(s). Corrija os tipos/escopos no editor ou alterne para o Exemplo Guiado.
      </div>
    `;
    return;
  }

  // Gera ETAC dinâmico a partir da AST real do usuário
  const rawEtac = generateDynamicEtacFromAst(syn.ast);
  const optRes = optimizeDynamicEtac(rawEtac);

  // Etapa 5: ETAC Dinâmico
  if (magicStepIndex === 4) {
    stage.innerHTML = `
      <div class="m-side-panel" style="max-width: 580px; width: 100%; margin: 0 auto;">
        <div class="m-side-title">Código Intermediário ETAC gerado da sua AST (${rawEtac.length} instruções)</div>
        <div class="m-etac-list" style="max-height: 210px; overflow-y: auto;">
          ${
            rawEtac.length === 0
              ? `<div class="m-node-sub">Nenhuma instrução gerada (código vazio ou apenas comentários).</div>`
              : rawEtac
                  .map(
                    (ins, i) => `
                    <div class="m-etac-line" data-u-etac="${i}">
                      <span>${escapeHtml(ins.text)}</span>
                      <span class="m-node-sub">${escapeHtml(ins.nodeTipo)} (L${ins.linha})</span>
                    </div>
                  `
                  )
                  .join("")
          }
        </div>
      </div>
    `;
    stage.querySelectorAll(".m-etac-line").forEach((el, idx) => {
      scheduleMagic(() => el.classList.add("active-line"), 120 + idx * 180);
    });
    return;
  }

  // Etapa 6: Otimização Dinâmica (Constant Folding sobre o ETAC do usuário)
  if (magicStepIndex === 5) {
    magicOptimizedState = false;
    const paintUserOpt = () => {
      const opt = magicOptimizedState;
      const metricText =
        optRes.reducedCount > 0
          ? opt
            ? `${rawEtac.length} instruções → ${optRes.kept.length} instruções (-${Math.round((optRes.reducedCount / Math.max(1, rawEtac.length)) * 100)}%)`
            : `ETAC Bruto: ${rawEtac.length} instruções`
          : `Sem expressões puramente constantes para dobrar (${rawEtac.length} instruções mantidas)`;

      stage.innerHTML = `
        <div class="m-opt-metrics">
          <span class="m-metric-pill ${opt && optRes.reducedCount > 0 ? "good" : ""}">${metricText}</span>
          <span class="m-metric-pill">Técnica: Constant Folding</span>
        </div>
        <div class="m-etac-list" style="max-width: 540px; width: 100%; margin: 0 auto; max-height: 205px; overflow-y: auto;">
          ${optRes.annotated
            .map(
              (ins) => `
              <div class="m-etac-line ${opt && ins.eliminated ? "eliminated" : ""} ${opt && ins.optimized ? "optimized-final" : ""}">
                <span>${escapeHtml(opt ? ins.optText : ins.text)}</span>
                <span class="m-node-sub">${escapeHtml(opt ? ins.note : ins.nodeTipo)}</span>
              </div>
            `
            )
            .join("")}
        </div>
      `;

      actions.innerHTML = `
        <button type="button" class="btn-tool btn-tool-primary btn-animated" id="btnToggleUserOpt">
          ${opt ? "↺ Ver Antes (ETAC bruto)" : "⚡ Aplicar Otimização"}
        </button>
      `;
      document.getElementById("btnToggleUserOpt").addEventListener("click", () => {
        clearMagicTimers();
        magicOptimizedState = !magicOptimizedState;
        paintUserOpt();
      });
    };

    paintUserOpt();
    if (optRes.reducedCount > 0) {
      scheduleMagic(() => {
        magicOptimizedState = true;
        paintUserOpt();
      }, 950);
    }
    return;
  }

  // Etapa 7: Assembly e Programa Objeto gerados a partir do ETAC otimizado do usuário
  if (magicStepIndex === 6) {
    const sample = optRes.kept.slice(0, 3);
    const etacTxt = sample.map((s) => s.optText).join("\n") || "NOP";
    const asmLines = sample.map((s) => {
      if (s.kind === "ASSIGN") return `MOV R1, ${s.optText.split("=")[1].trim()}\nSTORE [${s.dest}], R1`;
      if (s.kind === "BINOP") return `LOAD R1, ${s.a}\nOP(${s.op}) R1, ${s.b}`;
      if (s.kind === "RETURN") return `RET ${s.optText.replace("RETURN ", "")}`;
      return `; ${s.optText}`;
    });

    stage.innerHTML = `
      <div class="m-pipeline-flow">
        <div class="m-pipe-box" id="mp-etac">
          <span class="m-pipe-title">1. Seu ETAC Otimizado</span>
          <div class="m-pipe-code">${escapeHtml(etacTxt)}</div>
          <span class="m-node-sub">Independente da CPU</span>
        </div>
        <div class="m-pipe-arrow">&rarr;</div>
        <div class="m-pipe-box" id="mp-asm">
          <span class="m-pipe-title">2. Assembly (Gerador)</span>
          <div class="m-pipe-code">${escapeHtml(asmLines.join("\n") || "NOP")}</div>
          <span class="m-node-sub">Instruções da arquitetura</span>
        </div>
        <div class="m-pipe-arrow">&rarr;</div>
        <div class="m-pipe-box" id="mp-obj">
          <span class="m-pipe-title">3. Programa Objeto (.o)</span>
          <div class="m-pipe-code">meu_programa.o
01001011 00010100
10110010 00001101</div>
          <span class="m-node-sub">Saída do Montador</span>
        </div>
      </div>
      <div class="m-end-banner">
        <span>🏁 Aqui termina o trabalho do Compilador</span>
        <span>•</span>
        <span>⚠ Pendência: bibliotecas externas e endereços finais ainda não foram ligados</span>
      </div>
    `;
    scheduleMagic(() => document.getElementById("mp-etac")?.classList.add("lit"), 150);
    scheduleMagic(() => document.getElementById("mp-asm")?.classList.add("lit"), 600);
    scheduleMagic(() => document.getElementById("mp-obj")?.classList.add("lit-end"), 1100);
    return;
  }

  // Etapa 8: Executável vs. Máquina de Pilha com a primeira atribuição/declaração do usuário
  const firstAssign = optRes.kept.find((i) => i.kind === "ASSIGN") || optRes.kept[0];
  const targetVar = firstAssign?.dest || "programa";
  const targetVal = firstAssign?.kind === "ASSIGN" ? firstAssign.optText.split("=")[1].trim() : "OK";

  const paintUserFinal = () => {
    clearMagicTimers();
    const isStack = magicFinalPath === "stack";
    const switchHtml = `
      <div class="m-path-switch">
        <button type="button" class="m-path-btn ${!isStack ? "active" : ""}" id="btnPathNative">
          💻 Caminho Nativo (Linker &rarr; .exe)
        </button>
        <button type="button" class="m-path-btn ${isStack ? "active" : ""}" id="btnPathStack">
          📚 Caminho Máquina de Pilha (Stack / CompilaVis)
        </button>
      </div>
    `;

    if (!isStack) {
      stage.innerHTML = `
        ${switchHtml}
        <div class="m-pipeline-flow">
          <div class="m-pipe-box" id="mf-1">
            <span class="m-pipe-title">Ligador (Linker)</span>
            <div class="m-pipe-code">meu_programa.o
+ bibliotecas.lib</div>
            <span class="m-node-sub">Resolve endereços</span>
          </div>
          <div class="m-pipe-arrow">&rarr;</div>
          <div class="m-pipe-box" id="mf-2">
            <span class="m-pipe-title">Executável + Loader</span>
            <div class="m-pipe-code">meu_programa.exe
↓ Carregado na RAM</div>
            <span class="m-node-sub">Pronto para a CPU</span>
          </div>
          <div class="m-pipe-arrow">&rarr;</div>
          <div class="m-pipe-box" id="mf-3">
            <span class="m-pipe-title">Programa Usável</span>
            <div class="m-app-window">
              <div class="m-app-bar">● meu_programa.exe</div>
              <div class="m-app-out">&gt; ${escapeHtml(targetVar)} = ${escapeHtml(targetVal)}</div>
            </div>
            <span class="m-node-sub">Execução concluída!</span>
          </div>
        </div>
      `;
      scheduleMagic(() => document.getElementById("mf-1")?.classList.add("lit"), 150);
      scheduleMagic(() => document.getElementById("mf-2")?.classList.add("lit"), 600);
      scheduleMagic(() => document.getElementById("mf-3")?.classList.add("lit-done"), 1100);
    } else {
      stage.innerHTML = `
        ${switchHtml}
        <div class="m-pipeline-flow">
          <div class="m-pipe-box" id="ms-code">
            <span class="m-pipe-title">Bytecode de Pilha</span>
            <div class="m-pipe-code">1. PUSH ${escapeHtml(targetVal)}</div>
            <div class="m-pipe-code">2. STORE ${escapeHtml(targetVar)}</div>
            <span class="m-node-sub">Gerado do seu código</span>
          </div>
          <div class="m-pipe-arrow">&rarr;</div>
          <div class="m-pipe-box" id="ms-stackbox">
            <span class="m-pipe-title">Pilha (Stack VM)</span>
            <div class="m-stack-visual" id="ms-stack-vis"><span class="m-node-sub">Pilha vazia</span></div>
          </div>
          <div class="m-pipe-arrow">&rarr;</div>
          <div class="m-pipe-box" id="ms-mem">
            <span class="m-pipe-title">Memória da VM</span>
            <div class="m-app-window">
              <div class="m-app-bar">● CompilaVis Stack VM</div>
              <div class="m-app-out" id="ms-mem-out">${escapeHtml(targetVar)} = (aguardando)</div>
            </div>
            <span class="m-node-sub">Execução direta na VM</span>
          </div>
        </div>
      `;
      scheduleMagic(() => {
        document.getElementById("ms-code")?.classList.add("lit");
        document.getElementById("ms-stackbox")?.classList.add("lit");
        const vis = document.getElementById("ms-stack-vis");
        if (vis) vis.innerHTML = `<div class="m-stack-item">${escapeHtml(targetVal)} (topo)</div>`;
      }, 300);
      scheduleMagic(() => {
        const vis = document.getElementById("ms-stack-vis");
        const memOut = document.getElementById("ms-mem-out");
        if (vis) vis.innerHTML = `<span class="m-node-sub">Pilha vazia (desempilhado)</span>`;
        if (memOut) memOut.textContent = `${targetVar} = ${targetVal} ✓`;
        document.getElementById("ms-mem")?.classList.add("lit-done");
      }, 1200);
    }

    document.getElementById("btnPathNative").addEventListener("click", () => {
      magicFinalPath = "native";
      paintUserFinal();
    });
    document.getElementById("btnPathStack").addEventListener("click", () => {
      magicFinalPath = "stack";
      paintUserFinal();
    });
    actions.innerHTML = `<button type="button" class="btn-tool btn-tool-primary btn-animated" id="btnReplayFinal">▶ Executar simulação</button>`;
    document.getElementById("btnReplayFinal").addEventListener("click", paintUserFinal);
  };

  paintUserFinal();
}

// --- FASE 1 (GUIADO): ANÁLISE LÉXICA ---
function renderMagicStage1Lexical(stage, actions) {
  const tokens = [
    { lex: "int", cat: "PALAVRA_RESERVADA", cls: "type-PALAVRA_RESERVADA" },
    { lex: "resultado", cat: "IDENTIFICADOR", cls: "type-IDENTIFICADOR" },
    { lex: "=", cat: "OPERADOR", cls: "type-OPERADOR" },
    { lex: "10", cat: "LITERAL_INTEIRO", cls: "type-LITERAL_INTEIRO" },
    { lex: "+", cat: "OPERADOR", cls: "type-OPERADOR" },
    { lex: "5", cat: "LITERAL_INTEIRO", cls: "type-LITERAL_INTEIRO" },
    { lex: "*", cat: "OPERADOR", cls: "type-OPERADOR" },
    { lex: "2", cat: "LITERAL_INTEIRO", cls: "type-LITERAL_INTEIRO" },
    { lex: ";", cat: "DELIMITADOR", cls: "type-DELIMITADOR" }
  ];

  stage.innerHTML = `
    <div class="m-scan-track">
      <div id="mScanBeam" class="m-scan-beam"></div>
      <span>int<span class="m-space-char">␣</span>resultado<span class="m-space-char">␣</span>=<span class="m-space-char">␣</span>10<span class="m-space-char">␣</span>+<span class="m-space-char">␣</span>5<span class="m-space-char">␣</span>*<span class="m-space-char">␣</span>2;</span>
    </div>
    <div class="m-token-grid" id="mTokGrid">
      ${tokens
        .map(
          (t, i) => `
          <button type="button" class="m-tok-chip" data-idx="${i}">
            <span class="m-tok-lex ${t.cls}">${escapeHtml(t.lex)}</span>
            <span class="m-tok-cat">${t.cat}</span>
          </button>
        `
        )
        .join("")}
    </div>
    <div class="m-info-strip" id="mLexInfo">Clique em qualquer token acima para inspecionar seu par Categoria + Lexema.</div>
  `;

  actions.innerHTML = `<button type="button" class="btn-tool btn-tool-primary btn-animated" id="btnReplayLex">⚡ Disparar Scanner</button>`;

  const playScan = () => {
    clearMagicTimers();
    const beam = document.getElementById("mScanBeam");
    const spaces = stage.querySelectorAll(".m-space-char");
    const chips = stage.querySelectorAll(".m-tok-chip");

    beam.classList.remove("sweeping");
    spaces.forEach((s) => s.classList.remove("evaporated"));
    chips.forEach((c) => c.classList.remove("revealed", "selected"));
    void beam.offsetWidth;

    beam.classList.add("sweeping");
    spaces.forEach((s, idx) => scheduleMagic(() => s.classList.add("evaporated"), 220 + idx * 140));
    chips.forEach((c, idx) => scheduleMagic(() => c.classList.add("revealed"), 180 + idx * 120));
  };

  stage.querySelectorAll(".m-tok-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const idx = Number(chip.dataset.idx);
      const t = tokens[idx];
      stage.querySelectorAll(".m-tok-chip").forEach((c) => c.classList.remove("selected"));
      chip.classList.add("selected");
      document.getElementById("mLexInfo").innerHTML =
        `Token #${idx + 1} &rarr; Lexema: <strong>${escapeHtml(t.lex)}</strong> | Categoria: <strong>${t.cat}</strong>`;
    });
  });

  document.getElementById("btnReplayLex").addEventListener("click", playScan);
  playScan();
}

// --- FASE 2 (GUIADO): ANÁLISE SINTÁTICA + SEMÁFORO DE BLOQUEIO ---
function renderMagicStage2Syntax(stage, actions) {
  magicSyntaxErrorSim = false;

  const paintSyntax = () => {
    clearMagicTimers();
    const isErr = magicSyntaxErrorSim;

    updateMagicMiniSemaphore(isErr ? { blockedAt: "syn" } : null);
    updateMagicSourceHighlight(
      isErr
        ? `int resultado = 10 + 5 * 2 <span class="magic-src-err">[falta ';']</span>`
        : `int resultado = 10 + <span class="magic-src-hl">5 * 2</span>;`
    );

    stage.innerHTML = `
      <div class="m-ebnf-rule">Regra EBNF: <strong>declaracao = tipo IDENTIFICADOR "=" expressao ";" ;</strong></div>
      <div class="m-slots-row">
        <div class="m-slot" data-slot="0"><span class="m-slot-label">tipo</span><span class="m-slot-val">int</span><span class="m-slot-status">✓ Válido</span></div>
        <div class="m-slot" data-slot="1"><span class="m-slot-label">IDENTIFICADOR</span><span class="m-slot-val">resultado</span><span class="m-slot-status">✓ Válido</span></div>
        <div class="m-slot" data-slot="2"><span class="m-slot-label">atribuição</span><span class="m-slot-val">=</span><span class="m-slot-status">✓ Válido</span></div>
        <div class="m-slot" data-slot="3"><span class="m-slot-label">expressao</span><span class="m-slot-val">10 + (5 * 2)</span><span class="m-slot-status">✓ Precedência</span></div>
        <div class="m-slot" data-slot="4"><span class="m-slot-label">delimitador</span><span class="m-slot-val">${isErr ? "EOF" : ";"}</span><span class="m-slot-status">${isErr ? "▲ Esperado ';'" : "✓ Válido"}</span></div>
      </div>
      <div class="m-prec-box">
        ${
          isErr
            ? `<span style="color: var(--err-syn); font-weight: 600;">▲ Erro Sintático simulado: o parser aguardava ';' e bloqueia as fases seguintes (veja os cadeados 🔒 no semáforo acima).</span>`
            : `<span>Precedência reconhecida:</span> <span class="m-prec-pill">1º: 5 * 2</span> <span>&rarr;</span> <span class="m-prec-pill">2º: 10 + (resultado)</span>`
        }
      </div>
    `;

    actions.innerHTML = `
      <button type="button" class="btn-tool ${isErr ? "btn-tool-primary" : ""} btn-animated" id="btnSimSynErr">
        ${isErr ? "✓ Restaurar ';'" : "▲ Simular falta de ';'"}
      </button>
    `;

    document.getElementById("btnSimSynErr").addEventListener("click", () => {
      magicSyntaxErrorSim = !magicSyntaxErrorSim;
      paintSyntax();
    });

    stage.querySelectorAll(".m-slot").forEach((slot, idx) => {
      scheduleMagic(() => {
        if (isErr && idx === 4) slot.classList.add("slot-error");
        else slot.classList.add("matched");
      }, 150 + idx * 170);
    });
  };

  paintSyntax();
}

// --- FASE 3 (GUIADO): CONSTRUÇÃO DA ÁRVORE (AST) ---
function renderMagicStage3Ast(stage, actions) {
  const nodeMeta = {
    decl: {
      ids: ["decl", "add", "n10", "mul", "n5", "n2"],
      src: `<span class="magic-src-hl">int resultado = 10 + 5 * 2;</span>`,
      info: "DECLARACAO (raiz da instrução) — Regra: declaracao = tipo IDENTIFICADOR '=' expressao ';' ;"
    },
    add: {
      ids: ["add", "n10", "mul", "n5", "n2"],
      src: `int resultado = <span class="magic-src-hl">10 + 5 * 2</span>;`,
      info: "ADICAO (+) — Soma 10 com o resultado do ramo filho MULTIPLICACAO (resolvido antes)."
    },
    mul: {
      ids: ["mul", "n5", "n2"],
      src: `int resultado = 10 + <span class="magic-src-hl">5 * 2</span>;`,
      info: "MULTIPLICACAO (*) — Por estar mais funda na AST, é avaliada primeiro (precedência)."
    },
    n10: {
      ids: ["n10"],
      src: `int resultado = <span class="magic-src-hl">10</span> + 5 * 2;`,
      info: "NUMERO (10) — Folha literal inteira à esquerda da adição."
    },
    n5: {
      ids: ["n5"],
      src: `int resultado = 10 + <span class="magic-src-hl">5</span> * 2;`,
      info: "NUMERO (5) — Operando esquerdo da multiplicação."
    },
    n2: {
      ids: ["n2"],
      src: `int resultado = 10 + 5 * <span class="magic-src-hl">2</span>;`,
      info: "NUMERO (2) — Operando direito da multiplicação."
    }
  };

  stage.innerHTML = `
    <div class="m-ast-board">
      <div class="m-ast-level">
        <button type="button" class="m-ast-node" data-nid="decl"><strong>DECLARACAO</strong><span class="m-node-sub">int resultado</span></button>
      </div>
      <div class="m-ast-connector">│</div>
      <div class="m-ast-level">
        <button type="button" class="m-ast-node" data-nid="add"><strong>ADICAO (+)</strong><span class="m-node-sub">expr_soma</span></button>
      </div>
      <div class="m-ast-connector">╱ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ╲</div>
      <div class="m-ast-level">
        <div class="m-ast-branch">
          <button type="button" class="m-ast-node" data-nid="n10"><strong>NUMERO</strong><span class="m-node-sub">10</span></button>
        </div>
        <div class="m-ast-branch">
          <button type="button" class="m-ast-node" data-nid="mul"><strong>MULTIPLICACAO (*)</strong><span class="m-node-sub">expr_mult</span></button>
          <div class="m-ast-connector">╱ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ╲</div>
          <div class="m-ast-level">
            <button type="button" class="m-ast-node" data-nid="n5"><strong>NUMERO</strong><span class="m-node-sub">5</span></button>
            <button type="button" class="m-ast-node" data-nid="n2"><strong>NUMERO</strong><span class="m-node-sub">2</span></button>
          </div>
        </div>
      </div>
    </div>
    <div class="m-info-strip" id="mAstInfo">Clique em qualquer nó da árvore para iluminar seu ramo e destacar o código correspondente.</div>
  `;

  const selectNode = (nid) => {
    const data = nodeMeta[nid];
    if (!data) return;
    stage.querySelectorAll(".m-ast-node").forEach((el) => {
      el.classList.toggle("active-node", data.ids.includes(el.dataset.nid));
    });
    updateMagicSourceHighlight(data.src);
    document.getElementById("mAstInfo").textContent = data.info;
  };

  stage.querySelectorAll(".m-ast-node").forEach((btn) => {
    btn.addEventListener("click", () => selectNode(btn.dataset.nid));
  });

  actions.innerHTML = `<button type="button" class="btn-tool btn-tool-primary btn-animated" id="btnFocusMul">🔎 Destacar precedência (5 * 2)</button>`;
  document.getElementById("btnFocusMul").addEventListener("click", () => selectNode("mul"));

  scheduleMagic(() => selectNode("mul"), 350);
}

// --- FASE 4 (GUIADO): ANÁLISE SEMÂNTICA + SEMÁFORO DE BLOQUEIO ---
function renderMagicStage4Semantic(stage, actions) {
  magicSemanticErrorSim = false;

  const paintSemantic = () => {
    clearMagicTimers();
    const isErr = magicSemanticErrorSim;
    const val5 = isErr ? "5.5" : "5";
    const type5 = isErr ? "float" : "int";
    const resExprType = isErr ? "float" : "int";

    updateMagicMiniSemaphore(isErr ? { blockedAt: "sem" } : null);
    updateMagicSourceHighlight(
      isErr
        ? `int resultado = 10 + <span class="magic-src-err">5.5</span> * 2;`
        : `int resultado = 10 + 5 * 2;`
    );

    stage.innerHTML = `
      <div class="m-split-layout">
        <div class="m-ast-board">
          <div class="m-ast-node" id="ms-decl">
            <strong>DECLARACAO (resultado: int)</strong>
            <span class="m-node-type-tag" id="mst-decl">verificando...</span>
          </div>
          <div class="m-ast-connector">▲</div>
          <div class="m-ast-node" id="ms-add">
            <strong>ADICAO (+)</strong>
            <span class="m-node-type-tag ${isErr ? "tag-float" : ""}" id="mst-add">...</span>
          </div>
          <div class="m-ast-connector">╱ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ╲</div>
          <div class="m-ast-level">
            <div class="m-ast-node" id="ms-n10">
              <strong>10</strong>
              <span class="m-node-type-tag">int</span>
            </div>
            <div class="m-ast-branch">
              <div class="m-ast-node" id="ms-mul">
                <strong>MULTIPLICACAO (*)</strong>
                <span class="m-node-type-tag ${isErr ? "tag-float" : ""}" id="mst-mul">...</span>
              </div>
              <div class="m-ast-connector">╱ &nbsp;&nbsp; ╲</div>
              <div class="m-ast-level">
                <div class="m-ast-node" id="ms-n5">
                  <strong>${val5}</strong>
                  <span class="m-node-type-tag ${isErr ? "tag-float" : ""}">${type5}</span>
                </div>
                <div class="m-ast-node" id="ms-n2">
                  <strong>2</strong>
                  <span class="m-node-type-tag">int</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="m-side-panel">
          <div class="m-side-title">Tabela de Símbolos (Escopo global)</div>
          <div class="m-sym-card">
            <div><strong>Nome:</strong> resultado</div>
            <div><strong>Tipo Mini-C:</strong> int &rarr; <strong>ETAC:</strong> i32</div>
            <div><strong>Escopo:</strong> global (nível 0)</div>
            <div><strong>Estado:</strong> Inicializada</div>
          </div>
          <div class="m-verdict-badge ${isErr ? "fail" : "ok"}" id="mSemVerdict">
            Subindo verificação de tipos das folhas até a raiz...
          </div>
        </div>
      </div>
    `;

    actions.innerHTML = `
      <button type="button" class="btn-tool ${isErr ? "btn-tool-primary" : ""} btn-animated" id="btnSimSemErr">
        ${isErr ? "✓ Restaurar '5' (int)" : "◆ Simular erro de tipo (trocar 5 por 5.5)"}
      </button>
    `;

    document.getElementById("btnSimSemErr").addEventListener("click", () => {
      magicSemanticErrorSim = !magicSemanticErrorSim;
      paintSemantic();
    });

    scheduleMagic(() => {
      document.getElementById("ms-n5")?.classList.add("sem-pulse");
      document.getElementById("ms-n2")?.classList.add("sem-pulse");
    }, 220);

    scheduleMagic(() => {
      const mul = document.getElementById("ms-mul");
      const tag = document.getElementById("mst-mul");
      if (mul && tag) {
        mul.classList.add("sem-pulse");
        tag.textContent = resExprType;
      }
      document.getElementById("ms-n10")?.classList.add("sem-pulse");
    }, 650);

    scheduleMagic(() => {
      const add = document.getElementById("ms-add");
      const tag = document.getElementById("mst-add");
      if (add && tag) {
        add.classList.add("sem-pulse");
        tag.textContent = resExprType;
      }
    }, 1080);

    scheduleMagic(() => {
      const decl = document.getElementById("ms-decl");
      const tag = document.getElementById("mst-decl");
      const verdict = document.getElementById("mSemVerdict");
      if (!decl || !tag || !verdict) return;

      if (isErr) {
        decl.classList.add("sem-fail");
        tag.textContent = "float → int ✖";
        tag.classList.add("tag-float");
        verdict.textContent =
          "◆ Erro Semântico: a expressão resultou em 'float' (f64), mas 'resultado' é 'int' (i32). Observe o bloqueio (🔒) das fases seguintes no semáforo.";
      } else {
        decl.classList.add("sem-ok");
        tag.textContent = "int === int ✓";
        verdict.textContent =
          "✓ Tipos compatíveis! A expressão gera 'int' (i32) e 'resultado' é registrado com sucesso no escopo global.";
      }
    }, 1520);
  };

  paintSemantic();
}

// --- FASE 5 (GUIADO): CÓDIGO INTERMEDIÁRIO (ETAC) ---
function renderMagicStage5Etac(stage, actions) {
  const etacSteps = [
    { id: "t1", code: "t1 = 5 * 2", nodes: ["e-mul", "e-n5", "e-n2"], desc: "1º passo: calcula a subárvore mais profunda (5 * 2) no temporário t1." },
    { id: "t2", code: "t2 = 10 + t1", nodes: ["e-add", "e-n10", "e-mul"], desc: "2º passo: soma 10 com o valor guardado em t1 e armazena em t2." },
    { id: "res", code: "resultado = t2", nodes: ["e-decl", "e-add"], desc: "3º passo: grava o valor final de t2 na variável resultado." }
  ];

  stage.innerHTML = `
    <div class="m-split-layout">
      <div class="m-ast-board">
        <div class="m-ast-node" data-enid="e-decl"><strong>DECLARACAO</strong><span class="m-node-sub">resultado</span></div>
        <div class="m-ast-connector">│</div>
        <div class="m-ast-node" data-enid="e-add"><strong>ADICAO (+)</strong></div>
        <div class="m-ast-connector">╱ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ╲</div>
        <div class="m-ast-level">
          <div class="m-ast-node" data-enid="e-n10"><strong>10</strong></div>
          <div class="m-ast-branch">
            <div class="m-ast-node" data-enid="e-mul"><strong>MULTIPLICACAO (*)</strong></div>
            <div class="m-ast-connector">╱ &nbsp; ╲</div>
            <div class="m-ast-level">
              <div class="m-ast-node" data-enid="e-n5"><strong>5</strong></div>
              <div class="m-ast-node" data-enid="e-n2"><strong>2</strong></div>
            </div>
          </div>
        </div>
      </div>

      <div class="m-side-panel">
        <div class="m-side-title">Instruções ETAC (clique em uma linha)</div>
        <div class="m-etac-list">
          ${etacSteps
            .map(
              (s, idx) => `
              <button type="button" class="m-etac-line" data-etac-idx="${idx}">
                <span>${s.code}</span>
                <span class="m-node-sub">passo ${idx + 1}</span>
              </button>
            `
            )
            .join("")}
        </div>
        <div class="m-info-strip" id="mEtacInfo">Clique em uma instrução ETAC para ver qual subárvore a originou.</div>
      </div>
    </div>
  `;

  const highlightEtac = (idx) => {
    const item = etacSteps[idx];
    if (!item) return;
    stage.querySelectorAll(".m-etac-line").forEach((el) => {
      el.classList.toggle("active-line", Number(el.dataset.etacIdx) === idx);
    });
    stage.querySelectorAll(".m-ast-node").forEach((n) => {
      n.classList.toggle("active-node", item.nodes.includes(n.dataset.enid));
    });
    document.getElementById("mEtacInfo").textContent = item.desc;
  };

  stage.querySelectorAll(".m-etac-line").forEach((btn) => {
    btn.addEventListener("click", () => highlightEtac(Number(btn.dataset.etacIdx)));
  });

  const playSeq = () => {
    clearMagicTimers();
    [0, 1, 2].forEach((idx) => scheduleMagic(() => highlightEtac(idx), 220 + idx * 850));
  };

  actions.innerHTML = `<button type="button" class="btn-tool btn-tool-primary btn-animated" id="btnReplayEtac">▶ Linearizar novamente</button>`;
  document.getElementById("btnReplayEtac").addEventListener("click", playSeq);
  playSeq();
}

// --- FASE 6 (GUIADO): OTIMIZAÇÃO DE CÓDIGO ---
function renderMagicStage6Optimization(stage, actions) {
  magicOptimizedState = false;

  const paintOpt = () => {
    const opt = magicOptimizedState;

    stage.innerHTML = `
      <div class="m-opt-metrics">
        <span class="m-metric-pill ${opt ? "good" : ""}">
          ${opt ? "3 instruções → 1 instrução (-66%)" : "ETAC Bruto: 3 instruções"}
        </span>
        <span class="m-metric-pill">Técnica: Constant Folding</span>
      </div>

      <div class="m-etac-list" style="max-width: 500px; width: 100%; margin: 0 auto;">
        <div class="m-etac-line ${opt ? "eliminated" : ""}">
          <span>t1 = 5 * 2</span>
          <span class="m-node-sub">${opt ? "pré-calculado → 10" : "operação constante"}</span>
        </div>
        <div class="m-etac-line ${opt ? "eliminated" : ""}">
          <span>t2 = 10 + t1</span>
          <span class="m-node-sub">${opt ? "pré-calculado → 20" : "usa t1"}</span>
        </div>
        <div class="m-etac-line ${opt ? "optimized-final" : ""}">
          <span>${opt ? "resultado = 20" : "resultado = t2"}</span>
          <span class="m-node-sub">${opt ? "✓ Otimizado" : "atribuição final"}</span>
        </div>
      </div>
    `;

    actions.innerHTML = `
      <button type="button" class="btn-tool btn-tool-primary btn-animated" id="btnToggleOpt">
        ${opt ? "↺ Ver Antes (ETAC bruto)" : "⚡ Aplicar Otimização"}
      </button>
    `;

    document.getElementById("btnToggleOpt").addEventListener("click", () => {
      clearMagicTimers();
      magicOptimizedState = !magicOptimizedState;
      paintOpt();
    });
  };

  paintOpt();
  scheduleMagic(() => {
    magicOptimizedState = true;
    paintOpt();
  }, 1100);
}

// --- FASE 7 (GUIADO): GERAÇÃO DE CÓDIGO E PROGRAMA OBJETO ---
function renderMagicStage7ObjectCode(stage, actions) {
  stage.innerHTML = `
    <div class="m-pipeline-flow">
      <div class="m-pipe-box" id="mp-etac">
        <span class="m-pipe-title">1. ETAC Otimizado</span>
        <div class="m-pipe-code">resultado = 20</div>
        <span class="m-node-sub">Independente da CPU</span>
      </div>

      <div class="m-pipe-arrow">&rarr;</div>

      <div class="m-pipe-box" id="mp-asm">
        <span class="m-pipe-title">2. Assembly (Gerador)</span>
        <div class="m-pipe-code">MOV R1, 20
STORE [resultado], R1</div>
        <span class="m-node-sub">Instruções da arquitetura</span>
      </div>

      <div class="m-pipe-arrow">&rarr;</div>

      <div class="m-pipe-box" id="mp-obj">
        <span class="m-pipe-title">3. Programa Objeto (.o)</span>
        <div class="m-pipe-code">programa.o
01001011 00010100
10110010 00000001</div>
        <span class="m-node-sub">Saída do Montador (Assembler)</span>
      </div>
    </div>

    <div class="m-end-banner">
      <span>🏁 Aqui termina o trabalho do Compilador</span>
      <span>•</span>
      <span>⚠ Pendência: bibliotecas externas e endereços finais ainda não foram ligados</span>
    </div>
  `;

  const playAssembly = () => {
    clearMagicTimers();
    ["mp-etac", "mp-asm", "mp-obj"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove("lit", "lit-end");
    });

    scheduleMagic(() => document.getElementById("mp-etac")?.classList.add("lit"), 150);
    scheduleMagic(() => document.getElementById("mp-asm")?.classList.add("lit"), 650);
    scheduleMagic(() => document.getElementById("mp-obj")?.classList.add("lit-end"), 1200);
  };

  actions.innerHTML = `<button type="button" class="btn-tool btn-tool-primary btn-animated" id="btnReplayObj">▶ Montar Programa Objeto</button>`;
  document.getElementById("btnReplayObj").addEventListener("click", playAssembly);
  playAssembly();
}

// --- FASE 8 (GUIADO): LINKER / EXECUTÁVEL VS. MÁQUINA DE PILHA (STACK) ---
function renderMagicStage8ExecutableVsStack(stage, actions) {
  const paintFinal = () => {
    clearMagicTimers();
    const isStack = magicFinalPath === "stack";

    const switchHtml = `
      <div class="m-path-switch">
        <button type="button" class="m-path-btn ${!isStack ? "active" : ""}" id="btnPathNative">
          💻 Caminho Nativo (Linker &rarr; .exe)
        </button>
        <button type="button" class="m-path-btn ${isStack ? "active" : ""}" id="btnPathStack">
          📚 Caminho Máquina de Pilha (Stack / CompilaVis)
        </button>
      </div>
    `;

    if (!isStack) {
      stage.innerHTML = `
        ${switchHtml}
        <div class="m-pipeline-flow">
          <div class="m-pipe-box" id="mf-1">
            <span class="m-pipe-title">Ligador (Linker)</span>
            <div class="m-pipe-code">programa.o
+ bibliotecas.lib</div>
            <span class="m-node-sub">Resolve endereços externos</span>
          </div>

          <div class="m-pipe-arrow">&rarr;</div>

          <div class="m-pipe-box" id="mf-2">
            <span class="m-pipe-title">Executável + Loader</span>
            <div class="m-pipe-code">programa.exe
↓ Carregado na RAM</div>
            <span class="m-node-sub">Pronto para a CPU</span>
          </div>

          <div class="m-pipe-arrow">&rarr;</div>

          <div class="m-pipe-box" id="mf-3">
            <span class="m-pipe-title">Programa Usável</span>
            <div class="m-app-window">
              <div class="m-app-bar">● programa.exe (rodando)</div>
              <div class="m-app-out">&gt; resultado = 20</div>
            </div>
            <span class="m-node-sub">Execução concluída!</span>
          </div>
        </div>
      `;

      scheduleMagic(() => document.getElementById("mf-1")?.classList.add("lit"), 150);
      scheduleMagic(() => document.getElementById("mf-2")?.classList.add("lit"), 650);
      scheduleMagic(() => document.getElementById("mf-3")?.classList.add("lit-done"), 1150);
    } else {
      stage.innerHTML = `
        ${switchHtml}
        <div class="m-pipeline-flow">
          <div class="m-pipe-box" id="ms-code">
            <span class="m-pipe-title">Bytecode de Pilha</span>
            <div class="m-pipe-code">1. PUSH 20</div>
            <div class="m-pipe-code">2. STORE resultado</div>
            <span class="m-node-sub">Dispensa .exe nativo</span>
          </div>

          <div class="m-pipe-arrow">&rarr;</div>

          <div class="m-pipe-box" id="ms-stackbox">
            <span class="m-pipe-title">Pilha (Stack VM)</span>
            <div class="m-stack-visual" id="ms-stack-vis">
              <span class="m-node-sub">Pilha vazia</span>
            </div>
          </div>

          <div class="m-pipe-arrow">&rarr;</div>

          <div class="m-pipe-box" id="ms-mem">
            <span class="m-pipe-title">Memória da VM</span>
            <div class="m-app-window">
              <div class="m-app-bar">● CompilaVis Stack VM</div>
              <div class="m-app-out" id="ms-mem-out">resultado = (aguardando)</div>
            </div>
            <span class="m-node-sub">Execução direta na VM</span>
          </div>
        </div>
      `;

      scheduleMagic(() => {
        document.getElementById("ms-code")?.classList.add("lit");
        document.getElementById("ms-stackbox")?.classList.add("lit");
        const vis = document.getElementById("ms-stack-vis");
        if (vis) vis.innerHTML = `<div class="m-stack-item">20 (topo)</div>`;
      }, 300);

      scheduleMagic(() => {
        const vis = document.getElementById("ms-stack-vis");
        const memOut = document.getElementById("ms-mem-out");
        if (vis) vis.innerHTML = `<span class="m-node-sub">Pilha vazia (desempilhado)</span>`;
        if (memOut) memOut.textContent = "resultado = 20 ✓";
        document.getElementById("ms-mem")?.classList.add("lit-done");
      }, 1250);
    }

    document.getElementById("btnPathNative").addEventListener("click", () => {
      magicFinalPath = "native";
      paintFinal();
    });
    document.getElementById("btnPathStack").addEventListener("click", () => {
      magicFinalPath = "stack";
      paintFinal();
    });

    actions.innerHTML = `<button type="button" class="btn-tool btn-tool-primary btn-animated" id="btnReplayFinal">▶ Executar simulação</button>`;
    document.getElementById("btnReplayFinal").addEventListener("click", paintFinal);
  };

  paintFinal();
}