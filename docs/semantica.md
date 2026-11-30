# Especificação da Análise Semântica — Etapa 5

## 1. Escopo da Análise Semântica

### 1.1 Regras Implementadas
Coerentes com o subconjunto Mini-C / ETAC definido nas Etapas 3 e 4, o módulo `backend/app/semantic.py` verifica:

| Código da Regra | Descrição | Exemplo Inválido |
| :--- | :--- | :--- |
| `IDENTIFICADOR_NAO_DECLARADO` | Todo identificador utilizado em atribuições ou expressões deve ter sido declarado previamente no escopo atual ou em escopo externo. | `total = x + 5;` |
| `REDECLARACAO_NO_MESMO_ESCOPO` | Não é permitido declarar dois identificadores com o mesmo nome dentro do mesmo escopo. | `int x = 1; int x = 2;` |
| `TIPO_INCOMPATIVEL_ATRIBUICAO` | A expressão atribuída na declaração ou atribuição deve ser compatível com o tipo da variável. Permite promoção segura `int`/`i32` → `float`/`f64`, mas bloqueia truncamento implícito `float`/`f64` → `int`/`i32` e misturas com `bool`. | `int x = 3.14;` |
| `OPERANDOS_ARITMETICOS_INVALIDOS` | Operadores aritméticos (`+`, `-`, `*`, `/`) exigem operandos numéricos (`int`, `i32`, `float`, `f64`). | `bool b = 1 < 2; int y = b + 1;` |
| `OPERANDOS_RELACIONAIS_INVALIDOS` | Operadores de ordenação (`<`, `>`, `<=`, `>=`) exigem operandos numéricos; igualdade (`==`, `!=`) exige ambos numéricos ou ambos `bool`. | `(1 < 2) < 5` |
| `CONDICAO_NAO_BOOLEANA` | As expressões de controle em `if (...)` e `while (...)` devem resultar em tipo `bool`. | `if (x + 1) { ... }` |
| `VARIAVEL_NAO_INICIALIZADA` | Detecta leitura em fluxo linear de variável declarada sem inicialização (`int x;`) antes de receber atribuição. | `int x; int y = x + 1;` |
| `ESCOPO_E_SOMBREAMENTO` | Variáveis de blocos `{ ... }` não são visíveis após o fechamento do bloco. Redeclarações em blocos internos são permitidas como sombreamento (*shadowing*) e sinalizadas na Tabela de Símbolos. | `{ int a = 1; } int b = a;` |

### 1.2 Equivalência de Tipos (Mini-C → ETAC)
* `int` e `i32` mapeiam para **`i32`** (inteiro de 32 bits).
* `float` e `f64` mapeiam para **`f64`** (ponto flutuante de 64 bits).
* `bool` mapeia para **`bool`** (booleano).
* **Promoção implícita:** `i32` pode ser promovido para `f64` em atribuições e expressões aritméticas mistas (`int + float` resulta em `float`). O caminho inverso (`f64` → `i32`) é bloqueado para evitar perda silenciosa de precisão.

### 1.3 Regras Fora do Escopo (com Justificativa)
* **Declaração e chamada de funções (aridade, parâmetros e tipo de retorno de função):** a gramática EBNF das Etapas 3–4 não inclui assinaturas ou chamadas de função; o comando `return expressao;` tem sua expressão validada quanto a identificadores e tipos.
* **Análise de fluxo de controle em múltiplos caminhos (*definite assignment*):** não se analisa se uma variável não inicializada recebe valor em todos os ramos possíveis de `if/else` ou `while`, pois exigiria grafo de fluxo de controle (CFG), fora do escopo desta etapa.
* **Conversões explícitas (*casts*), vetores, ponteiros, sobrecarga de operadores e literais `true`/`false`:** não integram o léxico e a gramática do subconjunto atual.

---

## 2. Estratégia de Implementação

* **Estratégia:** percorrimento da AST (*tree walk*) em **passada única**, implementado manualmente em Python (`backend/app/semantic.py`).
* **Justificativa:** no subconjunto Mini-C, toda variável deve ser declarada antes do uso, dispensando múltiplas passadas. O percorrimento direto da AST preserva total transparência didática para vincular cada símbolo e diagnóstico ao nó de origem.
* **Prevenção de erros em cascata:** ao detectar um identificador não declarado ou operador inválido, o analisador propaga o tipo sentinela interno `ERRO`, evitando diagnósticos falsos nos nós ancestrais da expressão.
* **Decisão sobre erros léxicos e sintáticos:** a análise semântica **não é executada** caso existam erros léxicos ou sintáticos, pois uma AST ausente ou incompleta produziria diagnósticos semânticos inconsistentes.

---

## 3. Tabela de Símbolos

* **Estrutura de dados:** pilha de escopos (`escopos_ativos`) utilizada durante a resolução léxica de nomes (busca do escopo mais interno para o mais externo), combinada com uma lista consolidada (`tabelaSimbolos`) preservando a ordem de declaração de todos os escopos para visualização na interface.
* **Atributos armazenados por símbolo:**
  * `nome`: identificador declarado.
  * `tipo`: tipo escrito no código Mini-C (`int`, `float`, `i32`, `f64`, `bool`).
  * `tipoEtac`: tipo correspondente no ETAC (`i32`, `f64`, `bool`).
  * `escopo` e `nivelEscopo`: nome legível do escopo (`global`, `bloco (linha N)`, `bloco do 'if' (linha N)`, `corpo do 'while' (linha N)`) e profundidade.
  * `linha`, `coluna`, `linhaFim`, `colunaFim`: coordenadas exatas coerentes com a AST para destaque no editor.
  * `inicializado` e `usado`: indicadores booleanos de estado da variável.
  * `sombreia`: referência ao escopo/linha do símbolo externo sombreado (ou `null`).
  * `noAst`: tipo do nó da AST que originou o símbolo (`DECLARACAO`).

---

## 4. Diferencial (Novidade) e Preparação para Avaliação (Etapa 7)

* **Diferencial implementado:** tabela de símbolos interativa agrupada por escopo com rastreabilidade direta (**Código-fonte ↔ AST ↔ Tipo ETAC**), destaque simultâneo no código ao clicar em símbolos ou erros semânticos e diferenciação visual acessível (ícone, rótulo e cor) entre erros léxicos, sintáticos e semânticos acompanhados de explicação e sugestão de correção.
* **Pergunta planejada para o questionário de avaliação (Etapa 7):**
  > *"A tabela de símbolos interativa (com destaque no código e mapeamento ETAC) e as explicações didáticas das regras semânticas ajudaram você a compreender e diferenciar erros léxicos, sintáticos e semânticos?"* (Escala Likert de 1 a 5).

---

## 5. Relação com a Etapa 6

Os metadados construídos nesta etapa (`tipoEtac`, escopos hierárquicos, coordenadas exatas e vínculo com nós da AST) servem de base direta para a Etapa 6 (representação semântica enriquecida / árvore anotada e experiência didática ampliada).