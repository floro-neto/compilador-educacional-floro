from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from fastapi.responses import JSONResponse

app = FastAPI(
    title="TAC to Stack Playground API",
    description="Backend para o compilador educacional Mini-C para ETAC",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Contrato de Entrada (JSON)
class CodePayload(BaseModel):
    codigo: str

# Tratamento genérico de erro interno
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"mensagem": "Erro interno inesperado no servidor.", "recebido": False}
    )

@app.get("/api/hello")
def get_hello():
    return {
        "message": "Hello, World!",
        "status": "Backend online e preparado para compilação"
    }

@app.post("/api/analyze")
def analyze_code(payload: CodePayload):
    # Validação 1: Remove espaços em branco das pontas
    codigo_limpo = payload.codigo.strip()
    
    # Validação 2: Verifica se a string ficou vazia
    if not codigo_limpo:
        raise HTTPException(
            status_code=400, 
            detail="Informe um código-fonte válido antes de solicitar a análise."
        )
        
    # O processamento léxico/sintático será inserido aqui na Etapa 3.
    # Por enquanto, retorna a confirmação do contrato.
    return {
        "mensagem": "Código recebido com sucesso.",
        "recebido": True,
        "linhas_identificadas": len(codigo_limpo.splitlines())
    }