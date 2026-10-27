import re

# Definição do subconjunto léxico do Mini-C / ETAC
KEYWORDS = {"int", "float", "if", "else", "while", "return", "i32", "f64", "bool"}

TOKEN_REGEX = [
    ("COMENTARIO_BLOCO", r"/\*.*?\*/"),
    ("COMENTARIO_LINHA", r"//.*"),
    ("LITERAL_FLOAT", r"\d+\.\d+"),
    ("LITERAL_INTEIRO", r"\d+"),
    ("OPERADOR", r"==|!=|<=|>=|<|>|\+|-|\*|/|="),
    ("DELIMITADOR", r"\(|\)|\{|\}|;|,"),
    ("IDENTIFICADOR", r"[a-zA-Z_][a-zA-Z0-9_]*"),
    ("ESPACO", r"[ \t\n\r]+"),
]

class Scanner:
    def __init__(self, code: str):
        self.code = code
        self.pos = 0
        self.linha = 1
        self.coluna = 1
        self.tokens = []
        self.erros = []

    def tokenize(self):
        while self.pos < len(self.code):
            match = None
            
            # Tenta casar o código restante com alguma regra
            for token_type, regex in TOKEN_REGEX:
                pattern = re.compile(regex, re.DOTALL if token_type == "COMENTARIO_BLOCO" else 0)
                match = pattern.match(self.code, self.pos)
                
                if match:
                    lexema = match.group(0)
                    
                    # Atualiza linha e coluna para o próximo token
                    linhas_no_lexema = lexema.count('\n')
                    
                    # Processa tokens válidos (ignora espaços e comentários)
                    if token_type not in ["ESPACO", "COMENTARIO_LINHA", "COMENTARIO_BLOCO"]:
                        final_type = token_type
                        # Verifica se o identificador é uma palavra reservada
                        if token_type == "IDENTIFICADOR" and lexema in KEYWORDS:
                            final_type = "PALAVRA_RESERVADA"
                            
                        self.tokens.append({
                            "tipo": final_type,
                            "lexema": lexema,
                            "linha": self.linha,
                            "coluna": self.coluna
                        })
                    
                    self._atualizar_posicao(lexema, linhas_no_lexema)
                    self.pos = match.end()
                    break
            
            # Se nenhum regex casou, é um erro léxico (caractere inválido)
            if not match:
                char_invalido = self.code[self.pos]
                self.erros.append({
                    "tipo": "ERRO_LEXICO",
                    "lexema": char_invalido,
                    "linha": self.linha,
                    "coluna": self.coluna,
                    "mensagem": f"Caractere não reconhecido: '{char_invalido}'"
                })
                self.coluna += 1
                self.pos += 1

    def _atualizar_posicao(self, lexema: str, linhas: int):
        if linhas > 0:
            self.linha += linhas
            self.coluna = len(lexema) - lexema.rfind('\n')
        else:
            self.coluna += len(lexema)