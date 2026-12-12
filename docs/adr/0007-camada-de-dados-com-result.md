# Camada de dados com `Result`

**Status:** Aceita.

Toda leitura e escrita passa por uma camada de dados única. O cliente Supabase é tipado e não-nullable: a configuração ausente vira `AppError`, nunca um `null` silencioso. Comandos devolvem `Result<T, AppError>`, com código estável e mensagem traduzida só na borda da UI. Os repositórios são separados por agregado (culto, execução, membros, convites, ensaio). O Realtime abre um canal por congregação e invalida as coleções afetadas; um executor único roda as ações e concentra retry, invalidação e tradução de erro.

- **Contexto**: telas chamavam Supabase direto, um erro de carregamento virava lista vazia e cada ação repetia `try/catch`, retry e invalidação. Realtime recarregava mais do que o evento afetava.
- **Alternativas consideradas**: manter `try/catch` por ação; recarga total a cada evento; um cliente por tela. Descartamos porque o tipo não obriga o tratamento do erro, o custo do Realtime cresce com a tela inteira e o cliente múltiplo perde a configuração e os erros num só lugar.
- **Consequências**: tela nunca vê `null` nem `PostgrestError`; existe um mapa `code → mensagem pt-BR`; um evento gera uma invalidação. O executor vira ponto único de mudança de comportamento de escrita. Chamada nova fora do repositório é regressão revisável no diff.
