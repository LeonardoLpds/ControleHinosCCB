# Plano de Migração de UX e Fluxos — Controle de Hinos CCB

**Referências:**
- Spec de UX: [especifica_o_de_ux_fluxos_e_wireframes_controle_de_hinos_ccb.md](./especifica_o_de_ux_fluxos_e_wireframes_controle_de_hinos_ccb.md)
- Wireframe: [wireframe.png](./wireframe.png)
- Glossário: [GLOSSARY.md](../GLOSSARY.md)
- ADRs: [0001](./adr/0001-usuario-pertence-a-uma-comum-congregacao.md), [0004](./adr/0004-auto-admin-sem-confirmacao.md), [0005](./adr/0005-remocoes-sao-definitivas.md)

**Decisões consolidadas:**
- Auto-Admin sem confirmação prévia (`ADR 0004`), com recuperação em outro aparelho via login verificado (`Magic Link` / `Google`) que corresponda a `memberships.email` ou via `Vincular Conta`.
- **3 Tipos de culto** mantidos (`Culto Oficial`, `Reunião de Jovens e Menores`, `Santa Ceia`).
- **Coro** usado em todo lugar (substituindo "Corinho").
- **Comum Congregação** mantido como termo canônico de domínio; dados adicionais (cidade, endereço, detalhes do ensaio) ficam opcionais para pós-piloto.
- Schema do Supabase evolui em inglês via novas migrations sem quebrar o histórico existente.

---

## Fase 1 — Piloto (Nova UX e Fluxo Inicial)

Fatia por fatia, em ordem de execução, cada uma verificável de forma independente.

### Fatia 1: Evolução do Schema e RPCs no Supabase
- **Objetivo:** Suportar onboarding sem atrito, autocomplete trigram, Auto-Admin sem confirmação, recuperação por e-mail verificado, convite para `admin`, solicitação de acesso (`write`/`admin`) e pendências de ensaio.
- **Migration (`supabase/migrations/`):**
  1. Habilitar extensão `pg_trgm` e criar índice `GIN (name gin_trgm_ops)` em `public.congregations`.
  2. Tornar `congregations.city` nullable (`ALTER COLUMN city DROP NOT NULL`).
  3. Adicionar `email TEXT` em `public.memberships` (indexado para busca na recuperação).
  4. Atualizar `create_congregation(congregation_name, member_name, member_email, congregation_city DEFAULT NULL)`: remover exigência de `is_confirmed_user()`, validar formato básico de e-mail, aceitar `signInAnonymously()` e gravar `email` em `memberships`.
  5. Criar `search_congregations(query_text)` usando `pg_trgm` (`similarity` / `%`) e `find_exact_congregation(query_text)` (comparação normalizada sem acento/caixa).
  6. Criar `recover_membership_by_verified_email()`: quando usuário autenticado via Magic Link/OAuth (`email_confirmed_at IS NOT NULL`) não tiver `membership`, localizar `memberships` com `lower(email) = lower(auth.email)` e transferir/vincular para o `auth.uid()` atual.
  7. Expandir `invitations.role` e `issue_invitation` para aceitar `'admin'` além de `'read'` e `'write'`.
  8. Expandir `write_requests` (ou criar coluna `requested_role access_role NOT NULL DEFAULT 'write'`) para suportar pedidos de `'write'` ou `'admin'`, atualizando `request_access(target_role)` e `review_write_request` (ou `review_access_request`).
  9. Criar tabela `rehearsal_items` (`id`, `congregation_id`, `performance_id` nullable, `kind`, `number`, `reason`, `status` `'pending' | 'done'`, `created_by`, `done_by`, `done_at`, `created_at`) com RLS + Realtime + RPCs (`mark_for_rehearsal`, `resolve_rehearsal_item`, `reopen_rehearsal_item`).
  10. Atualizar `leave_congregation()` mantendo a trava da `ADR 0001` (último `admin`, não apenas admin confirmado).
