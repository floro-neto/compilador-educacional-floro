class ParserError(Exception):
    def __init__(
        self,
        mensagem,
        linha,
        coluna,
        encontrado,
        esperado,
        regra_ebnf="",
        explicacao="",
        solucao="",
    ):
        self.mensagem = mensagem
        self.linha = linha
        self.coluna = coluna
        self.encontrado = encontrado
        self.esperado = esperado
        self.regra_ebnf = regra_ebnf
        self.explicacao = explicacao
        self.solucao = solucao
        super().__init__(self.mensagem)


class Parser:
    TIPOS_VALIDOS = {"int", "float", "i32", "f64", "bool"}
    OPS_RELACIONAIS = {"==", "!=", "<", ">", "<=", ">="}
    OPS_SOMA = {"+", "-"}
    OPS_MULT = {"*", "/"}

    def __init__(self, tokens):
        self.tokens = tokens
        self.pos = 0
        self.erros = []

    def current_token(self):
        if self.pos < len(self.tokens):
            return self.tokens[self.pos]
        return None

    def _token_end(self, token):
        lexema = str(token["lexema"])
        return token["linha"], token["coluna"] + max(len(lexema) - 1, 0)

    def _match(self, tipo, lexema=None):
        token = self.current_token()
        if not token or token["tipo"] != tipo:
            return False
        if lexema is not None and token["lexema"] != lexema:
            return False
        return True

    def _match_operador(self, operadores):
        token = self.current_token()
        return (
            token is not None
            and token["tipo"] == "OPERADOR"
            and token["lexema"] in operadores
        )

    def consume(self, expected_type, expected_lexema=None, context="", regra_ebnf=""):
        token = self.current_token()
        if token and token["tipo"] == expected_type:
            if expected_lexema is None or token["lexema"] == expected_lexema:
                self.pos += 1
                return token

        esperado = [expected_lexema] if expected_lexema else [expected_type]
        self._registrar_erro(token, esperado, context=context, regra_ebnf=regra_ebnf)

    def _montar_diagnostico(
        self, token, esperado, context, custom_key=None, linha_abertura=None
    ):
        encontrado = token["lexema"] if token else "Fim de Arquivo (EOF)"
        esp_str = esperado[0] if esperado else "token válido"

        if custom_key == "else_sem_if":
            return (
                "Um bloco 'else' só pode existir imediatamente após um bloco 'if'.",
                "Adicione uma estrutura 'if (condicao) { ... }' antes deste 'else' ou remova o 'else' solto.",
            )

        if custom_key == "bloco_nao_fechado":
            return (
                f"O código chegou ao fim antes de fechar o bloco de chaves aberto na linha {linha_abertura}.",
                "Adicione o delimitador '}' correspondente ao final do bloco.",
            )

        if custom_key == "operadores_consecutivos":
            return (
                f"Foram encontrados dois operadores em sequência; '{encontrado}' apareceu onde era esperado um número, variável ou '('.",
                f"Remova o operador excedente '{encontrado}' ou insira um operando válido antes dele.",
            )

        if esp_str == ";":
            return (
                "No subconjunto Mini-C, toda declaração, atribuição ou retorno deve ser encerrada explicitamente com ponto e vírgula.",
                "Insira ';' ao final da instrução anterior.",
            )

        if esp_str == ")":
            return (
                "Um parêntese aberto '(' não foi fechado corretamente antes do próximo elemento.",
                "Adicione ')' para encerrar a expressão ou condição.",
            )

        if esp_str == "(":
            return (
                "Estruturas de controle como 'if' e 'while' exigem que a condição esteja envolvida por parênteses.",
                "Envolva a expressão condicional entre '(' e ')'.",
            )

        if esp_str == "{":
            return (
                "A gramática exige chaves delimitando explicitamente o corpo de blocos condicionais e laços.",
                "Abra o bloco utilizando '{' e lembre-se de fechá-lo com '}'.",
            )

        if esp_str == "IDENTIFICADOR" and token and token["tipo"] == "PALAVRA_RESERVADA":
            return (
                f"A palavra '{encontrado}' é reservada da linguagem Mini-C e não pode ser usada como nome de variável.",
                f"Substitua '{encontrado}' por um identificador válido (ex.: valor, contador, x).",
            )

        if token is None:
            return (
                f"O código terminou de forma inesperada enquanto o parser aguardava '{esp_str}' {context}.",
                f"Complete a construção adicionando '{esp_str}' antes do fim do código.",
            )

        return (
            f"O token '{encontrado}' não satisfaz a regra gramatical esperada neste ponto ({context or 'estrutura do comando'}).",
            f"Verifique a sintaxe próxima à posição indicada e informe '{esp_str}' conforme a gramática EBNF.",
        )

    def _registrar_erro(
        self,
        token,
        esperado,
        context="",
        regra_ebnf="",
        custom_key=None,
        linha_abertura=None,
    ):
        if token:
            linha = token["linha"]
            coluna = token["coluna"]
            encontrado = token["lexema"]
        elif self.tokens:
            ultimo = self.tokens[-1]
            linha, col_fim = self._token_end(ultimo)
            coluna = col_fim + 1
            encontrado = "Fim de Arquivo (EOF)"
        else:
            linha = 1
            coluna = 1
            encontrado = "Fim de Arquivo (EOF)"

        explicacao, solucao = self._montar_diagnostico(
            token,
            esperado,
            context,
            custom_key=custom_key,
            linha_abertura=linha_abertura,
        )

        if custom_key == "bloco_nao_fechado":
            msg = f"Erro sintático na linha {linha}: o código terminou antes de o bloco aberto na linha {linha_abertura} ser fechado com '}}'."
        elif custom_key == "else_sem_if":
            msg = f"Erro sintático na linha {linha}, coluna {coluna}: encontrado 'else' sem um 'if' correspondente."
        else:
            ctx = f" {context}" if context else ""
            msg = f"Erro sintático na linha {linha}, coluna {coluna}: era esperado '{esperado[0]}'{ctx}, mas foi encontrado '{encontrado}'."

        self.erros.append(
            {
                "tipo": "ERRO_SINTATICO",
                "linha": linha,
                "coluna": coluna,
                "encontrado": encontrado,
                "esperado": esperado,
                "regra_ebnf": regra_ebnf,
                "explicacao": explicacao,
                "solucao": solucao,
                "mensagem": msg,
            }
        )
        raise ParserError(
            msg, linha, coluna, encontrado, esperado, regra_ebnf, explicacao, solucao
        )

    def parse(self):
        filhos = []
        try:
            while self.current_token() is not None:
                filhos.append(self.parse_declaracao_ou_comando())
        except ParserError:
            return None

        if filhos:
            linha = filhos[0]["linha"]
            coluna = filhos[0]["coluna"]
            linha_fim = filhos[-1]["linhaFim"]
            coluna_fim = filhos[-1]["colunaFim"]
        else:
            linha = coluna = linha_fim = coluna_fim = 1

        return {
            "tipo": "PROGRAMA",
            "linha": linha,
            "coluna": coluna,
            "linhaFim": linha_fim,
            "colunaFim": coluna_fim,
            "regra_ebnf": "programa = { declaracao | comando } ;",
            "atributos": {"totalInstrucoes": len(filhos)},
            "filhos": filhos,
        }

    def parse_declaracao_ou_comando(self):
        token = self.current_token()
        if (
            token["tipo"] == "PALAVRA_RESERVADA"
            and token["lexema"] in self.TIPOS_VALIDOS
        ):
            return self.parse_declaracao()
        return self.parse_comando()

    def parse_declaracao(self):
        regra = 'declaracao = tipo IDENTIFICADOR [ "=" expressao ] ";" ;'
        tipo_token = self.consume(
            "PALAVRA_RESERVADA", context="como tipo da variável", regra_ebnf=regra
        )
        id_token = self.consume(
            "IDENTIFICADOR", context="para nomear a variável", regra_ebnf=regra
        )

        filhos = []
        if self._match("OPERADOR", "="):
            self.consume(
                "OPERADOR",
                "=",
                context="para inicializar a variável",
                regra_ebnf=regra,
            )
            filhos.append(self.parse_expressao())

        semi_token = self.consume(
            "DELIMITADOR", ";", context="ao final da declaração", regra_ebnf=regra
        )
        linha_fim, coluna_fim = self._token_end(semi_token)

        return {
            "tipo": "DECLARACAO",
            "linha": tipo_token["linha"],
            "coluna": tipo_token["coluna"],
            "linhaFim": linha_fim,
            "colunaFim": coluna_fim,
            "regra_ebnf": regra,
            "atributos": {"tipoDado": tipo_token["lexema"], "nome": id_token["lexema"]},
            "filhos": filhos,
        }

    def parse_comando(self):
        token = self.current_token()
        if token["tipo"] == "IDENTIFICADOR":
            return self.parse_atribuicao()
        if token["tipo"] == "PALAVRA_RESERVADA":
            if token["lexema"] == "if":
                return self.parse_condicional()
            if token["lexema"] == "while":
                return self.parse_laco()
            if token["lexema"] == "return":
                return self.parse_retorno()
            if token["lexema"] == "else":
                self._registrar_erro(
                    token,
                    ["if"],
                    context="antes do bloco 'else'",
                    regra_ebnf='condicional = "if" "(" expressao ")" bloco [ "else" bloco ] ;',
                    custom_key="else_sem_if",
                )
        if self._match("DELIMITADOR", "{"):
            return self.parse_bloco()

        self._registrar_erro(
            token,
            ["declaração ou comando"],
            context="no início da instrução",
            regra_ebnf="comando = atribuicao | condicional | laco | bloco | retorno ;",
        )

    def parse_atribuicao(self):
        regra = 'atribuicao = IDENTIFICADOR "=" expressao ";" ;'
        id_token = self.consume(
            "IDENTIFICADOR", context="no lado esquerdo da atribuição", regra_ebnf=regra
        )
        self.consume(
            "OPERADOR",
            "=",
            context="após o identificador na atribuição",
            regra_ebnf=regra,
        )
        expr = self.parse_expressao()
        semi_token = self.consume(
            "DELIMITADOR", ";", context="ao final da atribuição", regra_ebnf=regra
        )
        linha_fim, coluna_fim = self._token_end(semi_token)

        return {
            "tipo": "ATRIBUICAO",
            "linha": id_token["linha"],
            "coluna": id_token["coluna"],
            "linhaFim": linha_fim,
            "colunaFim": coluna_fim,
            "regra_ebnf": regra,
            "atributos": {"nome": id_token["lexema"]},
            "filhos": [expr],
        }

    def parse_condicional(self):
        regra = 'condicional = "if" "(" expressao ")" bloco [ "else" bloco ] ;'
        if_token = self.consume("PALAVRA_RESERVADA", "if", regra_ebnf=regra)
        self.consume(
            "DELIMITADOR", "(", context="para iniciar a condição do 'if'", regra_ebnf=regra
        )
        condicao = self.parse_expressao()
        self.consume(
            "DELIMITADOR", ")", context="para fechar a condição do 'if'", regra_ebnf=regra
        )
        bloco_then = self.parse_bloco(contexto="bloco do 'if'")

        filhos = [condicao, bloco_then]
        ultimo_no = bloco_then
        possui_else = False

        if self._match("PALAVRA_RESERVADA", "else"):
            self.consume("PALAVRA_RESERVADA", "else", regra_ebnf=regra)
            bloco_else = self.parse_bloco(contexto="bloco do 'else'")
            filhos.append(bloco_else)
            ultimo_no = bloco_else
            possui_else = True

        return {
            "tipo": "CONDICIONAL",
            "linha": if_token["linha"],
            "coluna": if_token["coluna"],
            "linhaFim": ultimo_no["linhaFim"],
            "colunaFim": ultimo_no["colunaFim"],
            "regra_ebnf": regra,
            "atributos": {"possuiElse": possui_else},
            "filhos": filhos,
        }

    def parse_laco(self):
        regra = 'laco = "while" "(" expressao ")" bloco ;'
        while_token = self.consume("PALAVRA_RESERVADA", "while", regra_ebnf=regra)
        self.consume(
            "DELIMITADOR",
            "(",
            context="para iniciar a condição do 'while'",
            regra_ebnf=regra,
        )
        condicao = self.parse_expressao()
        self.consume(
            "DELIMITADOR",
            ")",
            context="para fechar a condição do 'while'",
            regra_ebnf=regra,
        )
        corpo = self.parse_bloco(contexto="corpo do 'while'")

        return {
            "tipo": "LACO",
            "linha": while_token["linha"],
            "coluna": while_token["coluna"],
            "linhaFim": corpo["linhaFim"],
            "colunaFim": corpo["colunaFim"],
            "regra_ebnf": regra,
            "atributos": {"estrutura": "while"},
            "filhos": [condicao, corpo],
        }

    def parse_bloco(self, contexto="bloco"):
        regra = 'bloco = "{" { declaracao | comando } "}" ;'
        abre = self.consume(
            "DELIMITADOR", "{", context=f"para abrir o {contexto}", regra_ebnf=regra
        )
        filhos = []

        while self.current_token() is not None and not self._match("DELIMITADOR", "}"):
            filhos.append(self.parse_declaracao_ou_comando())

        if self.current_token() is None:
            self._registrar_erro(
                None,
                ["}"],
                context=f"para fechar o {contexto}",
                regra_ebnf=regra,
                custom_key="bloco_nao_fechado",
                linha_abertura=abre["linha"],
            )

        fecha = self.consume(
            "DELIMITADOR", "}", context=f"para fechar o {contexto}", regra_ebnf=regra
        )
        linha_fim, coluna_fim = self._token_end(fecha)

        return {
            "tipo": "BLOCO",
            "linha": abre["linha"],
            "coluna": abre["coluna"],
            "linhaFim": linha_fim,
            "colunaFim": coluna_fim,
            "regra_ebnf": regra,
            "atributos": {"contexto": contexto},
            "filhos": filhos,
        }

    def parse_retorno(self):
        regra = 'retorno = "return" expressao ";" ;'
        ret_token = self.consume("PALAVRA_RESERVADA", "return", regra_ebnf=regra)
        expr = self.parse_expressao()
        semi_token = self.consume(
            "DELIMITADOR", ";", context="ao final do comando 'return'", regra_ebnf=regra
        )
        linha_fim, coluna_fim = self._token_end(semi_token)

        return {
            "tipo": "RETORNO",
            "linha": ret_token["linha"],
            "coluna": ret_token["coluna"],
            "linhaFim": linha_fim,
            "colunaFim": coluna_fim,
            "regra_ebnf": regra,
            "atributos": {},
            "filhos": [expr],
        }

    def _make_binary_node(self, tipo, op_tok, esquerda, direita, regra_ebnf):
        return {
            "tipo": tipo,
            "linha": esquerda["linha"],
            "coluna": esquerda["coluna"],
            "linhaFim": direita["linhaFim"],
            "colunaFim": direita["colunaFim"],
            "regra_ebnf": regra_ebnf,
            "atributos": {"operador": op_tok["lexema"]},
            "filhos": [esquerda, direita],
        }

    def parse_expressao(self):
        return self.parse_expr_relacional()

    def parse_expr_relacional(self):
        regra = 'expr_relacional = expr_soma { ( "==" | "!=" | "<" | ">" | "<=" | ">=" ) expr_soma } ;'
        node = self.parse_expr_soma()
        while self._match_operador(self.OPS_RELACIONAIS):
            op_tok = self.consume("OPERADOR", regra_ebnf=regra)
            direita = self.parse_expr_soma()
            node = self._make_binary_node("COMPARACAO", op_tok, node, direita, regra)
        return node

    def parse_expr_soma(self):
        regra = 'expr_soma = expr_mult { ( "+" | "-" ) expr_mult } ;'
        node = self.parse_expr_mult()
        while self._match_operador(self.OPS_SOMA):
            op_tok = self.consume("OPERADOR", regra_ebnf=regra)
            direita = self.parse_expr_mult()
            tipo_no = "ADICAO" if op_tok["lexema"] == "+" else "SUBTRACAO"
            node = self._make_binary_node(tipo_no, op_tok, node, direita, regra)
        return node

    def parse_expr_mult(self):
        regra = 'expr_mult = fator { ( "*" | "/" ) fator } ;'
        node = self.parse_fator()
        while self._match_operador(self.OPS_MULT):
            op_tok = self.consume("OPERADOR", regra_ebnf=regra)
            direita = self.parse_fator()
            tipo_no = "MULTIPLICACAO" if op_tok["lexema"] == "*" else "DIVISAO"
            node = self._make_binary_node(tipo_no, op_tok, node, direita, regra)
        return node

    def parse_fator(self):
        regra = 'fator = IDENTIFICADOR | LITERAL_INTEIRO | LITERAL_FLOAT | "(" expressao ")" ;'
        token = self.current_token()

        if token is None:
            self._registrar_erro(
                None, ["operando"], context="na expressão", regra_ebnf=regra
            )

        if token["tipo"] in ("LITERAL_INTEIRO", "LITERAL_FLOAT", "LITERAL_REAL"):
            self.consume(token["tipo"], regra_ebnf=regra)
            linha_fim, coluna_fim = self._token_end(token)
            return {
                "tipo": "NUMERO",
                "linha": token["linha"],
                "coluna": token["coluna"],
                "linhaFim": linha_fim,
                "colunaFim": coluna_fim,
                "regra_ebnf": regra,
                "atributos": {"valor": token["lexema"], "categoria": token["tipo"]},
                "filhos": [],
            }

        if token["tipo"] == "IDENTIFICADOR":
            self.consume("IDENTIFICADOR", regra_ebnf=regra)
            linha_fim, coluna_fim = self._token_end(token)
            return {
                "tipo": "VARIAVEL",
                "linha": token["linha"],
                "coluna": token["coluna"],
                "linhaFim": linha_fim,
                "colunaFim": coluna_fim,
                "regra_ebnf": regra,
                "atributos": {"nome": token["lexema"]},
                "filhos": [],
            }

        if self._match("DELIMITADOR", "("):
            abre = self.consume("DELIMITADOR", "(", regra_ebnf=regra)
            expr = self.parse_expressao()
            fecha = self.consume(
                "DELIMITADOR",
                ")",
                context="para fechar os parênteses da expressão",
                regra_ebnf=regra,
            )
            linha_fim, coluna_fim = self._token_end(fecha)
            expr["linha"] = abre["linha"]
            expr["coluna"] = abre["coluna"]
            expr["linhaFim"] = linha_fim
            expr["colunaFim"] = coluna_fim
            return expr

        if token["tipo"] == "OPERADOR":
            self._registrar_erro(
                token,
                ["operando (número, variável ou '(')"],
                context="na expressão",
                regra_ebnf=regra,
                custom_key="operadores_consecutivos",
            )

        self._registrar_erro(
            token,
            ["operando (número, variável ou '(')"],
            context="na expressão",
            regra_ebnf=regra,
        )