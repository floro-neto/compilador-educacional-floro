// Dicionário de exemplos alinhados com ETAC (i32, f64) e o artigo
const examples = {
  empty: "",
  ex1: "// Declaração de variáveis e inferência de tipos (i32, f64)\nint contador = 0;\nfloat taxa = 3.14;",
  ex2: "// Operações aritméticas básicas no modelo de três endereços\nint a = 10;\nint b = 5;\nint resultado = a + b * 2;",
  ex3: "// Estrutura condicional simulando controle de fluxo em pilha\nint limite = 100;\nif (limite > 50) {\n    limite = limite - 10;\n}"
};

// Função de carregar exemplo no editor
function loadExample() {
  const select = document.getElementById("exampleSelect");
  const codeInput = document.getElementById("codeInput");
  codeInput.value = examples[select.value];
  document.getElementById("outputConsole").textContent = "Aguardando envio...";
  document.getElementById("outputConsole").className = "";
}

// Ping inicial de status para ver se o backend ligou
async function checkStatus() {
  const indicator = document.getElementById('statusIndicator');
  const text = document.getElementById('statusText');
  try {
    const res = await fetch('http://localhost:8000/api/hello');
    if (res.ok) {
      indicator.className = 'status-indicator connected';
      text.textContent = 'Backend Online';
    }
  } catch (e) {
    indicator.className = 'status-indicator error';
    text.textContent = 'Backend Offline';
  }
}

// Função para enviar o código ao Backend via JSON
async function analyzeCode() {
  const code = document.getElementById("codeInput").value;
  const consoleOut = document.getElementById("outputConsole");
  
  // Validação puramente no frontend: Vazio ou só espaços
  if (!code.trim()) {
    consoleOut.textContent = "Erro de Validação: Informe um código-fonte antes de solicitar a análise.";
    consoleOut.className = "output-error";
    return;
  }

  consoleOut.textContent = "Enviando código ao compilador...";
  consoleOut.className = "";

  try {
    const response = await fetch('http://localhost:8000/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codigo: code }) // Contrato de dados
    });

    const data = await response.json();

    // Trata erro de requisição mal formatada (ex: validação do backend)
    if (!response.ok) {
      throw new Error(data.detail || "Erro desconhecido retornado pelo servidor.");
    }

    // Sucesso
    consoleOut.textContent = JSON.stringify(data, null, 2);
    
  } catch (error) {
    // Falhas de comunicação ou erros mapeados
    consoleOut.className = "output-error";
    if (error.message === "Failed to fetch") {
      consoleOut.textContent = "Falha Crítica: Não foi possível comunicar com o servidor. Verifique a conexão e tente novamente.";
    } else {
      consoleOut.textContent = `Falha na requisição: ${error.message}`;
    }
  }
}

window.addEventListener('DOMContentLoaded', checkStatus);