# Arquitetura · Controle de Hinos CCB

Estado-alvo da arquitetura. O vocabulário do produto fica em [GLOSSARY.md](../GLOSSARY.md); as decisões estão em [docs/adr/](./adr/).

## Princípios

1. **Módulo profundo.** Interface pequena, implementação rica. Decisões voláteis ficam escondidas.
2. **Localidade.** Uma mudança de comportamento mora num lugar. O efeito colateral é explícito.
3. **Contrato antes de código.** A interface é documentada e testada. O teste usa a interface, não a implementação.
4. **Erros definidos fora de existência.** Operação idempotente, retorno tipado, uma tradução de erro para o usuário.
5. **Estado perto de quem usa.** Estado de servidor não vira `useState`. Contexto injeta dependência estável, não store.
6. **Prova determinística.** Um comando verde no local e no CI. Agente só declara pronto com a saída do gate.

## Camadas e direção de dependência

```
app/            rotas finas: compõem a tela, nada de regra
  └─ features/  hook de tela + caso de uso, um domínio por pasta
       ├─ domain/  regras puras, tipos canônicos, vocabulário
       └─ data/    repositórios por agregado, auth, realtime, cache
            └─ supabase  (RLS é a autoridade)

components/kit + components/overlays  apresentação pura, zero negócio
```

Dependências só descem. `components` nunca importa `data`. `features` nunca chama Supabase direto. `domain` não importa React, `data` nem I/O.

## Árvore de pastas (alvo)

Itens que ainda não existem no código são plano, não estado atual. O mapa do que existe hoje está em [AGENTS.md](../AGENTS.md).

```
src/
  app/                      # expo-router; cada rota ≤ 40 linhas
  features/
    session/                # identidade, convite, troca de congregação
    service/                # culto em andamento: lançar, corrigir, encerrar
    history/
    rehearsal/
    members/
    account/
  domain/
    song.ts                 # hino/coro: tipo, faixa, parse, formatação
    service.ts              # linhas canônicas, posição litúrgica, agrupamento
    submission.ts           # planejador puro de submissão
    permissions.ts          # tabela de capacidades única
    date.ts                 # ISO ↔ data local, formatação pt-BR
  data/
    client.ts               # cliente tipado não-nullable + Result/AppError
    auth.ts                 # um adapter do protocolo OAuth
    services.ts             # agregado culto
    performances.ts         # agregado execução
    members.ts              # membros, papéis, solicitações
    invites.ts
    rehearsal.ts
    realtime.ts             # um canal por congregação → invalida coleções afetadas
    query-keys.ts
  components/
    kit/                    # primitivas; um arquivo por primitiva, variantes
    overlays/               # dono único de sheet/menu/dismissão/foco
  hooks/                    # só hooks de plataforma (breakpoint, motion)
```

## Contratos dos módulos-núcleo

| Module | Interface | Esconde |
| --- | --- | --- |
| `domain/song` | `parseSong(value)`, `formatSongCode`, `validateSongRange`, `getNextPosition`, labels de tipo/posição | faixas 1–480 / 1–6, mensagens, formatação |
| `domain/service` | `ServiceRow`, `PerformanceRow`, `ServiceWithPerformances` | linhas canônicas; agrupamento por Culto fica em `lib/history` |
| `domain/submission` | `planSubmission(target, executions): SubmissionPlan` | ordinal, idempotência, concorrência |
| `domain/permissions` | `capabilities`, `initialRoute(role)`, `resolveAccess(role, path)` | a matriz de papéis e a navegação por papel |
| `data/client` | `db` tipado, `AppError`, `Result`, `runQuery` | `null`, `PostgrestError`, timeout |
| `data/*` | repositórios por agregado e comandos como `removeService`, `removePerformance`, `markForRehearsal` | RPC, tabela, invalidação, retry |
| `data/auth` | `parseAuthRedirect(url)`, `completeAuthRedirect(url)` | query/fragment, code/tokens, exchange |
| `data/realtime` | `subscribeToCongregation(congregationId, handlers)` | canal, filtro, remoção |
| `overlays` | `overlay-stack` (`push`, `pop`, `top`), `useDismissable` | pilha, Escape, toque-fora, foco |
| `features/*` | um hook de tela por feature, interface pequena | composição de estado e comandos |