- **Verificação:** Testes SQL (`supabase/tests/rls_and_permissions.test.sql`) e Vitest cobrindo todas as RPCs e políticas RLS.

### Fatia 2: Navegação, Roteamento RBAC e Menu Hambúrguer (`Drawer`)
- **Objetivo:** Sair da tela única monolítica (`src/app/index.tsx`) para rotas separadas com roteamento por papel e `Drawer`.
- **Implementação:**
  1. Configurar `@react-navigation/drawer` / `expo-router/drawer` (ou `Drawer` customizado compatível com Web PWA + Android) em `src/app/_layout.tsx` e grupo autenticado.
  2. Regra de entrada:
     - Sem sessão/sem `membership` → **Tela 1 (`Inicial`)**.
     - Papel `write` ou `admin` → **Tela 3 (`Lançamento Rápido`)**.
     - Papel `read` → **Tela 4 (`Histórico`)**, bloqueando acesso à rota de lançamento.
  3. Itens do Drawer:
     - Cabeçalho: nome da Comum Congregação, nome do usuário + papel.
     - `Lançar Hinos (Culto)` (oculto para `read`).
     - `Histórico de Cultos`.
     - `Ensaio Mensal`.
     - `Analítica (Em breve)` (placeholder no piloto).
     - `Gerar Convite` (apenas `admin` → abre Bottom-Sheet).
     - `Solicitar Acesso` (apenas `read` ou `write` → abre Bottom-Sheet).
     - `Criar Conta` / `Vincular Conta` (rótulo dinâmico conforme `email` / vínculo no Auth).
     - `Sair da Comum`.
     - Rodapé fixo: `Apoiar projeto no Ko-fi` (link externo opcional no piloto).
- **Verificação:** Navegação testada em Web (Playwright) e typecheck/unit tests para guarda de rotas por papel.

### Fatia 3: Tela 1 (`Inicial`) e Tela 2 (`Nova Congregação`)
- **Objetivo:** Onboarding sem atrito fiel ao wireframe (`docs/wireframe.png`).
- **Implementação:**
  1. **Tela 1 (`Inicial`)**: Campo `Nome`, campo `Comum Congregação` com autocomplete (`pg_trgm` a partir de 2 caracteres), botão `Entrar`, links inferiores `Já tenho conta` e `Entrar com convite`.
  2. Ao tocar `Entrar`: verifica match exato normalizado (`find_exact_congregation`). Se existir → `signInAnonymously()` silencioso + `join_congregation` (`read`) → redireciona para **Histórico**. Se não existir → navega para **Tela 2** preservando `Nome` e nome da `Comum Congregação`.
  3. **Tela 2 (`Nova Congregação`)**: Cabeçalho com voltar (`←`), texto da spec, campo único `E-mail` (validação sintática) e botão `Entrar`. Executa `signInAnonymously()` + `create_congregation` (`admin`) → redireciona para **Tela 3 (`Lançamento Rápido`)**.
  4. **Modal/Tela `Já tenho conta`**: Suporte a `E-mail + Senha` e `Magic Link` (e botão `Google` preparado via flag de config). Após login, chama `recover_membership_by_verified_email()` se ainda não houver `membership`.
  5. **Modal `Entrar com convite` + Deep Link `?invite=CODIGO`**: Lê parâmetro `?invite=` automaticamente na URL/deep link ou aceita código colado manualmente, executa `signInAnonymously()` se necessário + `redeem_invitation` e roteia conforme o papel recebido.
- **Verificação:** Fluxos E2E (Playwright) para entrada em comum existente (`read`), criação de nova comum (`admin`), resgate de convite e recuperação via Magic Link.

