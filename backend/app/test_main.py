from fastapi.testclient import TestClient
from app.main import app
from app.scanner import Scanner
from app.parser import Parser
from app.semantic import SemanticAnalyzer

client = TestClient(app)


# ===================================================================
# TESTES DE REGRESSÃO (ETAPAS 2 A 4 — PRESERVADOS)
# ===================================================================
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


def test_parser_precedencia_aritmetica():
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
    assert data["semantico"]["executado"] is True
    assert data["semantico"]["sucesso"] is True
    assert data["semantico"]["tabelaSimbolos"] == []


# ===================================================================
# ETAPA 5: TESTES UNITÁRIOS E DE ENDPOINT DA ANÁLISE SEMÂNTICA
# ===================================================================
def test_semantico_programa_valido_completo():
    codigo = """int x = 10;
float y = x + 2.5;
bool ativo = x < 20;
while (ativo) {
  int x = 5;
  if (x == 5) {
    return y;
  }
}"""
    response = client.post("/api/analyze", json={"codigo": codigo})
    data = response.json()

    assert response.status_code == 200
    assert data["semantico"]["executado"] is True
    assert data["semantico"]["sucesso"] is True
    assert data["semantico"]["erros"] == []

    tabela = data["semantico"]["tabelaSimbolos"]
    assert len(tabela) == 4
    assert tabela[0]["nome"] == "x" and tabela[0]["tipoEtac"] == "i32" and tabela[0]["usado"] is True
    assert tabela[1]["nome"] == "y" and tabela[1]["tipoEtac"] == "f64" and tabela[1]["usado"] is True
    assert tabela[2]["nome"] == "ativo" and tabela[2]["tipoEtac"] == "bool"
    assert tabela[3]["nome"] == "x" and tabela[3]["sombreia"] == "global (linha 1)"


def test_semantico_identificador_nao_declarado_atribuicao():
    codigo = "int x = 10;\ntotal = x + 5;"
    response = client.post("/api/analyze", json={"codigo": codigo})
    data = response.json()

    assert data["lexico"]["sucesso"] is True
    assert data["sintatico"]["sucesso"] is True
    assert data["semantico"]["executado"] is True
    assert data["semantico"]["sucesso"] is False
    assert len(data["semantico"]["erros"]) == 1

    erro = data["semantico"]["erros"][0]
    assert erro["tipo"] == "ERRO_SEMANTICO"
    assert erro["regra"] == "IDENTIFICADOR_NAO_DECLARADO"
    assert erro["linha"] == 2
    assert erro["noAst"] == "ATRIBUICAO"
    assert erro["explicacao"] and erro["solucao"]
    # Tabela parcial deve conter o símbolo válido 'x'
    assert len(data["semantico"]["tabelaSimbolos"]) == 1
    assert data["semantico"]["tabelaSimbolos"][0]["nome"] == "x"


def test_semantico_identificador_nao_declarado_sem_cascata():
    # 'z' não declarado não deve gerar erro secundário na adição, multiplicação ou atribuição
    codigo = "int y = z + 5 * 2;"
    response = client.post("/api/analyze", json={"codigo": codigo})
    data = response.json()

    assert data["semantico"]["sucesso"] is False
    assert len(data["semantico"]["erros"]) == 1
    assert data["semantico"]["erros"][0]["regra"] == "IDENTIFICADOR_NAO_DECLARADO"
    assert data["semantico"]["erros"][0]["noAst"] == "VARIAVEL"


def test_semantico_redeclaracao_mesmo_escopo():
    codigo = "int x = 1;\nint x = 2;"
    response = client.post("/api/analyze", json={"codigo": codigo})
    data = response.json()

    assert data["semantico"]["sucesso"] is False
    assert len(data["semantico"]["erros"]) == 1
    erro = data["semantico"]["erros"][0]
    assert erro["regra"] == "REDECLARACAO_NO_MESMO_ESCOPO"
    assert erro["linha"] == 2
    assert erro["noAst"] == "DECLARACAO"


def test_semantico_tipo_incompativel_float_para_int():
    codigo = "int x = 3.14;"
    response = client.post("/api/analyze", json={"codigo": codigo})
    data = response.json()

    assert data["semantico"]["sucesso"] is False
    assert len(data["semantico"]["erros"]) == 1
    erro = data["semantico"]["erros"][0]
    assert erro["regra"] == "TIPO_INCOMPATIVEL_ATRIBUICAO"
    assert "precisão" in erro["explicacao"]


