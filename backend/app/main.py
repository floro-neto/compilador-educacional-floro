from collections import Counter
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from fastapi.responses import JSONResponse
from app.scanner import Scanner
from app.parser import Parser

MAX_CODE_LENGTH = 20000

app = FastAPI(
    title="TAC to Stack Playground API",
    description="Backend para o compilador educacional Mini-C para ETAC",
    version="4.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class CodePayload(BaseModel):
    codigo: str


def _enriquecer_erros_lexicos(erros):
    enriquecidos = []
    for err in erros:
        lexema = err.get("lexema", "")
        item = dict(err)
        item.setdefault(
            "regra_ebnf",
            "Alfabeto Mini-C: letras, dígitos, operadores (+ - * / = == != < > <= >=) e delimitadores ( ) { } ; ,",
        )
        item.setdefault(
            "explicacao",
            f"O caractere '{lexema}' não pertence ao alfabeto léxico reconhecido pelo subconjunto Mini-C.",
        )
        item.setdefault(
            "solucao",
            f"Remova o símbolo '{lexema}' ou substitua por um operador, delimitador ou identificador válido.",
        )
        enriquecidos.append(item)
    return enriquecidos


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"sucesso": False, "mensagem": "Erro interno inesperado no servidor."},
    )


@app.get("/api/hello")
def get_hello():
    return {"message": "Hello, World!", "status": "Backend online"}


@app.post("/api/analyze")
def analyze_code(payload: CodePayload):
    if not payload.codigo.strip():
        raise HTTPException(
            status_code=400,
            detail="Informe um código-fonte válido antes de solicitar a análise.",
        )

    if len(payload.codigo) > MAX_CODE_LENGTH:
        raise HTTPException(
            status_code=400,
            detail=f"O código excede o limite de {MAX_CODE_LENGTH} caracteres suportado pela interface.",
        )

    codigo_normalizado = payload.codigo.replace("\r\n", "\n")

    # Etapa 3: Análise Léxica (Scanner preservado)
    scanner = Scanner(codigo_normalizado)
    scanner.tokenize()
    lexico_sucesso = len(scanner.erros) == 0
    contagem_tokens = dict(Counter(t["tipo"] for t in scanner.tokens))
    erros_lexicos = _enriquecer_erros_lexicos(scanner.erros)

    response = {
        "lexico": {
            "sucesso": lexico_sucesso,
            "tokens": scanner.tokens,
            "contagem": contagem_tokens,
            "erros": erros_lexicos,
        },
        "sintatico": {
            "sucesso": False,
            "ast": None,
            "erros": [],
        },
    }

    # Etapa 4: Análise Sintática (só executa se não houver erros léxicos)
    if lexico_sucesso:
        parser = Parser(scanner.tokens)
        ast = parser.parse()
        sintatico_sucesso = len(parser.erros) == 0

        response["sintatico"]["sucesso"] = sintatico_sucesso
        if sintatico_sucesso:
            response["sintatico"]["ast"] = ast
        else:
            response["sintatico"]["erros"] = parser.erros

    return response