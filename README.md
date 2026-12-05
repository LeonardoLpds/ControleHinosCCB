# Controle de Hinos CCB

Aplicativo Expo Router para registrar, compartilhar e consultar Hinos e Corinhos executados em Cultos. O piloto atende Android e web instalável (PWA), com Supabase Auth, Postgres/RLS e Realtime.

## Início rápido

1. Copie `.env.example` para `.env` e preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` com valores do projeto de desenvolvimento. Nunca use a chave `service_role` no app.
2. Instale dependências com `npm ci`.
3. Inicie Android com `npx expo start` e a tecla `a`; inicie web com `npx expo start --web`. Para testar e-mail/callback num Android instalado, use o profile EAS `development`, que mantém um esquema de link estável.
4. Configure o backend local com Docker e Supabase CLI: `npx supabase start`, `npx supabase db reset`, `npx supabase test db`.

As migrations e testes estão em `supabase/`. Os passos para preparar Supabase local/remoto, validar Android/PWA, instalar a PWA e executar o piloto estão em [docs/PILOT.md](docs/PILOT.md).

## Verificação

```sh
npm test
npm run typecheck
npx expo lint
npm run web:export
npx playwright install chromium
npm run verify:local-e2e
```

O workflow do GitHub roda uma aplicação web real contra Supabase local para retry após resposta perdida e gravações concorrentes, além dos testes pgTAP de isolamento e autorização. A matriz automatizada e os passos manuais que ainda dependem de domínio, projeto Supabase, assinatura EAS ou aparelhos reais estão em [docs/PILOT.md](docs/PILOT.md). O app suporta Android e web; iOS, sincronização offline, métricas e remoção física ficam fora do piloto.
