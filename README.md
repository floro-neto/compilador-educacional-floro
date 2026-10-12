# Compilador Educacional — Analisador para Mini-C

[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Nginx](https://img.shields.io/badge/Nginx-Alpine-009639?logo=nginx&logoColor=white)](https://nginx.org/)

---

## 1. Sobre o Projeto

Este projeto consiste no desenvolvimento de um **Software Educacional para o Ensino de Compiladores**, concebido como trabalho prático da disciplina de **Compiladores**.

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
1. **Padrão Pedagógico:** A linguagem C é o modelo canônico adotado na literatura de compiladores, facilitando a assimilação dos conceitos teóricos.
2. **Sintaxe Explícita e Não Ambígua:** Possui delimitadores claros de fim de instrução (`;`) e de blocos de escopo (`{` e `}`), simplificando a modelagem da gramática livre de contexto.
3. **Tipagem Estática e Verificável:** Permite demonstrar com rigor didático as checagens semânticas clássicas (incompatibilidade de tipos numéricos e escopos).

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
```

* **Frontend:** Serve os arquivos estáticos de forma leve e rápida via Nginx.
* **Backend:** Expõe endpoints RESTful com FastAPI, responsável por receber o código-fonte nas próximas etapas e executar o *pipeline* de compilação.
* **Rede Interna:** Uma rede em modo *bridge* (`compiler-net`) criada pelo Docker Compose permite o isolamento e comunicação dos contêineres.

---

## 4. Estrutura do Repositório

```text
compilador-educacional/
├── backend/
│   ├── app/
│   │   └── main.py          # Aplicação FastAPI com rotas de status
│   ├── Dockerfile           # Instruções de montagem da imagem Python
│   └── requirements.txt     # Dependências Python (FastAPI e Uvicorn)
├── frontend/
│   ├── src/
│   │   ├── index.html       # Interface gráfica com status em tempo real
│   │   ├── style.css        # Folha de estilos moderna
│   │   └── script.js        # Lógica de conexão assíncrona com o backend
│   ├── Dockerfile           # Imagem base Nginx Alpine
│   └── nginx.conf           # Configuração de roteamento do servidor web
├── docker-compose.yml       # Orquestração dos serviços, portas e redes
├── .gitignore               # Ignora arquivos temporários e logs
└── README.md                # Documentação técnica e guia de execução
```

---

## 5. Pré-requisitos de Instalação

Para executar o projeto sem instalar interpretadores ou dependências locais, é necessário ter instalado apenas o ambiente Docker:

| Ferramenta | Versão Mínima Recomendada | Como Verificar a Instalação |
| :--- | :--- | :--- |
| **Docker Engine / Desktop** | `20.10.0` ou superior | `docker --version` |
| **Docker Compose** | `v2.0.0` ou superior | `docker compose version` |
| **Git** | `2.30.0` ou superior | `git --version` |

---

## 6. Comandos de Inicialização e Execução

### 6.1 Clonar o Repositório
```bash
git clone [https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git](https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git)
cd compilador-educacional
```

### 6.2 Construir e Iniciar os Contêineres
Na pasta raiz do projeto, execute:
```bash
docker compose up --build
```
> **Dica (Execução em Segundo Plano):** Se desejar liberar o terminal após iniciar, adicione o parâmetro `-d` (`docker compose up --build -d`).

---

## 7. Como Acessar e Testar a Aplicação

* **Interface Web do Compilador (Frontend):**
  * URL: [http://localhost:3000](http://localhost:3000)
  * **Comportamento esperado:** A página deve carregar imediatamente, exibir o indicador luminoso em **verde** com a legenda `Backend online (Porta 8000)` e a mensagem **"Hello, World!"**.

* **Documentação Interativa da API (Swagger/OpenAPI):**
  * URL: [http://localhost:8000/docs](http://localhost:8000/docs)

* **Endpoint Direto do Backend:**
  * URL: [http://localhost:8000/api/hello](http://localhost:8000/api/hello)

---

## 8. Comandos de Encerramento e Limpeza

### 8.1 Parar e Remover os Contêineres
Se estiver rodando com o terminal bloqueado, pressione `Ctrl + C` e execute:
```bash
docker compose down
```

### 8.2 Parar Removendo Volumes e Redes
Para garantir uma remoção completa das redes temporárias:
```bash
docker compose down -v
```

### 8.3 Limpar Imagens Construídas Localmente
Para liberar espaço em disco ou forçar a remoção das imagens geradas:
```bash
docker compose down --rmi local -v
```

---

## 9. Roteiro de Validação de Instalação Limpa

Para simular o cenário de avaliação em uma máquina zerada e garantir que não existem dependências ocultas:

1. **Garantir que o ambiente antigo foi completamente desmontado:**
   ```bash
   docker compose down -v --rmi local
   ```
2. **Reconstruir sem utilizar caches de compilação anteriores:**
   ```bash
   docker compose build --no-cache
   ```
3. **Subir os serviços:**
   ```bash
   docker compose up
   ```
4. **Verificação dos Critérios de Sucesso:**
   * O terminal deve imprimir: `Application startup complete. Uvicorn running...`.
   * Ao abrir [http://localhost:3000](http://localhost:3000), o card deve exibir `Hello, World!` instantaneamente.

---

## 10. Resolução de Problemas Comuns

* **Porta 3000 ou 8000 já em uso:**
  * Encerre o processo conflitante ou altere a porta mapeada à esquerda no arquivo `docker-compose.yml` (ex.: `"3001:80"`).
* **Erro `docker: command not found`:**
  * Inicie o aplicativo Docker Desktop e aguarde a indicação de que o motor está rodando.
* **Frontend exibindo "Erro de Conexão":**
  * Verifique os logs do backend com `docker compose logs backend` para diagnosticar eventuais falhas.

---

## 11. Autoria e Licença

Desenvolvido para a disciplina de **Compiladores**.
Consulte o repositório para mais detalhes.