### Fatia 4: Tela 3 (`Lançamento Rápido`) Minimalista + Marcar para Ensaio
- **Objetivo:** Interface de foco único para uso durante o culto.
- **Implementação:**
  1. Cabeçalho apenas com ícone `☰`.
  2. Linha de contexto: `Culto Oficial ✎` (abre Bottom-Sheet com os **3 tipos**: `Culto Oficial`, `Reunião de Jovens e Menores`, `Santa Ceia`) e data `DD/MM/AAAA 📅` (abre Date Picker nativo/web para retroativos).
  3. Etiqueta `Posição: S ▾` (abre seletor rápido `S`, `1`..`6`, `E`, `Extra`, avançando automaticamente após cada `OK`).
  4. Bloco único de entrada: `[Dropdown: Hino | Coro] + [Input numérico] + [Botão OK]`. Validação `1–480` para `Hino` e `1–6` para `Coro`, teclado numérico (`number-pad` / `numeric`), foco contínuo após `OK`.
  5. Sem lista de hinos do dia na Tela 3.
  6. Botão contextual `Marcar [XXX] para ensaio`: oculto se não houver hino lançado no culto selecionado; após confirmar um hino, exibe o código do último lançado. Ao tocar, abre Bottom-Sheet com campo de motivo e botão `Salvar` (grava em `rehearsal_items`).
- **Verificação:** Testes unitários de validação (`1-480` / `1-6`, avanço de posição) e E2E do lançamento sequencial + marcação de ensaio.

### Fatia 5: Tela 4 (`Histórico`) e Tela 5 (`Ensaio Mensal`)
- **Objetivo:** Consulta em tempo real, correções/exclusões e gestão das pendências de ensaio.
- **Implementação:**
  1. **Histórico**: Filtro por data e tipo de culto, atualização via Realtime. `read` apenas visualiza; `write`/`admin` podem editar posição/número, remover (remoção definitiva, `ADR 0005`) e marcar qualquer hino histórico para ensaio.
  2. **Ensaio Mensal**: Lista de pendências em aberto e concluídas (`rehearsal_items`). `write`/`admin` podem marcar como `Concluído`, reabrir ou adicionar hino manualmente para ensaio; `read` apenas visualiza.
- **Verificação:** Testes E2E de Realtime/Histórico e conclusão de pendência de ensaio por papel.

### Fatia 6: Governança no Drawer (`Convites`, `Solicitar Acesso`, `Vincular Conta`)
- **Objetivo:** Completar os fluxos de acesso e upgrade de conta no piloto.
- **Implementação:**
  1. **Bottom-Sheet `Gerar Convite` (`admin`)**: Opções `Leitura`, `Escrita`, `Admin`. Gera código único, copia link (`?invite=CODIGO`) + código para o Clipboard e aciona `Share` nativo.
  2. **Bottom-Sheet `Solicitar Acesso` (`read`/`write`)**: Permite pedir `Escrita` ou `Admin`; registra em `write_requests` / `access_requests`.
  3. **Gestão de Solicitações e Membros (`admin`)**: Acessível pelo Drawer (ou aba dentro de Gestão) para aprovar/recusar solicitações e alterar/remover membros.
  4. **Tela `Vincular Conta` / `Criar Conta`**: Permite definir e-mail+senha ou vincular conta (Google quando habilitado via config), preservando `auth.uid()` e `membership`.
- **Verificação:** Testes E2E de convite `admin`, solicitação de acesso e vínculo de conta.

---

## Fase 2 — Pós-Piloto (Fora da Primeira Versão)

Itens previstos na spec de UX que ficam separados para depois do piloto:
1. **Tela de Analítica:** Ranking de hinos mais/menos tocados, repertório ocioso (nunca tocados), filtros por período e tipo de culto (`Hino` / `Coro`).
2. **Ativação do Google OAuth:** Configuração de credenciais Google Cloud + Supabase Auth para Web e Android.
3. **Notificações (E-mail / Push):** Disparo automático aos admins quando houver nova `Solicitação de acesso`.
4. **Dados Adicionais da Comum Congregação:** Campos opcionais de cidade, endereço e dia/horário do ensaio mensal na configuração da comum.
5. **Monetização e Apoio:** Banners AdSense (Web) / AdMob (Mobile) exclusivamente nas telas secundárias (`Histórico`, `Ensaio Mensal`, `Analítica`) e ativação final do link Ko-fi.
