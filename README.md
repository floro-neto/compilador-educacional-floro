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

### 1.1 Escopo da Etapa Atual (Etapa 5 — Análise Semântica e Diferenciais Didáticos)
Na quinta etapa, o compilador consolidou o pipeline completo de análise (**Análise Léxica → Análise Sintática → Análise Semântica**) com foco em transparência didática:
* **Analisador Semântico por Percorrimento da AST (*tree walk* em passada única):** valida declarações, redeclarações, escopos aninhados, sombreamento (*shadowing*), compatibilidade de tipos, condições booleanas e leitura de variáveis não inicializadas.
* **Tabela de Símbolos Interativa:** construída sobre uma pilha de escopos e exibida por escopo na interface, com mapeamento direto de tipos **Mini-C → ETAC** (`int`/`i32` → `i32`, `float`/`f64` → `f64`, `bool` → `bool`).
* **Diferenciais Didáticos (Novidade do Trabalho):** rastreabilidade cruzada (**Código ↔ Tokens ↔ AST ↔ Tabela de Símbolos**), diferenciação acessível entre erros léxicos (`✖`), sintáticos (`▲`) e semânticos (`◆`), **Tutorial Guiado** em 8 passos com reposicionamento animado (FLIP) e **Hub "Sobre Compiladores"** com **Modo Teórico** expandido e **Modo Mágico** (animação interativa em 8 fases cobrindo do Scanner até Programa Objeto, Linker/Executável e Máquina de Pilha).

---

## 2. Linguagem-Alvo, Gramática EBNF e Escopo Semântico

A linguagem de entrada é um subconjunto didático de **Mini-C**, alinhado à futura tradução para **ETAC** (`i32`, `f64`, `bool`).

### 2.1 Gramática EBNF Implementada no Parser
O parser descendente recursivo (`backend/app/parser.py`) implementa integralmente todas as produções abaixo, respeitando precedência aritmética (`*`, `/` antes de `+`, `-`), associatividade à esquerda e parênteses:

```ebnf
programa        = { declaracao | comando } ;
declaracao      = tipo IDENTIFICADOR [ "=" expressao ] ";" ;
tipo            = "int" | "float" | "i32" | "f64" | "bool" ;
comando         = atribuicao | condicional | laco | bloco | retorno ;
atribuicao      = IDENTIFICADOR "=" expressao ";" ;
condicional     = "if" "(" expressao ")" bloco [ "else" bloco ] ;
laco            = "while" "(" expressao ")" bloco ;
bloco           = "{" { declaracao | comando } "}" ;
retorno         = "return" expressao ";" ;

expressao       = expr_relacional ;
expr_relacional = expr_soma { ( "==" | "!=" | "<" | ">" | "<=" | ">=" ) expr_soma } ;
expr_soma       = expr_mult { ( "+" | "-" ) expr_mult } ;
expr_mult       = fator { ( "*" | "/" ) fator } ;
fator           = IDENTIFICADOR | LITERAL_INTEIRO | LITERAL_FLOAT | "(" expressao ")" ;
```
### 2.2 Escopo da Análise Semântica (`docs/semantica.md`)

**Estratégia e Tecnologia:** implementado manualmente em Python (`backend/app/semantic.py`) utilizando percorrimento da AST (*tree walk*) em passada única. Como o subconjunto Mini-C exige declaração antes do uso, uma única passada é suficiente e preserva o vínculo direto entre cada nó da AST, a tabela de símbolos e os diagnósticos.

**Regras Implementadas:**

