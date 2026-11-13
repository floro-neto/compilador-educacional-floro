class ParserError(Exception):
    def __init__(self, mensagem, linha, coluna, encontrado, esperado):
        self.mensagem = mensagem
        self.linha = linha
        self.coluna = coluna
        self.encontrado = encontrado
        self.esperado = esperado
        super().__init__(self.mensagem)

class Parser:
    def __init__(self, tokens):
        self.tokens = tokens
        self.pos = 0
        self.erros = []

    def current_token(self):
        if self.pos < len(self.tokens):
            return self.tokens[self.pos]
        return None

    def consume(self, expected_type, expected_lexema=None, context=""):
        token = self.current_token()
        if token and token["tipo"] == expected_type:
            if expected_lexema and token["lexema"] != expected_lexema:
                self._registrar_erro(token, [expected_lexema], context)
                return None
            self.pos += 1
            return token
        
        esperado = expected_lexema if expected_lexema else expected_type
        self._registrar_erro(token, [esperado], context)
        return None

    def _registrar_erro(self, token, esperado, context):
        linha = token["linha"] if token else (self.tokens[-1]["linha"] if self.tokens else 1)
        coluna = token["coluna"] if token else (self.tokens[-1]["coluna"] if self.tokens else 1)
        encontrado = token["lexema"] if token else "Fim de Arquivo (EOF)"
        
        msg = f"Erro sintático na linha {linha}, coluna {coluna}: era esperado '{esperado[0]}' {context}, mas foi encontrado '{encontrado}'."
        
        self.erros.append({
            "tipo": "ERRO_SINTATICO",
            "linha": linha,
            "coluna": coluna,
            "encontrado": encontrado,
            "esperado": esperado,
            "mensagem": msg
        })
        raise ParserError(msg, linha, coluna, encontrado, esperado)

    def parse(self):
        ast = {"tipo": "PROGRAMA", "filhos": []}
        try:
            while self.current_token():
                ast["filhos"].append(self.parse_declaracao_ou_comando())
        except ParserError:
            pass # Stop parsing on first error (Panic mode can be added later)
        return ast

    def parse_declaracao_ou_comando(self):
        token = self.current_token()
        if token["tipo"] == "PALAVRA_RESERVADA" and token["lexema"] in ["int", "float", "i32", "f64", "bool"]:
            return self.parse_declaracao()
        return self.parse_comando()

    def parse_declaracao(self):
        tipo_token = self.consume("PALAVRA_RESERVADA")
        id_token = self.consume("IDENTIFICADOR", context="para nomear a variável")
        
        node = {
            "tipo": "DECLARACAO",
            "linha": tipo_token["linha"],
            "coluna": tipo_token["coluna"],
            "atributos": {"tipoDado": tipo_token["lexema"], "nome": id_token["lexema"]},
            "filhos": []
        }

        if self.current_token() and self.current_token()["lexema"] == "=":
            self.consume("OPERADOR", "=")
            node["filhos"].append(self.parse_expressao())
            
        self.consume("DELIMITADOR", ";", context="ao final da declaração")
        return node

    def parse_comando(self):
        # Simplified for immediate testing (Atribuicao)
        id_token = self.consume("IDENTIFICADOR")
        self.consume("OPERADOR", "=")
        expr = self.parse_expressao()
        self.consume("DELIMITADOR", ";", context="ao final do comando")
        
        return {
            "tipo": "ATRIBUICAO",
            "linha": id_token["linha"],
            "coluna": id_token["coluna"],
            "atributos": {"nome": id_token["lexema"]},
            "filhos": [expr]
        }

    def parse_expressao(self):
        # Simplified to handle basic factor for now to ensure pipeline works
        token = self.current_token()
        if token["tipo"] in ["LITERAL_INTEIRO", "LITERAL_FLOAT"]:
            self.consume(token["tipo"])
            return {"tipo": "NUMERO", "atributos": {"valor": token["lexema"]}, "filhos": []}
        elif token["tipo"] == "IDENTIFICADOR":
            self.consume("IDENTIFICADOR")
            return {"tipo": "VARIAVEL", "atributos": {"nome": token["lexema"]}, "filhos": []}
        else:
            self._registrar_erro(token, ["Expressão válida"], "após o operador")