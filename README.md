# Controle de Hinos CCB

Aplicativo Expo Router para registrar, compartilhar e consultar Hinos e Coros executados em Cultos. O piloto atende Android e web instalável (PWA), com Supabase Auth, Postgres/RLS e Realtime.

## Início rápido

1. Copie `.env.example` para `.env` e preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` com valores do projeto de desenvolvimento. A chave publishable e a chave `anon` legada são públicas; o app ainda aceita `EXPO_PUBLIC_SUPABASE_ANON_KEY` como alternativa. Nunca use a chave `service_role` no app.
2. Instale dependências com `npm ci`.
3. Inicie Android com `npx expo start` e a tecla `a`; inicie web com `npx expo start --web`. Para testar e-mail/callback num Android instalado, use o profile EAS `development`, que mantém um esquema de link estável.
4. Configure o backend local com Docker e Supabase CLI: `npx supabase start`, `npx supabase db reset`, `npx supabase test db`.

As migrations e testes estão em `supabase/`. O mapa de provas por área está em [docs/testing.md](docs/testing.md) e a arquitetura em [docs/architecture.md](docs/architecture.md). Os passos para preparar Supabase local/remoto, validar Android/PWA e executar o piloto estão em [docs/PILOT.md](docs/PILOT.md).

## Verificação

```sh
npm run verify                # typecheck + lint + testes + export web
npx playwright install chromium
npm run verify:local-e2e      # Supabase local + pgTAP + Playwright (exige Docker)
```

`npm run verify` é o gate local completo. `npm run verify:local-e2e` sobe um Supabase local com Docker, aplica migrations, roda pgTAP e os fluxos Playwright.

O workflow do GitHub roda uma aplicação web real contra Supabase local para retry após resposta perdida e gravações concorrentes, além dos testes pgTAP de isolamento e autorização. Pull requests executam apenas os checks, sem secrets e sem deploy. Em push no `main`, a mesma pipeline aplica migrations pendentes no Supabase piloto e publica o site na Vercel, somente depois dos checks. O run `47566560576` confirmou essa ordem: checks, e2e local, dry-run e aplicação da migration, depois deploy de produção na Vercel. A PWA foi instalada e validada no domínio público; a matriz automatizada e os passos manuais que ainda dependem de aparelhos reais e de eventos Realtime entre contas estão em [docs/PILOT.md](docs/PILOT.md). O app suporta Android e web; iOS, sincronização offline e métricas ficam fora do piloto.

## Build Android do piloto

O workflow manual **Build Android pilot** (`.github/workflows/build-android-pilot.yml`) inicia um build EAS Android com o perfil `pilot`. Ele roda apenas por `workflow_dispatch`, aceita somente a branch `main`, usa o GitHub Environment `pilot` e exige o secret `EXPO_TOKEN` nesse environment. O commit selecionado precisa conter o vínculo do projeto EAS no app config (`owner` e `extra.eas.projectId`); o `main` já tem essas chaves desde o commit `9704ee0`, e um commit sem elas falha na verificação antes do build. Esse vínculo é separado do secret `EXPO_TOKEN`. Para disparar, abra **Actions** → **Build Android pilot** → **Run workflow** na `main`. O job verifica o vínculo EAS, enfileira o build na nuvem e termina sem aguardá-lo; ele não publica em loja, não envia atualização EAS e não roda em push nem em pull request. O run `47567318703` enfileirou o build `ed654ac9-38dc-4a4d-ab10-f0e58fd81a36`, que o proprietário instalou e usou em um aparelho Android. Passos e pré-requisitos completos estão em [docs/PILOT.md](docs/PILOT.md).