def test_semantico_tipo_incompativel_bool_e_numerico():
    codigo = "bool flag = 10;\nint n = 1 < 2;"
    response = client.post("/api/analyze", json={"codigo": codigo})
    data = response.json()

    assert data["semantico"]["sucesso"] is False
    assert len(data["semantico"]["erros"]) == 2
    assert all(e["regra"] == "TIPO_INCOMPATIVEL_ATRIBUICAO" for e in data["semantico"]["erros"])


def test_semantico_operandos_aritmeticos_invalidos():
    codigo = "bool b = 1 < 2;\nint r = b + 5;"
    response = client.post("/api/analyze", json={"codigo": codigo})
    data = response.json()

    assert data["semantico"]["sucesso"] is False
    assert len(data["semantico"]["erros"]) == 1
    assert data["semantico"]["erros"][0]["regra"] == "OPERANDOS_ARITMETICOS_INVALIDOS"


def test_semantico_operandos_relacionais_invalidos_e_validos():
    # Válido: bool == bool
    valido = client.post(
        "/api/analyze",
        json={"codigo": "bool a = 1 < 2;\nbool b = 3 < 4;\nbool eq = a == b;"},
    ).json()
    assert valido["semantico"]["sucesso"] is True

    # Inválido: bool < int e bool == int
    invalido = client.post(
        "/api/analyze",
        json={"codigo": "bool a = 1 < 2;\nbool c = a < 5;\nbool d = a == 1;"},
    ).json()
    assert invalido["semantico"]["sucesso"] is False
    assert len(invalido["semantico"]["erros"]) == 2
    assert all(e["regra"] == "OPERANDOS_RELACIONAIS_INVALIDOS" for e in invalido["semantico"]["erros"])


def test_semantico_condicao_nao_booleana_if_e_while():
    codigo = "int x = 1;\nif (x + 2) { x = 3; }\nwhile (x) { x = 0; }"
    response = client.post("/api/analyze", json={"codigo": codigo})
    data = response.json()

    assert data["semantico"]["sucesso"] is False
    assert len(data["semantico"]["erros"]) == 2
    assert data["semantico"]["erros"][0]["regra"] == "CONDICAO_NAO_BOOLEANA"
    assert data["semantico"]["erros"][0]["noAst"] == "CONDICIONAL"
    assert data["semantico"]["erros"][1]["regra"] == "CONDICAO_NAO_BOOLEANA"
    assert data["semantico"]["erros"][1]["noAst"] == "LACO"


def test_semantico_variavel_nao_inicializada_e_inicializacao_posterior():
    # Erro ao ler antes de inicializar
    com_erro = client.post("/api/analyze", json={"codigo": "int x;\nint y = x + 1;"}).json()
    assert com_erro["semantico"]["sucesso"] is False
    assert len(com_erro["semantico"]["erros"]) == 1
    assert com_erro["semantico"]["erros"][0]["regra"] == "VARIAVEL_NAO_INICIALIZADA"

    # Válido ao inicializar antes de ler
    valido = client.post("/api/analyze", json={"codigo": "int x;\nx = 5;\nint y = x + 1;"}).json()
    assert valido["semantico"]["sucesso"] is True


def test_semantico_escopo_fechado_e_sombreamento():
    # Variável interna não vaza fora do bloco
    fora_escopo = client.post(
        "/api/analyze", json={"codigo": "{\n  int interno = 10;\n}\nint fora = interno;"}
    ).json()
    assert fora_escopo["semantico"]["sucesso"] is False
    assert fora_escopo["semantico"]["erros"][0]["regra"] == "IDENTIFICADOR_NAO_DECLARADO"

    # Sombreamento válido com tipos diferentes em escopos distintos
    sombreamento = client.post(
        "/api/analyze",
        json={"codigo": "int x = 10;\n{\n  float x = 2.5;\n  float y = x + 1.0;\n}\nint z = x;"},
    ).json()
    assert sombreamento["semantico"]["sucesso"] is True
    tabela = sombreamento["semantico"]["tabelaSimbolos"]
    simbolo_interno = [s for s in tabela if s["nome"] == "x" and s["nivelEscopo"] == 1][0]
    assert simbolo_interno["tipo"] == "float"
    assert simbolo_interno["sombreia"] == "global (linha 1)"


