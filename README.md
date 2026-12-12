# Controle de Hinos CCB

App para registrar, compartilhar e consultar hinos e coros executados nos cultos das Comuns Congregações, em Android e web instalável (PWA).

## Como funciona

```mermaid
flowchart LR
  Operador[Operador Android ou PWA] --> App[App Expo com expo-router]
  App --> Regras[Regras puras de domínio]
  App --> Dados[Acesso a dados]
  Dados --> Supabase[Supabase: Auth, RPC, Realtime, RLS]
  Supabase --> Postgres[Postgres]
```

As regras puras ficam em `src/domain` e o acesso a dados em `src/data`. RLS é a autoridade de permissão: a UI nunca decide acesso sozinha, e o cliente usa só a chave pública.

## Estrutura

```
src/
  app/         rotas do expo-router; cada rota compõe uma tela
  features/    hook de tela e caso de uso, um domínio por pasta
  domain/      regras puras, tipos canônicos e vocabulário
  data/        repositórios, auth, Realtime e cliente Supabase tipado
  components/  kit de primitivas e overlays, sem regra de negócio
```

O mapa completo de pastas está em [AGENTS.md](AGENTS.md).

## Rodando

Pré-requisitos: Node, Docker para o Supabase local e um projeto Supabase.

```sh
npm ci
cp .env.example .env    # preencha a URL e a chave publishable do Supabase
npx expo start          # Android: pressione a
npx expo start --web    # web/PWA
```

Para o backend local:

```sh
npx supabase start
npx supabase db reset
```

O `.env` guarda só chaves públicas `EXPO_PUBLIC_*`. Nunca use `service_role` no app.

## Verificação

| Comando | O que roda |
| --- | --- |
| `npm run verify` | typecheck + lint + testes unitários + export web |
| `npm run verify:local-e2e` | Supabase local (Docker) + pgTAP + Playwright |

Antes do e2e, instale o navegador com `npx playwright install chromium`. O primeiro gate é o mínimo local; o segundo cobre banco, RLS e fluxos reais.

## Documentação

| Doc | Conteúdo |
| --- | --- |
| [Arquitetura](docs/architecture.md) | camadas, contratos dos módulos e decisões |
| [Mapa de provas](docs/testing.md) | o que cada área prova e em que nível |
| [Piloto](docs/PILOT.md) | deploy, CI/CD, Android e PWA |
| [Glossário](GLOSSARY.md) | vocabulário do domínio |
| [ADRs](docs/adr/) | decisões registradas |
