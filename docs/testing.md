# Mapa de provas por área

Onde cada área é provada hoje, em que nível e o que só um humano valida. Bug fix traz prova no nível mais barato que reproduz o defeito; asserção de e2e nunca é enfraquecida.

## Cobertura automatizada

| Área | Prova existente | Nível | Arquivo/comando |
| --- | --- | --- | --- |
| Domínio puro | data, permissões, hino, submissão; labels, motivo de ensaio, chave de submissão | unit | `src/domain/__tests__/`, `src/features/*/__tests__/`; `npm test` |
| Helpers de lib | busca de congregação, convites, histórico, layout, recuperação de conta, snapshot de retry | unit | `src/lib/__tests__/`; `npm test` |
| Acesso a dados | client/erros, Realtime, convites, load outcome, redirect de Auth, coleções afetadas | unit (jsdom, sem backend) | `src/data/__tests__/`; `npm test` |
| Invariantes do banco/RLS | RLS, papéis, ordinais, convites Admin, recuperação, pedidos de acesso, troca de congregação | db (pgTAP) | `supabase/tests/*.sql`; `npm run verify:local-e2e` |
| Primitivas do kit | contrato acessível de Button/TextField etc., tipografia, teclado numérico, pilha de overlays | unit (jsdom) | `src/components/*/__tests__/`; `npm test` |
| Telas/fluxos | entrada, conta, convites, drawer, histórico, membros, lançamento rápido, ensaio, retry | e2e | `e2e/flows/*.spec.mjs`; `npm run verify:local-e2e` |
| Acessibilidade | axe sem violação serious/critical em telas-chave; navegação só de teclado com foco | e2e | `e2e/a11y.spec.mjs`; `npm run verify:local-e2e` |
| Responsivo | 320/390/768/1280 sem overflow horizontal, drawer e datepicker | e2e | `e2e/responsive.spec.mjs`; `npm run verify:local-e2e` |
| Concorrência | duas sessões gravando no mesmo Culto com ordinais únicos; ordem monotônica no banco | e2e + db | `e2e/flows/concurrency.spec.mjs`, `supabase/tests/rls_and_permissions.test.sql`; `npm run verify:local-e2e` |

## Sem prova automatizada (manual)

Só validação manual, registrada em `docs/PILOT.md`:

| Área | Por que é manual |
| --- | --- |
| Realtime entre contas | exige duas contas/dispositivos no projeto hospedado |
| Aparelho Android físico | build instalado; falta rede móvel, timeout e dois dispositivos |
| PWA atualização | instalação já validada em Chrome Android; falta conferir a atualização após novo deploy (operação offline fica fora do piloto) |
| SMTP | confirmação de e-mail e links de recuperação dependem do provedor |
| Loja | build assinado e submissão não existem na pipeline |

## Comandos

```sh
npm run verify                # typecheck + lint + testes unitários + export web
npm run verify:local-e2e      # Supabase local (Docker) + pgTAP + Playwright
npx playwright test e2e/flows/history.spec.mjs   # um fluxo só (exige Supabase local e env; ver scripts/verify-local-e2e.mjs)
npm test -- src/domain/__tests__/date.test.ts    # um teste unitário
```
