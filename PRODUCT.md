# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

Irmãos de uma **Comum Congregação** da CCB. Durante o culto, vários operadores com papel `escrita` ou `admin` registram hinos ao mesmo tempo no mesmo culto. Quem tem papel `leitura` apenas consulta o histórico. O dirigente da orquestra (ou quem opera o hinário) é o operador típico.

## Product Purpose

Registrar, compartilhar e consultar **Hinos** e **Coros** executados nos cultos de uma Comum Congregação. Sucesso: duas pessoas conectadas veem o mesmo culto; cada item confirmado aparece uma vez, na ordem certa; o fluxo continua após falha de rede sem descartar o texto digitado. O piloto valida esse fluxo antes de métricas, ensaios mensais e monetização.

## Positioning

Registro compartilhado em tempo real por Comum Congregação, com entrada rápida e posicional durante o culto: sem catálogo completo de hinos, apenas tipo + número, posição litúrgica, append atômico no servidor e retry idempotente. Isolamento multi-tenant por RLS.

## Operating Context

- Uso durante o culto, em Android e PWA, com uma mão e pouco tempo.
- Tela de lançamento: teclado numérico embutido, número sempre com 3 dígitos (001, 020, 123), posição litúrgica à direita do tipo de culto, última execução em destaque no rodapé.
- Navegação por papel: `escrita`/`admin` começam no lançamento rápido; `leitura` começa no histórico.
- Tipos de culto: Oficial, Reunião de Jovens e Menores, Santa Ceia.
- Posições litúrgicas: silêncio, hinos 1 a 6, encerramento, extra.
- Convites de uso único com papel; solicitações de acesso aprovadas por admin.
- A tela de lançamento aceita data retroativa; o histórico permite consultar, corrigir e remover.
- Pendências de ensaio mensal ligadas a execuções.
- Idioma do produto: pt-BR.

## Capabilities and Constraints

- Piloto atende Android e web (PWA). iOS fica fora do primeiro marco; operação offline e sincronização tardia também.
- **Hino** é tipo + número validado de 1 a 480; **Coro** é 1 a 6, digitado só com o número e exibido com prefixo `C` (`C2`). Não existe catálogo de 486 linhas.
- Um **Usuário** pertence a uma única Comum Congregação por vez (ADR 0001); a Comum mantém ao menos um admin confirmado; remoções são definitivas (ADR 0005); o primeiro admin é auto-admin sem confirmação prévia de e-mail (ADR 0004).
- Backend Supabase (Auth, Postgres/RLS, Realtime); Expo Router no app.
- Anúncios só depois do piloto; o link de apoio ao Ko-fi fica no menu, nunca na entrada do culto.
- Decisões ainda abertas: métricas, escopo dos ensaios mensais, detalhes de monetização, convite de múltiplo uso.

## Brand Commitments

Nome: **Controle de Hinos CCB**; nome curto: **Hinos CCB**. Vocabulário de domínio definido em `GLOSSARY.md` (Hino, Coro, Culto, Execução, Comum Congregação, Papel de acesso).

Identidade visual: monochrome, tipográfica e plana, na direção "quadro de hinos" documentada em `DESIGN.md`. Uma tinta sobre papel, raio zero, números como protagonistas, labels minúsculas em caixa alta e teclado numérico embutido.

## Evidence on Hand

- Documentação real: `README.md`, `GLOSSARY.md`, `docs/PILOT.md`, `docs/architecture.md`, especificação de UX com wireframes (`docs/especifica_o_de_ux_fluxos_e_wireframes_controle_de_hinos_ccb.md`), ADRs 0001, 0004-0010 (0003 substituída pela 0005; 0002 removida).
- Implementação: rotas em `src/app/`, regras puras em `src/domain/` (testadas em `src/domain/__tests__/`), acesso a dados em `src/data/`, migrations e testes pgTAP em `supabase/`, e2e Playwright.
- Sem depoimentos, clientes, benchmarks ou métricas públicas: não fabricar.

## Product Principles

1. Durante o culto, velocidade e confiabilidade vencem completude: tela mínima e nada de limpar o campo antes da confirmação do servidor.
2. Verdade compartilhada por Comum Congregação: tempo real para quem tem acesso, isolamento estrito para os demais.
3. O papel define a navegação: `leitura` consulta, `escrita` registra e corrige, `admin` administra.
4. Guardar o que é usado, apagar o que não é: remoção definitiva, sem trilha de auditoria.
5. Entrada sem atrito primeiro; identidade durável depois, mas recuperável.

## Accessibility & Inclusion

Operação durante o culto com uma mão e pouco tempo: alvos de toque grandes, alto contraste e poucos passos. O teclado numérico embutido garante alvos grandes e evita o teclado do aparelho; o número sempre em 3 dígitos reduz erro de leitura. Nenhum requisito formal de leitor de tela confirmado além do padrão da plataforma. Idioma pt-BR.