| Código da Regra | Verificação Realizada |
| :--- | :--- |
| `IDENTIFICADOR_NAO_DECLARADO` | Exige declaração prévia no escopo atual ou em escopos externos antes de ler ou atribuir valor. |
| `REDECLARACAO_NO_MESMO_ESCOPO` | Impede duas declarações com o mesmo identificador dentro do mesmo escopo. |
| `TIPO_INCOMPATIVEL_ATRIBUICAO` | Valida tipos em declarações e atribuições. Permite promoção segura `int`/`i32` → `float`/`f64`, mas bloqueia truncamento implícito `float`/`f64` → `int`/`i32` e misturas com `bool`. |
| `OPERANDOS_ARITMETICOS_INVALIDOS` | Exige operandos numéricos (`int`, `i32`, `float`, `f64`) em `+`, `-`, `*`, `/`. |
| `OPERANDOS_RELACIONAIS_INVALIDOS` | Exige operandos numéricos em `<`, `>`, `<=`, `>=` e domínios compatíveis (ambos numéricos ou ambos `bool`) em `==` e `!=`. |
| `CONDICAO_NAO_BOOLEANA` | Exige expressão resultante de tipo `bool` nas condições de `if (...)` e `while (...)`. |
| `VARIAVEL_NAO_INICIALIZADA` | Detecta leitura em fluxo linear de variável declarada sem valor inicial (`int x;`) antes de receber atribuição. |
| `ESCOPO_E_SOMBREAMENTO` | Bloqueia visibilidade de variáveis locais após o fechamento de `{ ... }` e permite sombreamento (*shadowing*) em escopos internos com sinalização explícita. |

**Regras Fora do Escopo (com Justificativa):**

* **Funções (assinaturas, parâmetros, aridade e checagem de tipo de retorno de função):** não fazem parte da gramática EBNF definida nas Etapas 3 e 4 (no comando `return expr;`, a expressão `expr` é validada quanto a declarações e tipos).
* **Análise de fluxo em múltiplos caminhos (*definite assignment*):** exigiria Grafo de Fluxo de Controle (CFG) para verificar inicialização em todos os ramos de `if`/`else` e `while`, fora do escopo desta etapa.
* **Conversões explícitas (*casts*), vetores, ponteiros, sobrecarga de operadores e literais `true`/`false`:** não pertencem ao alfabeto/gramática atual.

### 2.3 Tabela de Símbolos

* **Estrutura:** pilha de escopos ativos (`escopos_ativos`) para resolução de nomes do escopo mais interno ao mais externo, combinada com uma lista consolidada (`tabelaSimbolos`) que preserva todos os escopos na ordem de declaração.
* **Atributos armazenados:** `nome`, `tipo`, `tipoEtac`, `escopo`, `nivelEscopo`, `linha`, `coluna`, `linhaFim`, `colunaFim`, `inicializado`, `usado`, `sombreia` e `noAst`.
* **Apresentação na interface:** agrupada por escopo na aba **Tabela de Símbolos**, exibindo badges de tipo ETAC, estado (Inicializada/Usada) e sombreamento, com destaque no editor ao clicar na linha e botão **Ver na AST**.

### 2.4 Decisão de Projeto sobre Erros Anteriores e Prevenção de Cascata

