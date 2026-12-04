# Plano de desenvolvimento — Controle de Hinos CCB

**Status:** proposta para revisão. Nenhuma implementação está autorizada ou iniciada.

## Objetivo

Construir primeiro um fluxo confiável para registrar e consultar os hinos executados em cultos de uma Comum Congregação, com uso compartilhado em Android e web. Validar esse fluxo num piloto controlado antes de ampliar para métricas, ensaios mensais e monetização.

## Decisões de produto

- O primeiro marco atende várias Comuns Congregações. Cada usuário pertence a uma por vez, pode sair e entrar em outra, e perde acesso à anterior. O último admin confirmado deve transferir a administração antes de sair.
- Um usuário pode entrar anonimamente numa Comum Congregação existente, com acesso de leitura e opção de solicitar escrita; criar uma nova Comum Congregação exige identidade Google ou e-mail vinculada para seu primeiro admin. Cada Comum Congregação deve manter pelo menos um admin confirmado.
- O piloto inclui solicitações e aprovação de escrita, além de convites de uso único que atribuem papel; o prazo de 48 horas segue o valor padrão do tech design.
- Papéis: leitura consulta os dados; escrita registra, edita e remove execuções; admin também administra membros/configurações e pode remover cultos inteiros.
- Tipos de culto: **Oficial**, **Reunião de Jovens e Menores** e **Santa Ceia**. Tipos diferentes podem ocorrer na mesma data. O culto Oficial é o contexto inicial do dia.
- O app abre o culto existente para a data e tipo. Quando não existe, cria-o junto com o primeiro hino confirmado. O fluxo do app evita criar um segundo culto do mesmo tipo na data; não haverá restrição única no banco.
- Hino é apenas tipo + número validado de 1 a 480; corinho é um hino curto de um único coro, numerado de 1 a 6 e digitado com prefixo `C`. Não será necessário cadastrar 486 linhas de catálogo.
- As execuções guardam a posição: silêncio, hinos 1 a 6, encerramento e extras. Cada confirmação limpa o campo e avança para a próxima posição. Repetir o mesmo hino/corinho conta como outra execução.
- O registro funciona com conexão. Mudanças aparecem em tempo real para usuários com acesso à mesma Comum Congregação. O histórico permite consultar, lançar cultos passados, corrigir e remover execuções.
- Remoções são lógicas, preservam quem/quando removeu e podem ser recuperadas por admin.
- A versão web será PWA. Android e web entram no piloto; iOS fica fora do primeiro marco.
- Depois do piloto, entregar métricas e depois ensaios mensais. Anúncios e Ko-fi entram após o piloto e antes do lançamento público; a tela de entrada do culto permanece sem anúncios.

## Estado atual do repositório

- O projeto é um starter Expo SDK 58 / React Native 0.88.1 com Expo Router. As telas atuais ainda mostram o exemplo “Welcome to Expo” e “Explore”.
- `app.json` configura `web.output: "server"`; ainda não há fluxo PWA, cliente Supabase, esquema/migrations ou testes de produto.
- O projeto já inclui as orientações para Expo e documentação de domínio. O vocabulário está em [`GLOSSARY.md`](../GLOSSARY.md); decisões duráveis estão em [`docs/adr/`](./adr/).

## Fases propostas

### 0. Preparar a base e validar os alvos

1. Substituir as telas e componentes de exemplo pela estrutura do produto, preservando Expo Router e os alvos Android/web.
2. Configurar ambientes separados de desenvolvimento e piloto para Supabase e EAS; não colocar segredos em variáveis públicas do app.
3. Fazer uma prova técnica pequena de PWA com o SDK 58 atual: manifesto, instalação, registro de service worker, atualização segura do cache e hospedagem compatível com a saída web escolhida.
4. Definir comandos básicos de lint/typecheck e um processo de migrations versionadas.

