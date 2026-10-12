async function fetchHelloMessage() {
  const statusIndicator = document.getElementById('statusIndicator');
  const statusText = document.getElementById('statusText');
  const helloMessage = document.getElementById('helloMessage');
  const detailsMessage = document.getElementById('detailsMessage');

  statusIndicator.className = 'status-indicator';
  statusText.textContent = 'Consultando backend...';

  try {
    const response = await fetch('http://localhost:8000/api/hello');
    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status}`);
    }

    const data = await response.json();

    helloMessage.textContent = data.message;
    detailsMessage.textContent = `${data.module} — ${data.status}`;
    statusIndicator.className = 'status-indicator connected';
    statusText.textContent = 'Backend online (Porta 8000)';
  } catch (error) {
    console.error('Falha ao comunicar com o backend:', error);
    helloMessage.textContent = 'Erro de Conexão';
    detailsMessage.textContent = 'Não foi possível se comunicar com o serviço FastAPI.';
    statusIndicator.className = 'status-indicator error';
    statusText.textContent = 'Backend offline ou inacessível';
  }
}

// Executa automaticamente ao carregar a página
window.addEventListener('DOMContentLoaded', fetchHelloMessage);