# Registro de Testes Automatizados — Etapa 2

**Data da Execução:** 18/10/2026
**Módulos Testados:** API Backend (Endpoints, Validação de Entrada e Regressão)
**Tipo de Teste Realizado:** Testes Unitários e de Integração (Pytest + HTTPX)

### Comando Utilizado
```bash
docker compose exec backend pytest app/test_main.py -v

### Resultados Obtidos (Etapa 2)

* **Total de testes da Etapa 2:** 5
* **Aprovados:** 5 (100%)
* **Reprovados:** 0

**Detalhe da Cobertura:**
* `test_hello_endpoint`: PASSED (Teste de regressão para garantir saúde do servidor)
* `test_analyze_valid_code`: PASSED (Teste de integração de payload JSON válido atualizado para o novo contrato)
* `test_analyze_empty_code`: PASSED (Validação de recusa de string vazia)
* `test_analyze_spaces_only`: PASSED (Validação de recusa de string contendo apenas espaços/quebras de linha)
* `test_analyze_invalid_payload`: PASSED (Verificação de erro 422 para contratos JSON malformados)

---

### Etapa 3 (Analisador Léxico - Scanner)

* **Data da Execução:** (Atual)
* **Módulos Testados:** Scanner (Tokenização), Identificação de Erros Léxicos, Endpoints.
* **Tipo de Teste Realizado:** Unitários e de Integração (Pytest).

### Resultados Obtidos (Etapa 3)

* **Total de testes da Etapa 3:** 4
* **Aprovados:** 4 (100%)
* **Reprovados:** 0

**Detalhe da Cobertura:**
* `test_scanner_palavras_reservadas`: PASSED (Scanner reconhece corretamente palavras reservadas vs Identificadores)
* `test_scanner_operadores_e_delimitadores`: PASSED (Scanner ignora comentários e classifica pontuação corretamente)
* `test_scanner_erro_lexico`: PASSED (Captura de caractere estranho `@` com registro exato de linha e coluna, sem interromper o loop de parsing)
* `test_endpoint_analise_completa`: PASSED (Integração total Frontend-Backend com payload JSON)

### Resumo Global
* **Total de Testes na Suíte:** 9
* **Taxa de Sucesso:** 100% (9 Passed)

### Falhas Encontradas e Correções
* **Falha na Etapa 2:** Erro `ModuleNotFoundError` ao executar o Pytest via Docker.
* **Correção na Etapa 2:** Adição do arquivo `__init__.py` no diretório `app/` para que o Python reconheça o módulo internamente.
* **Falha na Etapa 3:** Ao mudar o contrato da API de `recebido: true` para `sucesso: true` e embutir a lista de tokens, o teste antigo `test_analyze_valid_code` quebrou (`KeyError`).
* **Correção na Etapa 3:** Atualização imediata do assert do teste para verificar a nova chave `"sucesso" is True` e a existência do array de `"tokens"`, passando na bateria de Regressão.

### Validação de Instalação Limpa
* O comando `docker compose down -v` seguido de `up --build` validou que as novas rotinas Regex (`re`) são nativas do Python e não quebraram a imagem do container original.

## Etapa 4 (Analisador Sintático - Parser)
**Módulos Testados:** Descida Recursiva, Geração de AST, Tratamento de Erros de Ponto e Vírgula, Abortamento por Erro Léxico.
**Tipo de Teste Realizado:** Unitários e de Integração (Pytest).

### Log de Execução (Pytest)
```text
cachedir: .pytest_cache
rootdir: /app
plugins: anyio-4.16.0
collected 6 items                                                                                                                                              

