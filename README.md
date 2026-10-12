# Compilador Educacional — Analisador para Mini-C

[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Nginx](https://img.shields.io/badge/Nginx-Alpine-009639?logo=nginx&logoColor=white)](https://nginx.org/)

---

## 1. Sobre o Projeto

Este projeto consiste no desenvolvimento de um **Software Educacional para o Ensino de Compiladores**, concebido como trabalho prático da disciplina de **Teoria dos Compiladores**.

### 1.1 Objetivo Geral
Desenvolver uma aplicação web interativa que permita a estudantes e professores visualizar, passo a passo, como um código-fonte de alto nível é processado pelas fases clássicas de um compilador:
1. **Análise Léxica (Scanner):** Quebra do código em uma cadeia de *tokens*.
2. **Análise Sintática (Parser):** Construção da Árvore de Sintaxe Abstrata (*AST*).
3. **Análise Semântica:** Verificação de tipos, regras de escopo e tabela de símbolos.
4. **Geração de Código Intermediário:** Criação de representações em código de três endereços (*TAC*).

### 1.2 Escopo da Primeira Etapa
Nesta primeira fase, o foco é a **estruturação da fundação do projeto**, garantindo:
* Definição e delimitação da linguagem-alvo analisada.
* Arquitetura em camadas com separação clara entre **Frontend** e **Backend**.
* Conteinerização completa com **Docker** e orquestração via **Docker Compose**.
* Integração de ponta a ponta comprovada pela mensagem *"Hello, World!"* requisitada assincronamente pelo navegador à API REST.
* Documentação que garanta a reprodução limpa do ambiente em qualquer sistema operacional.

---

## 2. Linguagem-Alvo e Delimitação de Escopo

### 2.1 Linguagem Escolhida: Mini-C
A linguagem definida para análise é a **Mini-C**, um subconjunto estrito e formal da linguagem de programação C.

### 2.2 Justificativa da Escolha
1. **Padrão Pedagógico:** A linguagem C é o modelo canônico adotado na literatura de compiladores (como no *Livro do Dragão* - Aho, Lam, Sethi, Ullman), facilitando a assimilação dos conceitos teóricos pelos estudantes.
2. **Sintaxe Explícita e Não Ambígua:** Possui delimitadores claros de fim de instrução (`;`) e de blocos de escopo (`{` e `}`), ao contrário de linguagens orientadas à indentação (como Python), simplificando a modelagem da gramática livre de contexto.
3. **Tipagem Estática e Verificável:** Permite demonstrar com rigor didático as checagens semânticas clássicas (incompatibilidade de tipos numéricos, uso de variáveis antes da declaração e sobreposição de escopos).

### 2.3 Subconjunto Delimitado (Escopo Inicial)
O compilador processará as seguintes construções:
* **Tipos de Dados:** `int` (inteiros) e `float` (ponto flutuante).
* **Declaração e Inicialização de Variáveis:** Ex.: `int total = 10;`, `float media;`.
* **Atribuição e Expressões Aritméticas:** Operadores `+`, `-`, `*`, `/`, além de agrupamento por parênteses `( )` respeitando a precedência padrão.
* **Estrutura Condicional:** Blocos de fluxo de controle `if` e `if / else`.
* **Comentários e Separadores:** Suporte a comentários de linha única iniciados por `//` e descarte de espaços em branco / quebras de linha.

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
│  HTML5 + CSS Moderno + JS     │
└──────────────┬────────────────┘
               │  Requisição Assíncrona (fetch)
               ▼  HTTP REST (Porta 8000)
┌───────────────────────────────┐
│           BACKEND             │
│  FastAPI + Uvicorn            │
│  Python 3.11 (Slim)           │
└───────────────────────────────┘