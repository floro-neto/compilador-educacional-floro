

from fastapi.testclient import TestClient
from app.main import app
from app.scanner import Scanner
from app.parser import Parser, ParserError

client = TestClient(app)

# --- TESTES DE REGRESSÃO ---
def test_hello_endpoint():
    response = client.get("/api/hello")
    assert response.status_code == 200

def test_analyze_empty_code():
    response = client.post("/api/analyze", json={"codigo": "   "})
    assert response.status_code == 400

# --- TESTES DO SCANNER (LÉXICO) ---
def test_scanner_palavras_reservadas():
    scanner = Scanner("int i32 float")
    scanner.tokenize()
    assert len(scanner.tokens) == 3

# --- TESTES DO PARSER (SINTÁTICO - ETAPA 4) ---
def test_parser_declaracao_valida():
    payload = {"codigo": "int x = 10;"}
    response = client.post("/api/analyze", json=payload)
    data = response.json()
    
    assert response.status_code == 200
    assert data["lexico"]["sucesso"] is True
    assert data["sintatico"]["sucesso"] is True
    
    # Valida estrutura da AST
    ast = data["sintatico"]["ast"]
    assert ast["tipo"] == "PROGRAMA"
    assert ast["filhos"][0]["tipo"] == "DECLARACAO"
    assert ast["filhos"][0]["atributos"]["tipoDado"] == "int"
    assert ast["filhos"][0]["atributos"]["nome"] == "x"

def test_parser_erro_sintatico_ponto_virgula():
    # Falta o ponto e vírgula
    payload = {"codigo": "int x = 10"}
    response = client.post("/api/analyze", json=payload)
    data = response.json()
    
    assert data["lexico"]["sucesso"] is True
    assert data["sintatico"]["sucesso"] is False
    assert len(data["sintatico"]["erros"]) > 0
    
    erro = data["sintatico"]["erros"][0]
    assert erro["tipo"] == "ERRO_SINTATICO"
    assert erro["esperado"] == [";"]

def test_parser_rejeita_com_erro_lexico():
    # Erro léxico (@) aborta análise sintática limpa
    payload = {"codigo": "int @x = 10;"}
    response = client.post("/api/analyze", json=payload)
    data = response.json()
    
    assert data["lexico"]["sucesso"] is False
    assert len(data["lexico"]["erros"]) == 1
    assert data["sintatico"]["sucesso"] is False