# Tokens únicos e acessibilidade AA

**Status:** Aceita.

A UI usa um vocabulário semântico único de tokens. Hex cru aparece só no arquivo de tokens, e tema claro e escuro saem da mesma tabela. Contraste AA é verificado por teste. Ao navegar entre rotas, o foco vai para o heading da tela; todo interativo tem `:focus-visible`; alvo de toque tem ao menos 44 pontos.

- **Contexto**: famílias de tokens paralelas (cor, tema, tipografia) divergiam, hex cru aparecia em componentes, o foco ficava no link da navegação anterior e o contraste não era medido.
- **Alternativas consideradas**: manter famílias paralelas; conferir contraste manualmente; deixar o foco onde o navegador deixa. Descartamos porque a divergência de token volta, a checagem manual não pega regressão e o foco errado quebra a operação só de teclado.
- **Consequências**: uma fonte de verdade visual, tema claro/escuro pela mesma tabela, e regressão de acessibilidade pega por teste (axe e navegação de teclado no e2e). O custo aparece quando um novo valor exige uma entrada semântica em vez de um hex local.
