from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="Compilador Educacional - Mini-C API",
    description="Backend para análise léxica, sintática e semântica de Mini-C",
    version="1.0.0"
)

# Configuração de CORS para permitir requisições do frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def root():
    return {"status": "ok", "message": "Backend do Compilador Educacional ativo"}

@app.get("/api/hello")
def get_hello():
    return {
        "message": "Hello, World!",
        "module": "Compilador Educacional (Mini-C)",
        "status": "Conexão Frontend-Backend estabelecida com sucesso"
    }