* **Erros léxicos e sintáticos:** a análise sintática não executa se houver erro léxico, e a análise semântica não executa se houver erro léxico ou sintático (`"executado": false`), evitando diagnósticos inválidos sobre uma AST ausente ou incompleta. A interface informa explicitamente o bloqueio nas abas correspondentes.
* **Prevenção de erros em cascata:** durante a análise semântica, quando um identificador não é declarado ou uma subexpressão falha, propaga-se um tipo sentinela interno (`ERRO`) para evitar erros falsos nos nós pais.
* **Logs visíveis:** o backend emite logs estruturados (`compilador.api` e `compilador.semantic`) acompanhando a passagem do código pelas três fases no console do Docker.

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
│   ├──gramatica.md
│   ├──semantica.md
│   └── registro_testes.md   # Relatório oficial de execução dos testes
├── frontend/
│   ├── src/                 # HTML, CSS moderno e Lógica JS do Editor
│   ├── Dockerfile
│   └── nginx.conf
├── docker-compose.yml       # Orquestração dos serviços
└── README.md
```

---

## 5. Interface, Diferenciais Didáticos (Novidade) e Exemplos

### 5.1 Diferenciais Pedagógicos Implementados

Para suprir lacunas identificadas na literatura de ferramentas educacionais de compiladores, o software combina visualização técnica com recursos ativos de ensino:

1. **Rastreabilidade Cruzada em 3 Abas:**
   * **Tokens:** contagem por categoria, código-fonte colorido por lexema e navegação passo a passo (`◂ Anterior` / `Próximo ▸`).
   * **Árvore AST:** clique em qualquer nó destaca o trecho exato no editor e exibe a regra EBNF, além de permitir expandir/recolher, alternar para **Visão textual (ASCII)** e **Exportar JSON**.
   * **Tabela de Símbolos:** agrupada por escopo com tipos Mini-C e ETAC, indicadores de inicialização/uso/sombreamento, clique para destacar a declaração no editor e botão **Ver na AST**.
2. **Distinção Acessível entre Erros:** sem depender apenas de cor, o painel de diagnósticos diferencia **Erro Léxico** (vermelho), **Erro Sintático** (▲ âmbar tracejado) e **Erro Semântico** (roxo), sempre com localização, regra violada, explicação acessível, sugestão de correção, destaque no código e salto para o nó da AST.
3. **Tutorial Guiado Interativo (8 passos + Animação FLIP):** percorre cada bloco e aba do playground com *spotlight* rastreado em tempo real, preservando o código já digitado. Na primeira interação do usuário, o botão **Como utilizar** sobe suavemente para a barra superior fixa (à direita do status online), ficando acessível sem recarregar a página.
4. **Hub Dual "Sobre Compiladores" (Teórico + Modo Mágico):**
   * **Modo Teórico:** resumo estruturado no dropdown cobrindo desde a Análise Léxica até Programa Objeto, Linker, Executável e Máquina de Pilha.
   * **Modo Mágico:** modal central independente com animação interativa em 8 etapas sobre `int resultado = 10 + 5 * 2;` (Scanner → Parser com simulação de falta de `;` → AST interativa → Semântica com simulação de erro `5.5` em `int` → ETAC → Otimização *constant folding* → Assembly e Programa Objeto `.o` marcando o fim do compilador → bifurcação interativa entre Caminho Nativo / Linker / `.exe` e Máquina de Pilha / Stack).

**Preparação para Avaliação (Etapa 7):** no formulário de avaliação com estudantes, será incluída a questão em escala Likert (1 a 5): *"A tabela de símbolos interativa, o tutorial guiado e as animações passo a passo (Modo Mágico) ajudaram você a compreender as fases de um compilador e a distinguir erros léxicos, sintáticos e semânticos?"*

### 5.2 Exemplos Pré-carregados no Editor

O dropdown **Exemplos** apenas preenche o editor; toda análise é executada dinamicamente no backend sobre o texto atual:

1. Precedência e Associatividade (Válido)
2. Condicional (`if`/`else`) e Laço (`while`) (Válido)
3. Escopos, Sombreamento e Tipos ETAC (Válido)
4. Erro Léxico (`@` e `#`) (Erro Léxico)
5. Erro Sintático (Falta `;`) (Erro Sintático)
6. Erro Semântico (Variável não declarada e redeclaração) (Erro Semântico)
7. Erro Semântico (`float` → `int` e condição não booleana) (Erro Semântico)
8. Erro Semântico (Não inicializada e variável fora de escopo) (Erro Semântico)

**Resposta de Sucesso (HTTP 200 — Programa Válido):**

```json
{
  "lexico": {
    "sucesso": true,
    "tokens": [
      { "tipo": "PALAVRA_RESERVADA", "lexema": "int", "linha": 1, "coluna": 1 },
      { "tipo": "IDENTIFICADOR", "lexema": "resultado", "linha": 1, "coluna": 5 }
    ],
    "contagem": {
      "PALAVRA_RESERVADA": 1,
      "IDENTIFICADOR": 1,
      "OPERADOR": 3,
      "LITERAL_INTEIRO": 3,
      "DELIMITADOR": 1
    },
    "erros": []
  },
  "sintatico": {
    "sucesso": true,
    "ast": {
      "tipo": "PROGRAMA",
      "linha": 1,
      "coluna": 1,
      "linhaFim": 1,
      "colunaFim": 27,
      "regra_ebnf": "programa = { declaracao | comando };",
      "atributos": {
        "totalInstrucoes": 1
      },
      "filhos": []
    },
    "erros": []
  },
  "semantico": {
    "sucesso": true,
    "executado": true,
    "tabelaSimbolos": [
      {
        "nome": "resultado",
        "tipo": "int",
        "tipoEtac": "i32",
        "escopo": "global",
        "nivelEscopo": 0,
        "linha": 1,
        "coluna": 1,
        "linhaFim": 1,
        "colunaFim": 27,
        "inicializado": true,
        "usado": false,
        "sombreia": null,
        "noAst": "DECLARACAO"
      }
    ],
    "erros": []
  }
}
```

