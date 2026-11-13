from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from fastapi.responses import JSONResponse
from app.scanner import Scanner
from app.parser import Parser

# 1. INICIALIZAÇÃO DO APP - Esta é a linha que estava faltando!
app = FastAPI(
    title="TAC to Stack Playground API",
    description="Backend para o compilador educacional Mini-C para ETAC",
    version="4.0.0"
)

# 2. Configuração de CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class CodePayload(BaseModel):
    codigo: str

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"sucesso": False, "mensagem": "Erro interno inesperado no servidor."}
    )

@app.get("/api/hello")
def get_hello():
    return {"message": "Hello, World!", "status": "Backend online"}

@app.post("/api/analyze")
def analyze_code(payload: CodePayload):
    codigo_limpo = payload.codigo.strip()
    
    if not codigo_limpo:
        raise HTTPException(
            status_code=400, 
            detail="Informe um código-fonte válido antes de solicitar a análise."
        )
        
    scanner = Scanner(codigo_limpo)
    scanner.tokenize()
    lexico_sucesso = len(scanner.erros) == 0
    
    response = {
        "lexico": {
            "sucesso": lexico_sucesso,
            "tokens": scanner.tokens,
            "erros": scanner.erros
        },
        "sintatico": {
            "sucesso": False,
            "ast": None,
            "erros": []
        }
    }
    
    if lexico_sucesso and scanner.tokens:
        parser = Parser(scanner.tokens)
        ast = parser.parse()
        sintatico_sucesso = len(parser.erros) == 0
        
        response["sintatico"]["sucesso"] = sintatico_sucesso
        if sintatico_sucesso:
            response["sintatico"]["ast"] = ast
        else:
            response["sintatico"]["erros"] = parser.erros
            
    return response