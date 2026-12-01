import logging

logger = logging.getLogger("compilador.semantic")


class SemanticAnalyzer:
    """
    Analisador Semântico por percorrimento da AST (tree walk) em passada única,
    com pilha de escopos, anotação de tipos/escopos/promoções na AST,
    rastreamento de ciclo de vida das variáveis e prevenção de erros em cascata.
    """

    TIPO_ETAC_MAP = {
        "int": "i32",
        "i32": "i32",
        "float": "f64",
        "f64": "f64",
        "bool": "bool",
    }
    TIPOS_INTEIROS = {"int", "i32"}
    TIPOS_FLUTUANTES = {"float", "f64"}
    TIPOS_NUMERICOS = TIPOS_INTEIROS | TIPOS_FLUTUANTES
    TIPO_ERRO = "ERRO"

    def __init__(self, ast):
        self.ast = ast
        self.escopos_ativos = []
        self.tabela_simbolos = []
        self.erros = []

    def analyze(self):
        if not self.ast:
            return {"sucesso": False, "tabelaSimbolos": [], "erros": self.erros}

        logger.info("[SEMANTICO] Iniciando análise semântica (AST anotada + ciclo de vida).")
        self._entrar_escopo("global", self.ast.get("linha", 1), self.ast.get("linhaFim", 1))
        self._visitar(self.ast)
        self._sair_escopo(self.ast.get("linhaFim", 1), self.ast.get("colunaFim", 1))

        sucesso = len(self.erros) == 0
        logger.info(
            "[SEMANTICO] Concluído: sucesso=%s | simbolos=%d | erros=%d",
            sucesso,
            len(self.tabela_simbolos),
            len(self.erros),
        )
        return {
            "sucesso": sucesso,
            "tabelaSimbolos": self.tabela_simbolos,
            "erros": self.erros,
        }

    # --- Gerenciamento de Escopos e Ciclo de Vida ---
    def _entrar_escopo(self, nome_escopo, linha_inicio=1, linha_fim=1):
        nivel = len(self.escopos_ativos)
        self.escopos_ativos.append(
            {
                "nome": nome_escopo,
                "nivel": nivel,
                "linhaInicio": linha_inicio,
                "linhaFim": linha_fim,
                "simbolos": {},
            }
        )
        logger.debug("[SEMANTICO] Entrou no escopo '%s' (nível %d)", nome_escopo, nivel)

    def _sair_escopo(self, linha_fim=None, coluna_fim=1):
        if not self.escopos_ativos:
            return
        escopo = self.escopos_ativos.pop()
        lf = linha_fim if linha_fim is not None else escopo.get("linhaFim", 1)

        for simb in escopo["simbolos"].values():
            simb["linhaFimEscopo"] = lf
            simb["eventos"].append(
                {
                    "acao": "FIM_ESCOPO",
                    "linha": lf,
                    "coluna": coluna_fim,
                    "linhaFim": lf,
                    "colunaFim": coluna_fim,
                    "escopo": escopo["nome"],
                    "detalhe": (
                        "Fim do programa (escopo global encerrado)"
                        if escopo["nivel"] == 0
                        else f"Deixou de existir ao fechar '{escopo['nome']}'"
                    ),
                }
            )
        logger.debug(
            "[SEMANTICO] Saiu do escopo '%s' (nível %d)",
            escopo["nome"],
            escopo["nivel"],
        )

    def _escopo_atual(self):
        return self.escopos_ativos[-1]

    def _buscar_simbolo(self, nome):
        for escopo in reversed(self.escopos_ativos):
            if nome in escopo["simbolos"]:
                return escopo["simbolos"][nome]
        return None

    def _buscar_em_escopo_externo(self, nome):
        for escopo in reversed(self.escopos_ativos[:-1]):
            if nome in escopo["simbolos"]:
                return escopo["simbolos"][nome]
        return None

    def _tipo_etac(self, tipo):
        return self.TIPO_ETAC_MAP.get(tipo, tipo)

    def _eh_numerico(self, tipo):
        return tipo in self.TIPOS_NUMERICOS

    def _anotar_no(
        self,
        node,
        tipo_inferido=None,
        promocao=None,
        erro_sem=None,
        escopo_override=None,
        nivel_override=None,
    ):
        if not node:
            return
        escopo_atual = (
            self._escopo_atual()
            if self.escopos_ativos
            else {"nome": "global", "nivel": 0}
        )
        anot = node.setdefault("anotacaoSemantica", {})
        anot["escopo"] = (
            escopo_override if escopo_override is not None else escopo_atual["nome"]
        )
        anot["nivelEscopo"] = (
            nivel_override if nivel_override is not None else escopo_atual["nivel"]
        )
        if tipo_inferido is not None:
            anot["tipoInferido"] = tipo_inferido
            anot["tipoEtac"] = (
                None if tipo_inferido == self.TIPO_ERRO else self._tipo_etac(tipo_inferido)
            )
        if promocao is not None:
            anot["promocao"] = promocao
        if erro_sem is not None:
            anot["erroSem"] = erro_sem

    def _tipos_compativeis_atribuicao(self, tipo_alvo, tipo_valor):
        if tipo_valor == self.TIPO_ERRO or tipo_alvo == self.TIPO_ERRO:
            return True
        etac_alvo = self._tipo_etac(tipo_alvo)
        etac_valor = self._tipo_etac(tipo_valor)
        if etac_alvo == etac_valor:
            return True
        # Promoção implícita segura (widening): int/i32 -> float/f64
        if etac_alvo == "f64" and etac_valor == "i32":
            return True
        return False

    def _registrar_erro(self, node, regra, mensagem, explicacao, solucao, no_ast=None):
        linha = node.get("linha", 1) if node else 1
        coluna = node.get("coluna", 1) if node else 1
        linha_fim = node.get("linhaFim", linha) if node else linha
        coluna_fim = node.get("colunaFim", coluna) if node else coluna
        tipo_no = no_ast or (node.get("tipo", "PROGRAMA") if node else "PROGRAMA")

        self._anotar_no(node, erro_sem=regra)

        erro = {
            "tipo": "ERRO_SEMANTICO",
            "regra": regra,
            "linha": linha,
            "coluna": coluna,
            "linhaFim": linha_fim,
            "colunaFim": coluna_fim,
            "noAst": tipo_no,
            "mensagem": mensagem,
            "explicacao": explicacao,
            "solucao": solucao,
        }
        self.erros.append(erro)
        logger.warning("[SEMANTICO] %s (L%d:C%d): %s", regra, linha, coluna, mensagem)

    # --- Despacho de Nós da AST ---
    def _visitar(self, node):
        if not node:
            return self.TIPO_ERRO

        tipo = node.get("tipo")
        if tipo == "PROGRAMA":
            self._anotar_no(node)
            for filho in node.get("filhos", []):
                self._visitar(filho)
            return None

        if tipo == "DECLARACAO":
            return self._visitar_declaracao(node)

        if tipo == "ATRIBUICAO":
            return self._visitar_atribuicao(node)

        if tipo == "CONDICIONAL":
            return self._visitar_condicional(node)

        if tipo == "LACO":
            return self._visitar_laco(node)

        if tipo == "BLOCO":
            return self._visitar_bloco(node)

        if tipo == "RETORNO":
            return self._visitar_retorno(node)

        if tipo in ("ADICAO", "SUBTRACAO", "MULTIPLICACAO", "DIVISAO"):
            return self._visitar_operacao_aritmetica(node)

        if tipo == "COMPARACAO":
            return self._visitar_comparacao(node)

        if tipo == "NUMERO":
            return self._visitar_numero(node)

        if tipo == "VARIAVEL":
            return self._visitar_variavel(node)

        return self.TIPO_ERRO

    # --- Verificações Semânticas ---
    def _visitar_declaracao(self, node):
        atributos = node.get("atributos", {})
        tipo_decl = atributos.get("tipoDado")
        nome = atributos.get("nome")
        filhos = node.get("filhos", [])
        escopo_atual = self._escopo_atual()

        # 1. Bloqueia redeclaração no mesmo escopo
        if nome in escopo_atual["simbolos"]:
            anterior = escopo_atual["simbolos"][nome]
            self._anotar_no(node, tipo_inferido=tipo_decl)
            self._registrar_erro(
                node,
                regra="REDECLARACAO_NO_MESMO_ESCOPO",
                mensagem=(
                    f"Erro semântico na linha {node['linha']}, coluna {node['coluna']}: "
                    f"o identificador '{nome}' já foi declarado neste escopo ('{escopo_atual['nome']}') "
                    f"na linha {anterior['linha']}."
                ),
                explicacao=(
                    "A regra de unicidade exige que cada identificador seja declarado apenas uma vez "
                    "dentro do mesmo escopo."
                ),
                solucao=(
                    f"Renomeie a nova variável ou remova o tipo '{tipo_decl}' caso queira apenas "
                    f"atribuir um novo valor a '{nome}'."
                ),
            )
            return None

        # 2. Avalia expressão inicial antes de inserir o símbolo no escopo atual
        inicializado = False
        promocao = None
        if filhos:
            tipo_expr = self._visitar(filhos[0])
            inicializado = True
            if not self._tipos_compativeis_atribuicao(tipo_decl, tipo_expr):
                self._registrar_erro_incompatibilidade(
                    node, nome, tipo_decl, tipo_expr, contexto="declarada"
                )
            elif (
                tipo_expr != self.TIPO_ERRO
                and self._tipo_etac(tipo_decl) == "f64"
                and self._tipo_etac(tipo_expr) == "i32"
            ):
                promocao = "i32 → f64"

        self._anotar_no(node, tipo_inferido=tipo_decl, promocao=promocao)

        # 3. Registra sombreamento (shadowing) se houver símbolo homônimo em escopo externo
        simbolo_externo = self._buscar_em_escopo_externo(nome)
        sombreia_info = (
            f"{simbolo_externo['escopo']} (linha {simbolo_externo['linha']})"
            if simbolo_externo
            else None
        )

        simbolo = {
            "nome": nome,
            "tipo": tipo_decl,
            "tipoEtac": self._tipo_etac(tipo_decl),
            "escopo": escopo_atual["nome"],
            "nivelEscopo": escopo_atual["nivel"],
            "linha": node["linha"],
            "coluna": node["coluna"],
            "linhaFim": node.get("linhaFim", node["linha"]),
            "colunaFim": node.get("colunaFim", node["coluna"]),
            "linhaFimEscopo": escopo_atual.get("linhaFim", node["linha"]),
            "inicializado": inicializado,
            "usado": False,
            "sombreia": sombreia_info,
            "noAst": "DECLARACAO",
            "eventos": [
                {
                    "acao": "DECLARACAO",
                    "linha": node["linha"],
                    "coluna": node["coluna"],
                    "linhaFim": node.get("linhaFim", node["linha"]),
                    "colunaFim": node.get("colunaFim", node["coluna"]),
                    "escopo": escopo_atual["nome"],
                    "detalhe": (
                        f"Nasceu como {tipo_decl} ({self._tipo_etac(tipo_decl)}) já inicializada"
                        if inicializado
                        else f"Nasceu como {tipo_decl} ({self._tipo_etac(tipo_decl)}) sem valor inicial"
                    ),
                }
            ],
        }

        escopo_atual["simbolos"][nome] = simbolo
        self.tabela_simbolos.append(simbolo)
        return None

    def _visitar_atribuicao(self, node):
        nome = node.get("atributos", {}).get("nome")
        filhos = node.get("filhos", [])
        tipo_expr = self._visitar(filhos[0]) if filhos else self.TIPO_ERRO

        simbolo = self._buscar_simbolo(nome)
        if not simbolo:
            self._anotar_no(node, tipo_inferido=self.TIPO_ERRO)
            self._registrar_erro(
                node,
                regra="IDENTIFICADOR_NAO_DECLARADO",
                mensagem=(
                    f"Erro semântico na linha {node['linha']}, coluna {node['coluna']}: "
                    f"o identificador '{nome}' recebeu uma atribuição, mas não foi declarado "
                    f"neste escopo nem em escopos externos."
                ),
                explicacao=(
                    "A regra da linguagem exige que todo identificador seja declarado com um tipo "
                    "antes de receber valores."
                ),
                solucao=f"Declare a variável '{nome}' antes desta linha (ex.: 'int {nome} = ...;').",
            )
            return None

        promocao = None
        if not self._tipos_compativeis_atribuicao(simbolo["tipo"], tipo_expr):
            self._registrar_erro_incompatibilidade(
                node, nome, simbolo["tipo"], tipo_expr, contexto="declarada"
            )
        elif (
            tipo_expr != self.TIPO_ERRO
            and self._tipo_etac(simbolo["tipo"]) == "f64"
            and self._tipo_etac(tipo_expr) == "i32"
        ):
            promocao = "i32 → f64"

        self._anotar_no(node, tipo_inferido=simbolo["tipo"], promocao=promocao)

        era_inicializado = simbolo["inicializado"]
        simbolo["inicializado"] = True
        simbolo["eventos"].append(
            {
                "acao": "ATRIBUICAO",
                "linha": node["linha"],
                "coluna": node["coluna"],
                "linhaFim": node.get("linhaFim", node["linha"]),
                "colunaFim": node.get("colunaFim", node["coluna"]),
                "escopo": self._escopo_atual()["nome"],
                "detalhe": (
                    "Recebeu valor inicial"
                    if not era_inicializado
                    else f"Valor atualizado ({'promoção ' + promocao if promocao else simbolo['tipoEtac']})"
                ),
            }
        )
        return None

    def _registrar_erro_incompatibilidade(
        self, node, nome, tipo_alvo, tipo_valor, contexto="declarada"
    ):
        etac_alvo = self._tipo_etac(tipo_alvo)
        etac_valor = self._tipo_etac(tipo_valor)

        if etac_alvo == "i32" and etac_valor == "f64":
            explicacao = (
                f"A linguagem não permite atribuir valores decimais ('{tipo_valor}' / f64) a uma variável "
                f"inteira ('{tipo_alvo}' / i32) sem conversão explícita, pois haveria perda de precisão."
            )
            solucao = (
                f"Altere o tipo de '{nome}' para 'float' (ou 'f64'), ou utilize uma expressão inteira."
            )
        elif etac_alvo == "bool":
            explicacao = (
                f"Variáveis do tipo 'bool' só podem receber expressões lógicas/relacionais "
                f"(como 'a < b' ou 'x == 0'), não valores do tipo '{tipo_valor}'."
            )
            solucao = (
                f"Atribua uma comparação booleana a '{nome}' ou altere seu tipo para '{tipo_valor}'."
            )
        else:
            explicacao = (
                f"O tipo da expressão ('{tipo_valor}' / {etac_valor}) não é compatível com o tipo "
                f"declarado da variável ('{tipo_alvo}' / {etac_alvo})."
            )
            solucao = (
                f"Ajuste a expressão para produzir um valor compatível com '{tipo_alvo}' ou altere o tipo de '{nome}'."
            )

        self._registrar_erro(
            node,
            regra="TIPO_INCOMPATIVEL_ATRIBUICAO",
            mensagem=(
                f"Erro semântico na linha {node['linha']}, coluna {node['coluna']}: "
                f"a variável '{nome}' foi {contexto} como '{tipo_alvo}', mas recebeu uma expressão "
                f"do tipo '{tipo_valor}'."
            ),
            explicacao=explicacao,
            solucao=solucao,
        )

    def _visitar_condicional(self, node):
        self._anotar_no(node)
        filhos = node.get("filhos", [])
        if not filhos:
            return None

        cond_node = filhos[0]
        tipo_cond = self._visitar(cond_node)
        if tipo_cond != self.TIPO_ERRO and self._tipo_etac(tipo_cond) != "bool":
            self._anotar_no(node, erro_sem="CONDICAO_NAO_BOOLEANA")
            self._registrar_erro(
                cond_node,
                regra="CONDICAO_NAO_BOOLEANA",
                mensagem=(
                    f"Erro semântico na linha {cond_node['linha']}, coluna {cond_node['coluna']}: "
                    f"a condição do 'if' deve ser do tipo 'bool', mas foi encontrada uma expressão "
                    f"do tipo '{tipo_cond}'."
                ),
                explicacao=(
                    "Estruturas condicionais exigem uma expressão booleana resultante de um operador "
                    "relacional (==, !=, <, >, <=, >=) ou de uma variável do tipo 'bool'."
                ),
                solucao="Utilize uma comparação na condição, por exemplo: 'if (x > 0) { ... }'.",
                no_ast="CONDICIONAL",
            )

        for bloco in filhos[1:]:
            self._visitar(bloco)
        return None

    def _visitar_laco(self, node):
        self._anotar_no(node)
        filhos = node.get("filhos", [])
        if not filhos:
            return None

        cond_node = filhos[0]
        tipo_cond = self._visitar(cond_node)
        if tipo_cond != self.TIPO_ERRO and self._tipo_etac(tipo_cond) != "bool":
            self._anotar_no(node, erro_sem="CONDICAO_NAO_BOOLEANA")
            self._registrar_erro(
                cond_node,
                regra="CONDICAO_NAO_BOOLEANA",
                mensagem=(
                    f"Erro semântico na linha {cond_node['linha']}, coluna {cond_node['coluna']}: "
                    f"a condição do 'while' deve ser do tipo 'bool', mas foi encontrada uma expressão "
                    f"do tipo '{tipo_cond}'."
                ),
                explicacao=(
                    "Laços 'while' exigem uma condição booleana válida para controlar a repetição."
                ),
                solucao="Substitua a condição por uma expressão relacional, por exemplo: 'while (i < 10) { ... }'.",
                no_ast="LACO",
            )

        if len(filhos) > 1:
            self._visitar(filhos[1])
        return None

    def _visitar_bloco(self, node):
        contexto = node.get("atributos", {}).get("contexto", "bloco")
        nome_escopo = f"{contexto} (linha {node['linha']})"
        linha_fim = node.get("linhaFim", node["linha"])
        coluna_fim = node.get("colunaFim", node.get("coluna", 1))

        self._entrar_escopo(nome_escopo, node["linha"], linha_fim)
        self._anotar_no(node)
        for filho in node.get("filhos", []):
            self._visitar(filho)
        self._sair_escopo(linha_fim, coluna_fim)
        return None

    def _visitar_retorno(self, node):
        filhos = node.get("filhos", [])
        tipo_ret = self._visitar(filhos[0]) if filhos else None
        self._anotar_no(node, tipo_inferido=tipo_ret)
        return None

    def _visitar_operacao_aritmetica(self, node):
        op = node.get("atributos", {}).get("operador", "?")
        filhos = node.get("filhos", [])
        tipo_esq = self._visitar(filhos[0])
        tipo_dir = self._visitar(filhos[1])

        if tipo_esq == self.TIPO_ERRO or tipo_dir == self.TIPO_ERRO:
            self._anotar_no(node, tipo_inferido=self.TIPO_ERRO)
            return self.TIPO_ERRO

        if not self._eh_numerico(tipo_esq) or not self._eh_numerico(tipo_dir):
            self._anotar_no(node, tipo_inferido=self.TIPO_ERRO)
            self._registrar_erro(
                node,
                regra="OPERANDOS_ARITMETICOS_INVALIDOS",
                mensagem=(
                    f"Erro semântico na linha {node['linha']}, coluna {node['coluna']}: "
                    f"o operador aritmético '{op}' exige operandos numéricos, mas recebeu "
                    f"'{tipo_esq}' e '{tipo_dir}'."
                ),
                explicacao=(
                    "Operações aritméticas (+, -, *, /) só podem ser aplicadas a valores inteiros "
                    "(int/i32) ou reais (float/f64), não a valores booleanos."
                ),
                solucao=f"Garanta que ambos os lados do operador '{op}' sejam expressões numéricas.",
            )
            return self.TIPO_ERRO

        esq_float = tipo_esq in self.TIPOS_FLUTUANTES
        dir_float = tipo_dir in self.TIPOS_FLUTUANTES
        if esq_float or dir_float:
            promocao = "i32 → f64" if (esq_float != dir_float) else None
            self._anotar_no(node, tipo_inferido="float", promocao=promocao)
            return "float"

        self._anotar_no(node, tipo_inferido="int")
        return "int"

    def _visitar_comparacao(self, node):
        op = node.get("atributos", {}).get("operador", "?")
        filhos = node.get("filhos", [])
        tipo_esq = self._visitar(filhos[0])
        tipo_dir = self._visitar(filhos[1])

        if tipo_esq == self.TIPO_ERRO or tipo_dir == self.TIPO_ERRO:
            self._anotar_no(node, tipo_inferido=self.TIPO_ERRO)
            return self.TIPO_ERRO

        if op in ("<", ">", "<=", ">="):
            if not self._eh_numerico(tipo_esq) or not self._eh_numerico(tipo_dir):
                self._anotar_no(node, tipo_inferido=self.TIPO_ERRO)
                self._registrar_erro(
                    node,
                    regra="OPERANDOS_RELACIONAIS_INVALIDOS",
                    mensagem=(
                        f"Erro semântico na linha {node['linha']}, coluna {node['coluna']}: "
                        f"o operador relacional '{op}' exige operandos numéricos, mas recebeu "
                        f"'{tipo_esq}' e '{tipo_dir}'."
                    ),
                    explicacao=(
                        "Comparações de ordenação (<, >, <=, >=) só fazem sentido entre valores "
                        "numéricos (int/i32 ou float/f64)."
                    ),
                    solucao=f"Compare apenas valores numéricos ao utilizar '{op}'.",
                )
                return self.TIPO_ERRO
            promocao = (
                "i32 → f64"
                if (tipo_esq in self.TIPOS_FLUTUANTES) != (tipo_dir in self.TIPOS_FLUTUANTES)
                else None
            )
            self._anotar_no(node, tipo_inferido="bool", promocao=promocao)
            return "bool"

        ambos_numericos = self._eh_numerico(tipo_esq) and self._eh_numerico(tipo_dir)
        ambos_bool = (
            self._tipo_etac(tipo_esq) == "bool" and self._tipo_etac(tipo_dir) == "bool"
        )
        if not (ambos_numericos or ambos_bool):
            self._anotar_no(node, tipo_inferido=self.TIPO_ERRO)
            self._registrar_erro(
                node,
                regra="OPERANDOS_RELACIONAIS_INVALIDOS",
                mensagem=(
                    f"Erro semântico na linha {node['linha']}, coluna {node['coluna']}: "
                    f"não é possível comparar '{tipo_esq}' com '{tipo_dir}' usando '{op}'."
                ),
                explicacao=(
                    "Os operadores '==' e '!=' exigem que os dois lados sejam comparáveis "
                    "(ambos numéricos ou ambos booleanos)."
                ),
                solucao="Compare expressões do mesmo domínio de tipo.",
            )
            return self.TIPO_ERRO

        self._anotar_no(node, tipo_inferido="bool")
        return "bool"

    def _visitar_numero(self, node):
        categoria = node.get("atributos", {}).get("categoria", "LITERAL_INTEIRO")
        tipo = "float" if categoria in ("LITERAL_FLOAT", "LITERAL_REAL") else "int"
        self._anotar_no(node, tipo_inferido=tipo)
        return tipo

    def _visitar_variavel(self, node):
        nome = node.get("atributos", {}).get("nome")
        simbolo = self._buscar_simbolo(nome)

        if not simbolo:
            self._anotar_no(node, tipo_inferido=self.TIPO_ERRO)
            self._registrar_erro(
                node,
                regra="IDENTIFICADOR_NAO_DECLARADO",
                mensagem=(
                    f"Erro semântico na linha {node['linha']}, coluna {node['coluna']}: "
                    f"o identificador '{nome}' foi usado, mas não foi declarado neste escopo "
                    f"nem em escopos externos."
                ),
                explicacao=(
                    "A regra da linguagem exige que todo identificador seja declarado antes de ser lido "
                    "em uma expressão."
                ),
                solucao=f"Declare '{nome}' antes de usá-lo (ex.: 'int {nome} = 0;').",
            )
            return self.TIPO_ERRO

        simbolo["usado"] = True
        simbolo["eventos"].append(
            {
                "acao": "LEITURA",
                "linha": node["linha"],
                "coluna": node["coluna"],
                "linhaFim": node.get("linhaFim", node["linha"]),
                "colunaFim": node.get("colunaFim", node["coluna"]),
                "escopo": self._escopo_atual()["nome"],
                "detalhe": (
                    "Lida antes de ser inicializada (⚠ erro)"
                    if not simbolo["inicializado"]
                    else f"Lida em expressão ({simbolo['tipoEtac']})"
                ),
            }
        )

        self._anotar_no(node, tipo_inferido=simbolo["tipo"])

        if not simbolo["inicializado"]:
            self._registrar_erro(
                node,
                regra="VARIAVEL_NAO_INICIALIZADA",
                mensagem=(
                    f"Erro semântico na linha {node['linha']}, coluna {node['coluna']}: "
                    f"a variável '{nome}' foi usada antes de receber um valor inicial."
                ),
                explicacao=(
                    "Ler uma variável declarada sem valor inicial pode gerar comportamento indefinido."
                ),
                solucao=(
                    f"Inicialize '{nome}' na declaração (ex.: '{simbolo['tipo']} {nome} = 0;') "
                    f"ou atribua um valor antes de usá-la."
                ),
            )

        return simbolo["tipo"]