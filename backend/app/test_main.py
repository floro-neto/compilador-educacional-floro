from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_hello_endpoint():
    """Testa se o endpoint básico de status continua operando (Regressão)"""
    response = client.get("/api/hello")
    assert response.status_code == 200
    assert "message" in response.json()

def test_analyze_valid_code():
    """Testa o envio de um código válido (Integração)"""
    payload = {"codigo": "int numero = 10;"}
    response = client.post("/api/analyze", json=payload)
    
    assert response.status_code == 200
    data = response.json()
    assert data["recebido"] is True
    assert data["mensagem"] == "Código recebido com sucesso."
    assert data["linhas_identificadas"] == 1

def test_analyze_empty_code():
    """Testa a validação de código vazio (Validação)"""
    payload = {"codigo": ""}
    response = client.post("/api/analyze", json=payload)
    
    assert response.status_code == 400
    assert "Informe um código-fonte" in response.json()["detail"]

def test_analyze_spaces_only():
    """Testa a validação de código contendo apenas espaços/quebras (Validação)"""
    payload = {"codigo": "   \n   \t  "}
    response = client.post("/api/analyze", json=payload)
    
    assert response.status_code == 400
    assert "Informe um código-fonte" in response.json()["detail"]

def test_analyze_invalid_payload():
    """Testa formato JSON incorreto no contrato (Integração de Erro)"""
    payload = {"outro_campo": "int a = 1;"}
    response = client.post("/api/analyze", json=payload)
    
    # 422 é o padrão do FastAPI para Unprocessable Entity (erro de validação do Pydantic)
    assert response.status_code == 422