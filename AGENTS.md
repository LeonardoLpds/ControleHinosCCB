# AGENTS.md

App Expo/React Native (Expo Router + TypeScript + Supabase). Priorize padrões mobile-first, performance e compatibilidade entre plataformas.

## Expo muda a cada SDK — não confie na memória

Cada SDK do Expo traz mudanças que quebram APIs antigas. Antes de escrever código que toque em API do Expo, EAS ou React Native:

1. Leia a versão maior do pacote `expo` no `package.json`.
2. Busque a documentação da versão correspondente: `https://docs.expo.dev/versions/v<major>.0.0/`.
3. Para o resto, busque https://docs.expo.dev/llms.txt — índice de toda a documentação do Expo, com correções de equívocos comuns de LLM. Siga os links até a página específica; nunca responda de memória.

## Comandos

```bash
npm run verify          # gate local completo: typecheck + lint + testes + export web
npm run verify:local-e2e # Supabase local + pgTAP + Playwright (exige Docker e Chromium)
npm run android         # build manual do app Android
npx expo install <pkg>   # sempre para adicionar dependência compatível com o SDK
npx expo-doctor         # diagnostica dependências e configuração
```

Só declare uma tarefa pronta com a saída de `npm run verify` verde. Rode `verify:local-e2e` quando o fluxo de usuário mudar.

## Mapa de pastas

- `src/app/` — rotas (Expo Router); cada arquivo é uma tela e `_layout.tsx` define navegadores.
- `src/features/` — hooks de tela e casos de uso por domínio (histórico, lançamento, membros, ensaio).
- `src/components/` — UI reutilizável (kit, overlays, lançamento, tipografia).
- `src/context/` — providers React (sessão, tema).
- `src/hooks/` — hooks de plataforma compartilhados (breakpoints, movimento reduzido, convite).
- `src/domain/` — regras puras de domínio e testes (`*.test.ts`).
- `src/data/` — acesso a dados, Realtime e cliente Supabase tipado (`Result`/`AppError`).
- `src/lib/` — helpers de dados sem estado (histórico, convites, layout, ensaio).
- `supabase/` — migrations e testes pgTAP.
- `docs/testing.md` — mapa de provas por área: nível (unit/db/e2e/manual), arquivo e comando.
- `docs/architecture.md` — arquitetura-alvo: camadas, contratos dos módulos-núcleo e decisões (ADRs em `docs/adr/`).
- `e2e/` — specs Playwright.
- `scripts/` — automação de verificação e scaffolding.

## Regras

- Só chaves públicas `EXPO_PUBLIC_*` vão para o cliente; segredos ficam no servidor/Supabase.
- RLS é a autoridade de autorização: toda tabela exposta precisa de policy; validação no cliente é só UX.
- `android/` e `ios/` são gerados (Continuous Native Generation). Nunca edite à mão; configure em `app.json` e config plugins.
- Prefira módulos Expo recomendados a bibliotecas de terceiros.
- `supabase/schema.sql` é gerado, nunca editado à mão; rode `npm run schema:dump` depois de migration nova.

## Skills de agente

- Issues e specs: GitHub Issues, via `gh`. Ver `docs/agents/issue-tracker.md`.
- Documentação de domínio: `GLOSSARY.md` e `docs/adr/`. Ver `docs/agents/domain.md`.
