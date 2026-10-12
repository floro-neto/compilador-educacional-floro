# Software Educacional de Compiladores — Mini-C

Projeto prático desenvolvido para a disciplina de Teoria dos Compiladores. O objetivo é construir uma ferramenta educacional e interativa para ilustrar as etapas de compilação (análise léxica, sintática, semântica e geração de código intermediário).

---

## 1. Escolha da Linguagem-Alvo e Delimitação de Escopo

### 1.1 Linguagem Escolhida
A linguagem escolhida para o compilador educacional é **Mini-C**, um subconjunto estrito da linguagem C.

### 1.2 Justificativa da Escolha
1. **Didática e Padrão da Disciplina:** A gramática da linguagem C é o modelo canônico no estudo de compiladores, permitindo demonstrar diretamente árvores de derivação, tabelas de símbolos e regras de produção sem a complexidade de indentação sintática (como no Python).
2. **Gramática Livre de Contexto Clara:** Possui terminadores explícitos (`;`) e delimitadores de bloco (`{ }`), o que simplifica a visualização gráfica da Análise Sintática para estudantes.
3. **Tipagem Estática:** Permite demonstrar com fidelidade checagens semânticas clássicas (compatibilidade de tipos, declaração prévia de variáveis e escopos).

### 1.3 Subconjunto Delimitado (Escopo Inicial)
O compilador analisará:
* **Tipos Primitivos:** `int` e `float`.
* **Declaração e Inicialização de Variáveis:** Ex.: `int total = 0;`, `float taxa;`.
* **Expressões Aritméticas:** Operadores `+`, `-`, `*`, `/` com suporte a parênteses e precedência matemática formal.
* **Estrutura de Controle Condicional:** Estrutura `if` / `else`.
* **Comentários:** Comentários de linha única (`//`).

---

## 2. Estrutura do Repositório

```text
├── backend/
│   ├── app/
│   │   └── main.py          # Ponto de entrada FastAPI com rota /api/hello
│   ├── Dockerfile           # Imagem base Python 3.11
│   └── requirements.txt     # Dependências (FastAPI, Uvicorn)
├── frontend/
│   ├── src/
│   │   ├── index.html       # Interface visual do projeto
│   │   ├── style.css        # Estilos modernos da aplicação
│   │   └── script.js        # Consumo assíncrono do backend
│   ├── Dockerfile           # Imagem Nginx Alpine
│   └── nginx.conf           # Configuração de rotas estáticas
├── docker-compose.yml       # Orquestração dos serviços frontend e backend
├── .gitignore
└── README.md