from fastapi.testclient import TestClient
from app.main import app
from app.scanner import Scanner

client = TestClient(app)


# --- TESTES DE REGRESSÃO (ETAPAS 2 A 4) ---
def test_hello_endpoint():
    response = client.get("/api/hello")
    assert response.status_code == 200


def test_analyze_empty_code():
    response = client.post("/api/analyze", json={"codigo": "   "})
    assert response.status_code == 400


def test_scanner_palavras_reservadas():
    scanner = Scanner("int i32 float")
    scanner.tokenize()
    assert len(scanner.tokens) == 3


def test_parser_declaracao_valida():
    payload = {"codigo": "int x = 10;"}
    response = client.post("/api/analyze", json=payload)
    data = response.json()

    assert response.status_code == 200
    assert data["lexico"]["sucesso"] is True
    assert data["sintatico"]["sucesso"] is True

    ast = data["sintatico"]["ast"]
    assert ast["tipo"] == "PROGRAMA"
    assert ast["filhos"][0]["tipo"] == "DECLARACAO"
    assert ast["filhos"][0]["atributos"]["tipoDado"] == "int"
    assert ast["filhos"][0]["atributos"]["nome"] == "x"


def test_parser_erro_sintatico_ponto_virgula():
    payload = {"codigo": "int x = 10"}
    response = client.post("/api/analyze", json=payload)
    data = response.json()

    assert data["lexico"]["sucesso"] is True
    assert data["sintatico"]["sucesso"] is False
    assert len(data["sintatico"]["erros"]) == 1

    erro = data["sintatico"]["erros"][0]
    assert erro["tipo"] == "ERRO_SINTATICO"
    assert erro["esperado"] == [";"]
    assert erro["regra_ebnf"]
    assert erro["explicacao"]
    assert erro["solucao"]


def test_parser_rejeita_com_erro_lexico():
    payload = {"codigo": "int @x = 10;"}
    response = client.post("/api/analyze", json=payload)
    data = response.json()

    assert data["lexico"]["sucesso"] is False
    assert len(data["lexico"]["erros"]) == 1
    assert data["lexico"]["erros"][0]["solucao"]
    assert data["sintatico"]["sucesso"] is False
    assert data["sintatico"]["ast"] is None


# --- NOVOS TESTES: PRECEDÊNCIA, ASSOCIATIVIDADE E ESTRUTURAS ---
def test_parser_precedencia_aritmetica():
    # 10 + 5 * 2 => ADICAO(10, MULTIPLICACAO(5, 2))
    response = client.post("/api/analyze", json={"codigo": "int r = 10 + 5 * 2;"})
    data = response.json()

    assert data["sintatico"]["sucesso"] is True
    expr = data["sintatico"]["ast"]["filhos"][0]["filhos"][0]
    assert expr["tipo"] == "ADICAO"
    assert expr["filhos"][0]["atributos"]["valor"] == "10"
    assert expr["filhos"][1]["tipo"] == "MULTIPLICACAO"
    assert expr["filhos"][1]["filhos"][0]["atributos"]["valor"] == "5"
    assert expr["filhos"][1]["filhos"][1]["atributos"]["valor"] == "2"


def test_parser_associatividade_esquerda():
    # 20 - 5 - 3 => SUBTRACAO(SUBTRACAO(20, 5), 3)
    response = client.post("/api/analyze", json={"codigo": "int r = 20 - 5 - 3;"})
    data = response.json()

    assert data["sintatico"]["sucesso"] is True
    expr = data["sintatico"]["ast"]["filhos"][0]["filhos"][0]
    assert expr["tipo"] == "SUBTRACAO"
    assert expr["filhos"][0]["tipo"] == "SUBTRACAO"
    assert expr["filhos"][0]["filhos"][0]["atributos"]["valor"] == "20"
    assert expr["filhos"][0]["filhos"][1]["atributos"]["valor"] == "5"
    assert expr["filhos"][1]["atributos"]["valor"] == "3"


def test_parser_parenteses_alteram_precedencia():
    # (10 + 5) * 2 => MULTIPLICACAO(ADICAO(10, 5), 2)
    response = client.post("/api/analyze", json={"codigo": "int r = (10 + 5) * 2;"})
    data = response.json()

    assert data["sintatico"]["sucesso"] is True
    expr = data["sintatico"]["ast"]["filhos"][0]["filhos"][0]
    assert expr["tipo"] == "MULTIPLICACAO"
    assert expr["filhos"][0]["tipo"] == "ADICAO"
    assert expr["filhos"][1]["atributos"]["valor"] == "2"


def test_parser_estruturas_controle_e_posicoes():
    codigo = """int i = 0;
while (i < 10) {
  if (i == 5) {
    return i;
  } else {
    i = i + 1;
  }
}"""
    response = client.post("/api/analyze", json={"codigo": codigo})
    data = response.json()

    assert data["lexico"]["sucesso"] is True
    assert data["lexico"]["contagem"]["PALAVRA_RESERVADA"] == 5
    assert data["sintatico"]["sucesso"] is True

    ast = data["sintatico"]["ast"]
    laco = ast["filhos"][1]
    assert laco["tipo"] == "LACO"
    assert laco["linha"] == 2
    assert laco["linhaFim"] == 8
    assert laco["regra_ebnf"]

    condicional = laco["filhos"][1]["filhos"][0]
    assert condicional["tipo"] == "CONDICIONAL"
    assert condicional["atributos"]["possuiElse"] is True


def test_parser_erros_didaticos_variados():
    casos = [
        ("else { int x = 1; }", "else"),
        ("int x = 10 + * 2;", "operando"),
        ("if (x < 10) {\n  int y = 1;", "linha 1"),
        ("int if = 5;", "IDENTIFICADOR"),
    ]
    for codigo, esperado_no_erro in casos:
        response = client.post("/api/analyze", json={"codigo": codigo})
        data = response.json()
        assert data["sintatico"]["sucesso"] is False
        erro = data["sintatico"]["erros"][0]
        assert erro["explicacao"]
        assert erro["solucao"]
        assert erro["regra_ebnf"]
        assert esperado_no_erro in erro["mensagem"] or esperado_no_erro in erro["explicacao"]


def test_parser_apenas_comentarios():
    response = client.post("/api/analyze", json={"codigo": "// apenas comentario"})
    data = response.json()
    assert data["lexico"]["sucesso"] is True
    assert data["sintatico"]["sucesso"] is True
    assert data["sintatico"]["ast"]["tipo"] == "PROGRAMA"
    assert data["sintatico"]["ast"]["filhos"] == []