**Resposta com Erro Semântico (HTTP 200 — ex.: `int x = 10; total = x + 5;`):**

```json
{
  "lexico": {
    "sucesso": true,
    "tokens": ["..."],
    "contagem": {},
    "erros": []
  },
  "sintatico": {
    "sucesso": true,
    "ast": {
      "tipo": "PROGRAMA",
      "filhos": ["..."]
    },
    "erros": []
  },
  "semantico": {
    "sucesso": false,
    "executado": true,
    "tabelaSimbolos": [
      {
        "nome": "x",
        "tipo": "int",
        "tipoEtac": "i32",
        "escopo": "global",
        "nivelEscopo": 0,
        "linha": 1,
        "coluna": 1,
        "inicializado": true,
        "usado": true,
        "sombreia": null,
        "noAst": "DECLARACAO"
      }
    ],
    "erros": [
      {
        "tipo": "ERRO_SEMANTICO",
        "regra": "IDENTIFICADOR_NAO_DECLARADO",
        "linha": 2,
        "coluna": 1,
        "linhaFim": 2,
        "colunaFim": 14,
        "noAst": "ATRIBUICAO",
        "mensagem": "Erro semântico na linha 2, coluna 1: o identificador 'total' recebeu uma atribuição, mas não foi declarado neste escopo nem em escopos externos.",
        "explicacao": "A regra da linguagem exige que todo identificador seja declarado com um tipo antes de receber valores.",
        "solucao": "Declare a variável 'total' antes desta linha (ex.: 'int total = ...;')."
      }
    ]
  }
}
```

O histórico de comandos, resultados e validações de interface está registrado em `docs/registro_testes.md`.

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

A suíte automatizada (`backend/app/test_main.py`) conta com **25 testes no Pytest**, cobrindo:

- **Regressão (12 testes — Etapas 2 a 4):** saúde do backend, payloads vazios, scanner, declarações, precedência, associatividade à esquerda, parênteses, `if/else`, `while`, `return`, diagnósticos sintáticos e programas apenas com comentários.
- **Análise Semântica (12 testes — Etapa 5):** programa válido completo, variável não declarada (com verificação de ausência de erros em cascata), redeclaração no mesmo escopo, incompatibilidade `float → int` e `bool ↔ numérico`, operandos aritméticos e relacionais inválidos, condição não booleana em `if`/`while`, variável não inicializada (erro e inicialização posterior válida), vazamento de escopo, sombreamento (*shadowing*) e bloqueio da semântica diante de erro léxico ou sintático.
- **Consistência entre Visualizações (1 teste):** verifica que nomes, tipos, linhas e colunas coincidem entre Tokens, AST e Tabela de Símbolos.

**Para rodar os testes via Docker:**

```bash
docker compose exec backend pytest app/test_main.py -v
```

O histórico de comandos, resultados e validações de interface está registrado em `docs/registro_testes.md`.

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

## 10. Limitações Conhecidas e Relação com a Etapa 6

### Limitações da Versão Atual (Etapa 5)

- O subconjunto Mini-C ainda não inclui declarações/chamadas de funções, vetores, ponteiros, conversões explícitas (*casts*) ou literais `true`/`false`.
- A verificação de inicialização atua em fluxo linear e não realiza análise de fluxo em múltiplos caminhos (*definite assignment* em todos os ramos de `if/else` e `while`).
- A geração real de código intermediário **ETAC** e a execução real na **Máquina de Pilha** ainda não fazem parte do backend (são apresentadas didaticamente na animação interativa do *Modo Mágico*).

### Relação com a Etapa 6

Os metadados já produzidos na Etapa 5 (`tipoEtac`, coordenadas completas `linha`/`coluna`/`linhaFim`/`colunaFim`, escopos hierárquicos e vínculo `noAst`) servirão de base direta para a **Etapa 6**, voltada à representação semântica enriquecida (árvore anotada com tipos/escopos, relações visuais entre identificadores e ampliação da experiência didática).