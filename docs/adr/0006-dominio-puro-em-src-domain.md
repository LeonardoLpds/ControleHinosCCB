# Domínio puro em `src/domain`

**Status:** Aceita.

`src/domain` é o dono das regras puras do produto: tipos canônicos de linha, vocabulário, linhas canônicas de execução e o planejador de submissão. O pacote não importa React, `src/data`, Supabase nem I/O. Cada regra exporta uma interface pequena e tem tabela de teste em `src/domain/__tests__/`. Tela, feature e camada de dados importam o domínio; o contrário nunca acontece.

- **Contexto**: regras como faixa de hino, posição litúrgica, capacidades por papel, formatação de data e ordinal de submissão estavam espalhadas entre telas, `src/lib` e hooks. Duplicada a regra, duplicava o teste e a divergência.
- **Alternativas consideradas**: manter cada regra junto do seu uso na tela ou no hook; concentrar os tipos compartilhados em `src/data`. Descartamos porque acopla regra pura a React e ao cliente, e deixa a tabela de casos sem um dono único.
- **Consequências**: uma mudança de regra tem um lugar e uma tabela de teste. O banco repete invariantes do domínio (por exemplo, unicidade de posição) e a cópia é verificada por contrato: pgTAP e unit usam a mesma tabela de casos. O domínio fica mais rico e a borda mais fina.
