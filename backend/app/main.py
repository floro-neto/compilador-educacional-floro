from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from fastapi.responses import JSONResponse
from app.scanner import Scanner

app = FastAPI(
    title="TAC to Stack Playground API",
    description="Backend para o compilador educacional Mini-C para ETAC",
    version="3.0.0"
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
        
    # Executa a Análise Léxica (Etapa 3)
    scanner = Scanner(codigo_limpo)
    scanner.tokenize()
    
    sucesso = len(scanner.erros) == 0
    
    return {
        "sucesso": sucesso,
        "mensagem": "Análise léxica concluída." if sucesso else "Erros léxicos encontrados.",
        "tokens": scanner.tokens,
        "erros": scanner.erros
    }