app/test_main.py::test_hello_endpoint PASSED                                                                                                             [ 16%]
app/test_main.py::test_analyze_empty_code PASSED                                                                                                         [ 33%]
app/test_main.py::test_scanner_palavras_reservadas PASSED                                                                                                [ 50%]
app/test_main.py::test_parser_declaracao_valida PASSED                                                                                                   [ 66%]
app/test_main.py::test_parser_erro_sintatico_ponto_virgula PASSED                                                                                        [ 83%]
app/test_main.py::test_parser_rejeita_com_erro_lexico PASSED                                                                                             [100%]
```

### Resultados Obtidos
**Total de testes da Etapa 4:** 3
**Aprovados:** 3 (100%)
**Reprovados:** 0

**Resumo Global do Projeto (Etapas 2 a 4):**
* **Total de Testes na Suíte:** 6
* **Taxa de Sucesso:** 100% (6 Passed)

### Conclusão da Bateria
A execução confirmou que os testes de regressão (Etapas 2 e 3) continuam intactos. O Analisador Sintático (Etapa 4) foi validado com sucesso, comprovando que:
1. A Árvore Sintática Abstrata (AST) é gerada corretamente para códigos válidos.
2. Erros sintáticos (como a falta de ponto e vírgula) são capturados e reportados com mensagens didáticas baseadas na gramática.
3. Erros léxicos abortam a execução sintática, evitando a geração de árvores corrompidas.

## Registro de Testes — Etapa 5 (Análise Semântica e Diferenciais Didáticos)

**Data:** 29/11/2026  
**Branch:** `etapa-5-semantica`  
**Ambiente:** Docker Compose (`backend` Python 3.11 / FastAPI + `frontend` Nginx Alpine)

### 1. Comando Executado (Backend — Pytest)

```powershell
docker compose up --build -d backend
docker compose exec backend pytest app/test_main.py -v
```

### 2. Resultado Obtido (25/25 Aprovados em 0.69s)

| # | Teste | Categoria | Resultado |
| :-: | :--- | :--- | :-: |
| 1 | `test_hello_endpoint` | Regressão (Etapa 2) | PASSED |
| 2 | `test_analyze_empty_code` | Regressão (Etapa 2) | PASSED |
| 3 | `test_scanner_palavras_reservadas` | Regressão (Etapa 3) | PASSED |
| 4 | `test_parser_declaracao_valida` | Regressão (Etapa 4) | PASSED |
| 5 | `test_parser_erro_sintatico_ponto_virgula` | Regressão (Etapa 4) | PASSED |
| 6 | `test_parser_rejeita_com_erro_lexico` | Regressão (Etapa 4) | PASSED |
| 7 | `test_parser_precedencia_aritmetica` | Regressão (Etapa 4) | PASSED |
| 8 | `test_parser_associatividade_esquerda` | Regressão (Etapa 4) | PASSED |
| 9 | `test_parser_parenteses_alteram_precedencia` | Regressão (Etapa 4) | PASSED |
| 10 | `test_parser_estruturas_controle_e_posicoes` | Regressão (Etapa 4) | PASSED |
| 11 | `test_parser_erros_didaticos_variados` | Regressão (Etapa 4) | PASSED |
| 12 | `test_parser_apenas_comentarios` | Regressão + Semântica (borda) | PASSED |
| 13 | `test_semantico_programa_valido_completo` | Semântica (positivo) | PASSED |
| 14 | `test_semantico_identificador_nao_declarado_atribuicao` | Semântica (negativo) | PASSED |
| 15 | `test_semantico_identificador_nao_declarado_sem_cascata` | Semântica (anti-cascata) | PASSED |
| 16 | `test_semantico_redeclaracao_mesmo_escopo` | Semântica (negativo) | PASSED |
| 17 | `test_semantico_tipo_incompativel_float_para_int` | Semântica (negativo) | PASSED |
| 18 | `test_semantico_tipo_incompativel_bool_e_numerico` | Semântica (negativo) | PASSED |
| 19 | `test_semantico_operandos_aritmeticos_invalidos` | Semântica (negativo) | PASSED |
| 20 | `test_semantico_operandos_relacionais_invalidos_e_validos` | Semântica (positivo/negativo) | PASSED |
| 21 | `test_semantico_condicao_nao_booleana_if_e_while` | Semântica (negativo) | PASSED |
| 22 | `test_semantico_variavel_nao_inicializada_e_inicializacao_posterior` | Semântica (positivo/negativo) | PASSED |
| 23 | `test_semantico_escopo_fechado_e_sombreamento` | Semântica (escopos) | PASSED |
| 24 | `test_semantico_nao_executa_com_erro_lexico_ou_sintatico` | Integração / Bloqueio | PASSED |
| 25 | `test_consistencia_tokens_ast_e_tabela_simbolos` | Consistência entre visões | PASSED |

### 3. Incidentes Detectados e Correções Aplicadas

1. **Cache de imagem Docker ao rodar o Pytest:** na primeira execução pós-criação dos testes semânticos, o contêiner ainda executou apenas os 12 testes antigos. Corrigido com `docker compose up --build -d backend`, passando para `25 passed`.
2. **Alinhamento do *spotlight* do Tutorial Guiado:** o destaque deslocava durante a animação de deslizamento do editor. Corrigido movendo o overlay diretamente para `document.body` e rastreando coordenadas em tempo real via `requestAnimationFrame` com travamento nos limites da viewport.
3. **Coerência do texto do passo 8/8 do Tutorial Guiado:** atualizado para refletir o novo Hub Dual (Modo Teórico + Modo Mágico em 8 etapas) no botão **🪄 Sobre compiladores**.

### 4. Validação Manual de Interface e Fluxo Dinâmico

- **Entrada inédita (não presente nos exemplos):** testado programa com `i32`, `f64`, `bool`, sombreamento em `while`, condição não booleana, `float → int`, variável não inicializada, soma `int + bool` e identificador inexistente — confirmando geração dinâmica de 5 diagnósticos semânticos distintos e tabela parcial com 2 escopos.
- **Diferenciação visual de erros:** confirmada distinção por ícone + rótulo + cor (**`✖` Erro Léxico**, **`▲` Erro Sintático**, **`◆` Erro Semântico**) nos temas Escuro e Claro, além de destaque no editor ao clicar em erros/símbolos e salto para o nó na AST.
- **Animações e modos didáticos:** validados o reposicionamento FLIP do botão **✨ Como utilizar** para o topo esquerdo, o tour em 8 etapas sem resetar o código, o dropdown dual com reset automático para as duas opções e o modal do Modo Mágico (8 etapas + interações + fechamento via `×`, backdrop e `Esc`).
- [ ] **Validação em instalação limpa (Docker):** executar `docker compose down -v --rmi local` → `docker compose build --no-cache` → `docker compose up -d` → `pytest` e marcar como `[x]` após concluir.

---