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
```

O workflow do GitHub também executa testes RLS com uma instância Supabase descartável. O app suporta Android e web; iOS, sincronização offline, métricas e remoção física ficam fora do piloto.
