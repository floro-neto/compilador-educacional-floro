const examples = {
  empty: "",
  ex1: "// Exemplo 1: Múltiplas Declarações (AST Completa)\nint base = 10;\nfloat altura = 5.5;\ni32 contador = 0;",
  ex2: "// Exemplo 2: Atribuições Diretas\nvalor = 100;\nresultado = 5;",
  ex3: "// Exemplo 3: Erros Léxicos Misturados\nint @tamanho = 50;\nfloat peso! = 20.5;",
  ex4: "// Exemplo 4: Erros Sintáticos (Faltam delimitadores)\nint numero = 10\ni32 limite = 50\n"
};

function loadExample() {
  document.getElementById("codeInput").value = examples[document.getElementById("exampleSelect").value];
  hideResults();
}

function toggleTutorial() {
  document.getElementById("tutorialBox").classList.toggle("hidden");
}

function hideResults() {
  document.getElementById("tokenSection").classList.add("hidden");
  document.getElementById("astSection").classList.add("hidden");
  document.getElementById("errorSection").classList.add("hidden");
  document.getElementById("tokenTableBody").innerHTML = "";
  document.getElementById("errorConsole").innerHTML = "";
  document.getElementById("astContainer").innerHTML = "";
}

async function checkStatus() {
  try {
    const res = await fetch('http://localhost:8000/api/hello');
    if (res.ok) {
      document.getElementById('statusIndicator').className = 'status-indicator connected';
      document.getElementById('statusText').textContent = 'Compilador Online';
    }
  } catch (e) {
    document.getElementById('statusIndicator').className = 'status-indicator error';
    document.getElementById('statusText').textContent = 'Backend Offline';
  }
}

async function analyzeCode() {
  console.log("Botão clicado! Iniciando compilação...");
  hideResults();
  
  const code = document.getElementById("codeInput").value;
  if (!code.trim()) { 
      alert("Informe um código-fonte válido."); 
      return; 
  }

  try {
    console.log("Enviando código para o backend:", code);
    const response = await fetch('http://localhost:8000/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codigo: code })
    });
    
    console.log("Status da resposta HTTP:", response.status);
    const data = await response.json();
    console.log("JSON recebido do backend:", data);

    const errBox = document.getElementById("errorConsole");

    // Processa Erros Léxicos
    if (data.lexico && !data.lexico.sucesso && data.lexico.erros && data.lexico.erros.length > 0) {
      data.lexico.erros.forEach(err => {
        const div = document.createElement("div");
        div.className = "error-item";
        div.textContent = `▶ Erro Léxico (L${err.linha}:C${err.coluna}): ${err.mensagem}`;
        errBox.appendChild(div);
      });
      document.getElementById("errorSection").classList.remove("hidden");
    }

    // Processa Erros Sintáticos
    if (data.sintatico && !data.sintatico.sucesso && data.sintatico.erros && data.sintatico.erros.length > 0) {
      data.sintatico.erros.forEach(err => {
        const div = document.createElement("div");
        div.className = "error-item";
        div.textContent = `▶ Erro Sintático (L${err.linha}:C${err.coluna}): ${err.mensagem}`;
        errBox.appendChild(div);
      });
      document.getElementById("errorSection").classList.remove("hidden");
    }

    // Renderiza a AST
    if (data.sintatico && data.sintatico.sucesso && data.sintatico.ast) {
      const astContainer = document.getElementById("astContainer");
      astContainer.appendChild(renderAST(data.sintatico.ast));
      document.getElementById("astSection").classList.remove("hidden");
    }

    // Processa os Tokens
    if (data.lexico && data.lexico.tokens && data.lexico.tokens.length > 0) {
      document.getElementById("tokenSection").classList.remove("hidden");
      document.getElementById("tokenCount").textContent = `${data.lexico.tokens.length} Tokens`;
      const tbody = document.getElementById("tokenTableBody");
      
      const stepByStep = document.getElementById("stepByStepCheck").checked;
      if (stepByStep) {
        let i = 0;
        const interval = setInterval(() => {
          if (i >= data.lexico.tokens.length) { clearInterval(interval); return; }
          tbody.appendChild(createTokenRow(data.lexico.tokens[i]));
          i++;
        }, 100);
      } else {
        data.lexico.tokens.forEach(t => tbody.appendChild(createTokenRow(t)));
      }
    }
    console.log("Renderização concluída.");

  } catch (error) {
    console.error("Erro fatal no Javascript:", error);
    alert("Falha de comunicação com o servidor. Verifique o console (F12).");
  }
}

function renderAST(node) {
  const li = document.createElement("li");
  
  let content = `<span class="ast-type">${node.tipo}</span>`;
  if (node.atributos) {
    const attrs = Object.entries(node.atributos).map(([k, v]) => `${k}: ${v}`).join(", ");
    content += `<span class="ast-attr">(${attrs})</span>`;
  }
  li.innerHTML = content;

  if (node.filhos && node.filhos.length > 0) {
    const ul = document.createElement("ul");
    node.filhos.forEach(filho => {
      ul.appendChild(renderAST(filho));
    });
    li.appendChild(ul);
  }
  return li;
}

function createTokenRow(token) {
  const tr = document.createElement("tr");
  tr.className = "token-row";
  tr.innerHTML = `
    <td>${token.linha}</td>
    <td>${token.coluna}</td>
    <td><span class="type-${token.tipo}">${token.tipo}</span></td>
    <td>${token.lexema}</td>
  `;
  return tr;
}

window.addEventListener('DOMContentLoaded', checkStatus);