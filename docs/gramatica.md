# Gramática do Subconjunto Mini-C (ETAC)

programa       = { declaracao | comando } ;
declaracao     = tipo IDENTIFICADOR [ "=" expressao ] ";" ;
tipo           = "int" | "float" | "i32" | "f64" | "bool" ;
comando        = atribuicao | condicional | laco | bloco | retorno ;
atribuicao     = IDENTIFICADOR "=" expressao ";" ;
condicional    = "if" "(" expressao ")" bloco [ "else" bloco ] ;
laco           = "while" "(" expressao ")" bloco ;
bloco          = "{" { declaracao | comando } "}" ;
retorno        = "return" expressao ";" ;

expressao      = expr_relacional ;
expr_relacional= expr_soma { ( "==" | "!=" | "<" | ">" | "<=" | ">=" ) expr_soma } ;
expr_soma      = expr_mult { ( "+" | "-" ) expr_mult } ;
expr_mult      = fator { ( "*" | "/" ) fator } ;
fator          = IDENTIFICADOR | LITERAL_INTEIRO | LITERAL_FLOAT | "(" expressao ")" ;