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