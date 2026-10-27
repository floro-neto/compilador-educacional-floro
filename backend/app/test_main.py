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
    assert data["sucesso"] is True
    assert "Análise léxica concluída" in data["mensagem"]
    assert len(data["tokens"]) > 0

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

from fastapi.testclient import TestClient
from app.main import app
from app.scanner import Scanner

client = TestClient(app)

# --- TESTES DE REGRESSÃO (ETAPA 2) ---
def test_hello_endpoint():
    response = client.get("/api/hello")
    assert response.status_code == 200

def test_analyze_empty_code():
    response = client.post("/api/analyze", json={"codigo": "   "})
    assert response.status_code == 400

# --- TESTES DO SCANNER (ETAPA 3) ---
def test_scanner_palavras_reservadas():
    scanner = Scanner("int i32 float")
    scanner.tokenize()
    assert len(scanner.tokens) == 3
    assert scanner.tokens[0]["tipo"] == "PALAVRA_RESERVADA"
    assert scanner.tokens[1]["tipo"] == "PALAVRA_RESERVADA"

def test_scanner_operadores_e_delimitadores():
    scanner = Scanner("a = b + 1; // teste")
    scanner.tokenize()
    # 'a', '=', 'b', '+', '1', ';' (comentário deve ser ignorado)
    assert len(scanner.tokens) == 6
    assert scanner.tokens[1]["lexema"] == "="
    assert scanner.tokens[5]["tipo"] == "DELIMITADOR"

def test_scanner_erro_lexico():
    scanner = Scanner("int numero = 10 @;")
    scanner.tokenize()
    assert len(scanner.erros) == 1
    assert scanner.erros[0]["lexema"] == "@"
    assert scanner.erros[0]["linha"] == 1

def test_endpoint_analise_completa():
    payload = {"codigo": "int x = 5;"}
    response = client.post("/api/analyze", json=payload)
    data = response.json()
    
    assert response.status_code == 200
    assert data["sucesso"] is True
    assert len(data["tokens"]) == 5
    assert len(data["erros"]) == 0