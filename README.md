# TAC to Stack Playground — Compilador Educacional

[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-API-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Nginx](https://img.shields.io/badge/Nginx-Alpine-009639?logo=nginx&logoColor=white)](https://nginx.org/)
[![Pytest](https://img.shields.io/badge/Pytest-Testing-0A9EDC?logo=pytest&logoColor=white)](https://docs.pytest.org/)

---

## 1. Sobre o Projeto

Software educacional concebido como trabalho prático da disciplina de **Compiladores**. O projeto é fundamentado no artigo acadêmico **TAC to Stack Playground**. 

O objetivo é criar um ambiente web interativo onde alunos possam programar em **Mini-C**, que será traduzido para **ETAC** (Extended Three-Address Code) e, por fim, executado visualmente em uma Máquina de Pilha (Stack Machine).

### 1.1 Escopo da Etapa Atual (Etapa 3)
Nesta terceira fase, o foco é a implementação do **Analisador Léxico (Scanner)**:
* **Diferencial:** Interface didática com guia rápido embutido (tutorial inicial para o aluno) e animação visual passo a passo da tokenização para suprir a lacuna de abstração de ferramentas comuns.
* Tokenização completa e documentada de palavras reservadas, identificadores, literais, operadores e delimitadores do subconjunto da linguagem.
* Tratamento defensivo de erros léxicos: o sistema identifica caracteres inválidos, reporta a linha e coluna exata, mas não interrompe a análise, permitindo mapear múltiplos erros.

---

## 1.2 Escopo Léxico (Subconjunto Mini-C / ETAC)

O scanner (analisador léxico) foi construído e testado para reconhecer exclusivamente o seguinte subconjunto de regras:

| Categoria | Exemplos | Tratamento pelo Scanner (Regras) |
| :--- | :--- | :--- |
| **Palavras Reservadas** | `int`, `float`, `i32`, `f64`, `bool`, `if`, `else`, `while`, `return` | Classificadas como `PALAVRA_RESERVADA` após casar com a RegEx de identificadores e verificar dicionário. |
| **Identificadores** | `numero`, `resultado`, `_var1` | `[a-zA-Z_][a-zA-Z0-9_]*` (Não pode iniciar com números). |
| **Literais Reais (Float)** | `3.14`, `0.5` | `\d+\.\d+` (Possuem precedência de avaliação sobre os inteiros). |
| **Literais Inteiros** | `10`, `0`, `42` | `\d+` |
| **Operadores** | `+`, `-`, `*`, `/`, `=`, `==`, `<`, `>`, `<=`, `>=`, `!=` | Verificação exata (Regex greedy prioriza operadores compostos). |
| **Delimitadores** | `(`, `)`, `{`, `}`, `;`, `,` | Classificados como caracteres de bloco e pontuação de fim de instrução. |
| **Comentários** | `// linha` e `/* bloco */` | Capturados, mas descartados; não geram tokens finais. |
| **Espaços em Branco** | ` `, `\t`, `\n`, `\r` | Descartados; utilizados apenas para computar a progressão de linha e coluna. |
| **Caracteres Inválidos** | `@`, `#`, `$` | Geram objeto `ERRO_LEXICO` informando a localização exata, sem paralisar o scanner. |

---

## 1.3 Contrato de Comunicação da API (Atualizado)

O processamento é acionado através da rota `POST /api/analyze`. 

**Requisição (JSON):**
```json
{
  "codigo": "int x = 10 @;"
}

Resposta do Backend (Exemplo com Tokens e Erros combinados):

{
  "sucesso": false,
  "mensagem": "Erros léxicos encontrados.",
  "tokens": [
    { "tipo": "PALAVRA_RESERVADA", "lexema": "int", "linha": 1, "coluna": 1 },
    { "tipo": "IDENTIFICADOR", "lexema": "x", "linha": 1, "coluna": 5 },
    { "tipo": "OPERADOR", "lexema": "=", "linha": 1, "coluna": 7 },
    { "tipo": "LITERAL_INTEIRO", "lexema": "10", "linha": 1, "coluna": 9 }
  ],
  "erros": [
    { "tipo": "ERRO_LEXICO", "lexema": "@", "linha": 1, "coluna": 12, "mensagem": "Caractere não reconhecido: '@'" }
  ]
}
```json

## 2. Linguagem-Alvo e Delimitação

A linguagem de entrada é o **Mini-C**, que será posteriormente mapeada para as tipagens do ETAC (`i32`, `f64`, `bool`).

### O compilador processará as seguintes construções:

* **Tipos de Dados:** Inteiros e ponto flutuante.
* **Declaração e Inicialização:** Ex.: `int total = 10;`, `float taxa = 3.14;`.
* **Atribuição e Expressões Aritméticas:** Operadores `+`, `-`, `*`, `/` respeitando a precedência padrão.
* **Estrutura Condicional:** Blocos de fluxo de controle `if`.

---

## 3. Arquitetura da Solução

A aplicação é dividida em dois microsserviços desacoplados e conteinerizados:

```text
[ Navegador Web ]
       │
       ▼  HTTP (Porta 3000)
┌───────────────────────────────┐
│           FRONTEND            │
│  Servidor Nginx (Alpine)      │
│  Editor, Seletor de Exemplos  │
└──────────────┬────────────────┘
               │  Requisição Assíncrona (JSON POST)
               ▼  HTTP REST (Porta 8000)
┌───────────────────────────────┐
│           BACKEND             │
│  FastAPI + Pydantic + Pytest  │
│  Pipeline de Validação        │
└───────────────────────────────┘
```

---

## 4. Estrutura do Repositório

```plaintext
compilador-educacional/
├── backend/
│   ├── app/
│   │   ├── __init__.py      # Reconhecimento do pacote Python
│   │   ├── main.py          # API, Contratos Pydantic e Lógica
│   │   └── test_main.py     # Suíte de testes automatizados (Pytest)
│   ├── Dockerfile
│   └── requirements.txt     # Dependências (FastAPI, Pytest, etc)
├── docs/
│   └── registro_testes.md   # Relatório oficial de execução dos testes
├── frontend/
│   ├── src/                 # HTML, CSS moderno e Lógica JS do Editor
│   ├── Dockerfile
│   └── nginx.conf
├── docker-compose.yml       # Orquestração dos serviços
└── README.md
```

---

## 5. Interface e Exemplos de Código

A interface web fornece exemplos pré-carregados para facilitar a experimentação com o subconjunto de linguagem:

1. **Exemplo 1 (Declaração de Variáveis):** Ilustra declarações básicas que gerarão inferência estática voltada aos tipos ETAC.
2. **Exemplo 2 (Operadores Aritméticos):** Cálculos que serão convertidos em subexpressões lineares.
3. **Exemplo 3 (Controle de Fluxo):** Estrutura condicional (`if`) para demonstrar comandos de desvio futuro em máquina de pilha.

---

## 6. Contrato de Comunicação (API REST)

O processamento é acionado através da rota `POST /api/analyze`. O sistema trata ativamente erros HTTP 400 (códigos vazios) e HTTP 422 (campos ausentes).

**Requisição (JSON):**

```json
{
  "codigo": "int numero = 10;"
}
```

**Resposta de Sucesso Esperada (HTTP 200 - JSON):**

```json
{
  "mensagem": "Código recebido com sucesso.",
  "recebido": true,
  "linhas_identificadas": 1
}
```

---

## 7. Comandos de Inicialização e Uso

### 7.1 Pré-requisitos
* Docker Engine (v20+)
* Docker Compose (v2+)

### 7.2 Construir e Iniciar
Na raiz do projeto, execute:

```bash
docker compose up --build -d
```

### 7.3 Acesso
* **Aplicação (Editor):** http://localhost:3000
* **API e Documentação OpenAPI:** http://localhost:8000/docs

---

## 8. Testes Automatizados

Conforme exigido nas diretrizes de engenharia de software, o projeto possui testes contínuos:

* **Integração:** Validação da recepção de payloads REST.
* **Validação Unitária:** Bloqueio de submissão de payloads vazios ou compostos apenas de espaços.
* **Regressão:** Validação do endpoint raiz para garantir a saúde geral do servidor.

**Para rodar os testes localmente via Docker:**  
Com os contêineres rodando, execute:

```bash
docker compose exec backend pytest app/test_main.py -v
```

O relatório detalhado das últimas execuções, falhas e correções está disponível no arquivo `docs/registro_testes.md`.

---

## 9. Roteiro de Validação de Instalação Limpa

Para simular o cenário de avaliação em uma máquina zerada e garantir que não existem dependências ocultas:

1. Desmonte completamente o ambiente e limpe os volumes:
   ```bash
   docker compose down -v --rmi local
   ```
2. Reconstrua sem utilizar caches anteriores:
   ```bash
   docker compose build --no-cache
   ```
3. Suba os serviços:
   ```bash
   docker compose up -d
   ```
4. Verifique a saúde do sistema rodando a suíte de testes (instrução da seção 8). Se todos os testes passarem (`PASSED`), a instalação limpa foi um sucesso.

---

## 10. Limitações da Versão Atual

* A aplicação valida a presença física do código (rejeita strings vazias) e o formato JSON da requisição.
* A análise léxica (scanner) e a construção da árvore sintática (AST) ainda não estão conectadas à rota de resposta. Isso será abordado de forma incremental nas próximas etapas, onde o código será convertido definitivamente para o modelo ETAC.docker compose down