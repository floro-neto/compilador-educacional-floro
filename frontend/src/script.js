const examples = {
  empty: "",
  ex1: "// Declaração de variáveis\nint contador = 0;\nf64 taxa = 3.14;",
  ex2: "// Operações e laços\nwhile (contador < 10) {\n    contador = contador + 1;\n}",
  ex3: "// Código com Erro Léxico (@, #)\nint limite = 100;\nif (limite > 50) {\n    @limite = limite # 10;\n}"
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
  document.getElementById("errorSection").classList.add("hidden");
  document.getElementById("tokenTableBody").innerHTML = "";
  document.getElementById("errorConsole").innerHTML = "";
}

async function checkStatus() {
  try {
    const res = await fetch('http://localhost:8000/api/hello');
    if (res.ok) {
      document.getElementById('statusIndicator').className = 'status-indicator connected';
      document.getElementById('statusText').textContent = 'Scanner Online';
    }
  } catch (e) {
    document.getElementById('statusIndicator').className = 'status-indicator error';
    document.getElementById('statusText').textContent = 'Backend Offline';
  }
}

async function analyzeCode() {
  hideResults();
  const code = document.getElementById("codeInput").value;
  if (!code.trim()) {
    alert("Informe um código-fonte antes de solicitar a análise.");
    return;
  }

  try {
    const response = await fetch('http://localhost:8000/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codigo: code })
    });
    const data = await response.json();

    // 1. Processa os Erros Léxicos
    if (data.erros && data.erros.length > 0) {
      const errBox = document.getElementById("errorConsole");
      data.erros.forEach(err => {
        const div = document.createElement("div");
        div.className = "error-item";
        div.textContent = `▶ Erro na linha ${err.linha}, coluna ${err.coluna}: ${err.mensagem}`;
        errBox.appendChild(div);
      });
      document.getElementById("errorSection").classList.remove("hidden");
    }

    // 2. Processa os Tokens
    if (data.tokens && data.tokens.length > 0) {
      document.getElementById("tokenSection").classList.remove("hidden");
      document.getElementById("tokenCount").textContent = `${data.tokens.length} Tokens`;
      
      const tbody = document.getElementById("tokenTableBody");
      const stepByStep = document.getElementById("stepByStepCheck").checked;

      if (stepByStep) {
        // Diferencial: Animação Passo a Passo Didática
        let i = 0;
        const interval = setInterval(() => {
          if (i >= data.tokens.length) {
            clearInterval(interval);
            return;
          }
          tbody.appendChild(createTokenRow(data.tokens[i]));
          i++;
        }, 100); // 100ms por token
      } else {
        // Renderiza tudo de uma vez
        data.tokens.forEach(t => tbody.appendChild(createTokenRow(t)));
      }
    }
  } catch (error) {
    alert("Falha de comunicação com o servidor.");
  }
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