**Saída:** app inicializa nos dois alvos e decisões de build/deploy são comprovadas antes de criar a experiência completa. O Expo documenta PWA como uma camada que requer manifesto/service worker e alerta que cache agressivo pode impedir atualizações; a config atual de saída `server` deve ser considerada no spike. [Expo PWA](https://docs.expo.dev/guides/progressive-web-apps/) · [Publicação web no Expo](https://docs.expo.dev/guides/publishing-websites/)

### 1. Identidade, Comum Congregação e segurança

1. Criar migrations para Comuns Congregações, perfil/vínculo único, solicitações de escrita, papéis e convites de uso único.
2. Implementar sessão anônima para participantes; exigir identidade vinculada para o primeiro admin e manter sempre ao menos um admin confirmado.
3. Implementar criar/descobrir/entrar numa Comum Congregação, pedir escrita, aprovar usuários, convidar por código e trocar de Comum Congregação com perda do acesso anterior.
4. Escrever políticas RLS por papel e Comum Congregação para toda tabela operacional; proteger funções `SECURITY DEFINER`, minimizar privilégios e testar leituras/escritas cruzadas.
5. Ao vincular identidade, atualizar a sessão antes de depender de claims de autenticação nas políticas.

**Saída:** isolamento multi-tenant demonstrado para leitura, escrita, convite, troca de Comum Congregação e administração. A conta anônima do Supabase não é recuperável após sair, limpar dados do navegador ou mudar de dispositivo; usuários podem vinculá-la a uma identidade permanente. [Supabase — contas anônimas](https://supabase.com/docs/guides/auth/auth-anonymous) · [Converter uma conta anônima](https://supabase.com/docs/guides/auth/auth-anonymous/convert)

### 2. Registro rápido do culto e atualização compartilhada

1. Criar modelos/migrations para cultos e ocorrências, armazenando tipo+número do item, posição litúrgica, ordem e autoria.
2. Validar `1..480` para hinos e `1..6` para corinhos tanto na interface quanto no banco; guardar inteiros e não manter catálogo preenchido.
3. Implementar contexto do dia, seletor dos três tipos, campo de entrada rápida, posição atual, avanço automático, extras, edição e repetição legítima de itens.
4. Fazer uma operação de servidor “buscar ou criar culto” por Comum Congregação/data/tipo, sem índice único, para que clientes simultâneos reutilizem o mesmo culto.
5. Fazer append de execução com ordem/posição atômica e chave de idempotência por submissão. Isso evita colisões entre operadores e duplicação por retry de rede, preservando execuções repetidas intencionais.
6. Inscrever clientes autorizados em mudanças em tempo real; confirmar que nenhum evento ou registro de outra Comum Congregação chega ao cliente.

**Saída:** duas pessoas conectadas veem o mesmo culto; cada item confirmado aparece uma vez, na ordem certa, e o fluxo continua após falha de rede sem descartar o texto digitado.

### 3. Histórico, correções e recuperação

1. Consultar cultos passados por data e tipo e registrar um culto retroativo.
2. Corrigir/remover/restaurar execuções segundo o papel de acesso; somente admin remove/restaura um culto inteiro.
3. Gravar uma trilha de remoção/restauração com autor e horário, sem apagar definitivamente o registro.
4. Testar que itens removidos não entram nas contagens e que a restauração recupera histórico e métricas.

**Saída:** o piloto corrige enganos de lançamento e recupera remoções acidentais sem perder autoria ou histórico.

### 4. Preparar e executar o piloto

1. Fechar os fluxos de onboarding, registro, histórico, membros e convites em Android e PWA.
2. Validar leitura/escrita/admin e isolamento entre duas Comuns Congregações com testes de políticas/RPC; revisar concorrência e recuperação de conta.
3. Fazer teste de uso em aparelho Android e navegador instalado, incluindo conexão lenta, falhas de gravação, retomada e atualização PWA.
4. Publicar uma versão piloto e acompanhar feedback numa Comum Congregação controlada; corrigir problemas antes de ampliar.

**Critério de saída:** admin protegido e recuperável, usuários conseguem registrar e corrigir cultos, usuários da mesma Comum Congregação veem mudanças em tempo real, e usuários de outra Comum Congregação não veem os dados.

### 5. Métricas

Depois de validar dados reais no piloto: ranking de execuções, última execução, itens mais/menos/nunca executados e filtros por período, tipo de culto e repertório. Cada execução repetida conta separadamente; remoções recuperáveis não contam enquanto estiverem removidas.

### 6. Ensaios mensais

Depois de métricas: marcar execução para ensaio com justificativa e naipes/vozes opcionais, agrupar pendências e concluir itens trabalhados. Preservar o vínculo com o culto de origem mesmo que o hino seja corrigido ou removido depois.

### 7. Monetização e lançamento público

Após o piloto, preparar AdSense na web, AdMob no app e link Ko-fi em telas secundárias; nunca inserir anúncios na entrada do culto ou intersticiais. Confirmar consentimento, comportamento por plataforma, configuração de IDs e revisão das políticas das lojas antes de habilitar. Abrir o serviço ao público depois de estabilizar o piloto, segurança e suporte operacional.

## Plano de trabalho com OpenCode

O trabalho será dividido em tarefas verticais pequenas e sequenciais, com o agente trabalhando no projeto pelo Orca/OpenCode. Nenhuma tarefa será iniciada antes da aprovação deste plano.

1. **Fundação + domínio/RLS:** migrations, papéis, vínculo único, identidade do primeiro admin, convites e testes de isolamento. É o trabalho de maior risco; usar Codex/Gemini para a implementação ou revisão de segurança e registrar a justificativa.
2. **Onboarding e gestão de acesso:** fluxos de conta, Comum Congregação, solicitações, convites e transferência segura do admin.
3. **Registro em tempo real:** contrato de escrita do backend primeiro; depois, UI de entrada rápida e posições litúrgicas em Android/web.
4. **Histórico e recuperação:** listagem, correções, remoção/restauração e trilha de autoria.
5. **Integração e piloto:** build PWA/Android, RLS/concurrency checks e validação ponta a ponta.
6. Após o piloto, workers separados para métricas, ensaio mensal e monetização conforme as dependências acima.

Cada worker recebe um spec ordenado com objetivo, arquivos/contexto, limites, resultado esperado e verificação. O orquestrador revisa cada resultado antes de iniciar a próxima fatia e mantém segredos fora de prompts.

## Riscos que o plano trata explicitamente

- **Isolamento entre Comuns Congregações:** RLS não pode depender apenas de filtros da tela; cobrir todas as tabelas e funções com testes negativos.
- **Acesso perdido de admin:** exigir ao menos um admin com identidade vinculada; bloquear saída/remoção do último admin confirmado até haver transferência.
- **Cultos duplicados sem unicidade no banco:** buscar/criar numa operação atômica do servidor; monitorar esse cenário no piloto.
- **Dois operadores no mesmo culto:** ordem e posição definidas no servidor; Realtime atualiza outros clientes. Supabase Postgres Changes é simples para o piloto, mas seus eventos são autorizados por assinante; manter filtros/RLS baratos e avaliar Broadcast se a escala crescer. [Supabase — Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) · [Inscrição em mudanças](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes)
- **PWA servindo bundle antigo:** limitar cache de service worker ao shell, validar atualização e evitar cache persistente de API/autenticação.
- **Falha de gravação online:** não limpar o campo nem avançar a posição até confirmação do servidor; manter rascunho para retry idempotente.

## Fora do primeiro marco

- iOS; operação offline e sincronização tardia; catálogo de hinos com títulos; métricas; ensaios mensais; anúncios/Ko-fi; convite de múltiplo uso.
- Novos papéis, múltiplas Comuns Congregações simultâneas por usuário ou edição ilimitada de dados administrativos por quem tem escrita.