def test_semantico_nao_executa_com_erro_lexico_ou_sintatico():
    erro_lex = client.post("/api/analyze", json={"codigo": "int @a = 1;"}).json()
    assert erro_lex["lexico"]["sucesso"] is False
    assert erro_lex["sintatico"]["sucesso"] is False
    assert erro_lex["semantico"]["executado"] is False
    assert erro_lex["semantico"]["sucesso"] is False
    assert erro_lex["semantico"]["erros"] == []

    erro_sin = client.post("/api/analyze", json={"codigo": "int a = 1"}).json()
    assert erro_sin["lexico"]["sucesso"] is True
    assert erro_sin["sintatico"]["sucesso"] is False
    assert erro_sin["semantico"]["executado"] is False
    assert erro_sin["semantico"]["sucesso"] is False
    assert erro_sin["semantico"]["erros"] == []


def test_consistencia_tokens_ast_e_tabela_simbolos():
    codigo = "int a = 10;\nfloat b = 2.5;"
    scanner = Scanner(codigo)
    scanner.tokenize()
    ast = Parser(scanner.tokens).parse()
    res = SemanticAnalyzer(ast).analyze()

    assert res["sucesso"] is True
    decls_ast = [n for n in ast["filhos"] if n["tipo"] == "DECLARACAO"]
    tabela = res["tabelaSimbolos"]

    assert len(decls_ast) == len(tabela) == 2
    for no_ast, simb in zip(decls_ast, tabela):
        assert simb["nome"] == no_ast["atributos"]["nome"]
        assert simb["tipo"] == no_ast["atributos"]["tipoDado"]
        assert simb["linha"] == no_ast["linha"]
        assert simb["coluna"] == no_ast["coluna"]
        assert simb["linhaFim"] == no_ast["linhaFim"]
        assert simb["colunaFim"] == no_ast["colunaFim"]

    # Verifica correspondência com tokens de tipo nas mesmas linhas/colunas
    tokens_tipo = [t for t in scanner.tokens if t["tipo"] == "PALAVRA_RESERVADA"]
    for tok, simb in zip(tokens_tipo, tabela):
        assert simb["linha"] == tok["linha"]
        assert simb["coluna"] == tok["coluna"]

def test_ast_anotada_tipos_promocao_e_escopos():
    codigo = "int x = 10;\nfloat y = x + 2.5;\n{\n  int z = 1;\n}"
    response = client.post("/api/analyze", json={"codigo": codigo})
    data = response.json()

    assert data["semantico"]["sucesso"] is True
    ast = data["sintatico"]["ast"]

    # Soma mista (int + float) deve registrar tipo f64 e promoção i32 -> f64
    soma_y = ast["filhos"][1]["filhos"][0]
    assert soma_y["anotacaoSemantica"]["tipoEtac"] == "f64"
    assert soma_y["anotacaoSemantica"]["promocao"] == "i32 → f64"
    assert soma_y["anotacaoSemantica"]["nivelEscopo"] == 0

    # Bloco interno e declaração dentro dele devem registrar nível 1
    bloco = ast["filhos"][2]
    assert bloco["anotacaoSemantica"]["nivelEscopo"] == 1
    assert bloco["filhos"][0]["anotacaoSemantica"]["nivelEscopo"] == 1


def test_ast_anotada_marca_no_com_erro_semantico():
    response = client.post("/api/analyze", json={"codigo": "int x = 3.14;"})
    data = response.json()

    assert data["semantico"]["sucesso"] is False
    decl_x = data["sintatico"]["ast"]["filhos"][0]
    assert decl_x["anotacaoSemantica"]["erroSem"] == "TIPO_INCOMPATIVEL_ATRIBUICAO"


def test_ciclo_de_vida_variaveis_e_sombreamento():
    codigo = """int x = 10;
float y = x + 2.5;
{
  float x = 3.5;
  x = x + 1;
}
x = x + 2;"""
    response = client.post("/api/analyze", json={"codigo": codigo})
    data = response.json()

    assert data["semantico"]["sucesso"] is True
    tabela = data["semantico"]["tabelaSimbolos"]

    x_global = [s for s in tabela if s["nome"] == "x" and s["nivelEscopo"] == 0][0]
    x_interno = [s for s in tabela if s["nome"] == "x" and s["nivelEscopo"] == 1][0]

    assert [e["acao"] for e in x_global["eventos"]] == [
        "DECLARACAO",
        "LEITURA",
        "LEITURA",
        "ATRIBUICAO",
        "FIM_ESCOPO",
    ]
    assert x_global["eventos"][-1]["linha"] == 7

    assert [e["acao"] for e in x_interno["eventos"]] == [
        "DECLARACAO",
        "LEITURA",
        "ATRIBUICAO",
        "FIM_ESCOPO",
    ]
    assert x_interno["eventos"][-1]["linha"] == 6