Regra: comando devolve `Result<T, AppError>`. Um mapa `code → mensagem pt-BR` traduz na borda da UI. Tela nunca escreve `try/catch` de domínio.

## Domínio e dados

- **Uma linha canônica por tabela.** Views por tela derivam dela. Nenhuma tela importa tipo do contexto.
- **Schema como contrato.** `supabase/schema.sql` é gerado por dump e mantido pela CI. Migrations são append-only. RLS é a autoridade.
- **Invariantes no banco.** Unicidade de posição por culto como constraint; o planejador puro repete a regra com teste de tabela.
- **Regra espelhada Postgres↔TS tem dono documentado.** A cópia é verificada por contrato: pgTAP e unit usam a mesma tabela de casos.
- **Erros nomeados.** `AppError` com código estável; mensagem só na borda.
- **Idempotência.** Rascunho com chave, comando repetível, remoção no-op.

## Sessão e identidade

- `useIdentity()` devolve `{ status: 'anonymous' | 'linked', user, congregationId }`.
- Papel vem da membership; permissões só pela tabela de capacidades.
- Resgate de convite num módulo único, para deep link e entrada manual. O mesmo convite não reabre.
- Troca de congregação é comando atômico. O último admin transfere a administração antes de sair.

## UI

- **Rotas finas.** A rota monta uma feature.
- **Kit de primitivas.** Variantes explícitas, não booleanos (`<Card variant="notice">`, não `<Card hasFooter showIcon compact>`). Um arquivo por primitiva.
- **Overlays com dono.** Pilha única. Abrir prende o foco, fechar devolve ao trigger, Escape e toque-fora têm uma regra só.
- **Tokens.** Um vocabulário semântico. Hex cru só no arquivo de tokens. Tema claro/escuro pela mesma tabela.
- **Acessibilidade.** Foco no heading da rota após navegar. `:focus-visible` em todo interativo. Contraste AA verificado por teste. Alvo ≥ 44.
- **Web/Android.** Regra compartilhada. Diferença em `*.web.tsx` / `*.native.tsx` ou adapter nomeado. `Platform.OS` só dentro do adapter.

## Testes e gates

| Nível | Ferramenta | Cobre |
| --- | --- | --- |
| Unit domínio | Vitest (node) | tabela de casos das regras puras |
| Unit UI | Vitest (jsdom) + RNTL | kit, hooks, features, semântica acessível |
| Integração | RNTL + repo em memória / MSW | tela nos quatro estados: loading, erro, vazio, sucesso |
| Banco | pgTAP | RLS, RPC, invariantes positivas e negativas |
| E2E | Playwright | só fluxos críticos, seletor por role/label |

- Gate único local e CI: `npm run verify` = typecheck + lint + unit + web export.
- E2E: `npm run verify:local-e2e` = Supabase local + migrations + pgTAP + Playwright.
- **Pronto** = verify verde + e2e quando fluxo muda + review fresco do diff.

## Decisões

| Decisão | Escolhida | Alternativa descartada |
| --- | --- | --- |
| Cache de servidor | TanStack Query | cache próprio no contexto |
| Organização | por domínio (`features/`) | por tipo de arquivo |
| Núcleo de sessão | módulos separados | contexto único |
| Mutação | `Result` + executor | `try/catch` por ação |
| Tipos | linha canônica + views | projeção por tela |
| Overlay | pilha com dono | lógica por chamador |
| Realtime | invalidação por coleção afetada | recarga total |
| Unicidade de posição | constraint + planejador puro | só cliente |
| Teste de UI | jsdom + RNTL | só e2e |
| Tokens | vocabulário semântico único | famílias paralelas |

## Invariantes preservadas

RLS é autoridade · só chave pública no cliente · datas locais ao meio-dia · rascunho com contexto congelado e chave de idempotência · remoções definitivas ([ADR 0005](./adr/0005-remocoes-sao-definitivas.md)) · um usuário pertence a uma Comum Congregação ([ADR 0001](./adr/0001-usuario-pertence-a-uma-comum-congregacao.md)) · último admin transfere antes de sair · convite de uso único com prazo · quatro estados por tela · focus trap e Escape no topo da pilha de sheets · hidratação segura de breakpoint · adapters de `DateField` · interfaces profundas: `BottomSheet`, `DateField`, `NumberDisplay`, `Keypad`, `groupHistory`, `extractInviteCode`, `useFocusOutline`, `Page`/`useBreakpoints`.
