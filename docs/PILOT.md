# Piloto: setup e verificação

O cliente usa apenas a URL e a chave `anon`/publishable do Supabase, protegidas por RLS. Nunca configure `service_role` ou senha do banco em `EXPO_PUBLIC_*`, no bundle do app ou no repositório.

## Ambiente atual

O piloto usa um projeto Supabase hospedado e um projeto Expo/EAS. O projeto Supabase alvo é o ref `bxamwkrtywoktfmrvmel`, selecionado pela variável `SUPABASE_PROJECT_REF` do GitHub. Um push no `main` executa os checks e, somente se todos passarem, aplica as migrations pendentes nesse projeto e publica o site na Vercel, nessa ordem. O run `47566560576` concluiu essa pipeline com sucesso: checks, e2e local, dry-run e aplicação da migration, e deploy de produção na Vercel. Desenvolvimento local usa Supabase Local para testes. As variáveis públicas dos ambientes EAS `development`, `preview` e `production` já apontam para o mesmo projeto `bxamwkrtywoktfmrvmel`. A separação de um ambiente Supabase de produção será definida quando ele existir.

O projeto EAS está vinculado ao projeto Expo e usa os ambientes `development`, `preview` e `production`.

## Configuração de cliente e builds

- O Expo local lê `.env`, que é ignorado pelo Git. Preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` com a URL e a chave publishable do projeto atual. `.env.example` mostra apenas os nomes, sem valores. O app também aceita `EXPO_PUBLIC_SUPABASE_ANON_KEY` como fallback legado; use a publishable quando disponível.
- As chaves publishable e anon são embutidas no app e são públicas por definição. Nunca use `service_role`, token de acesso, senha do banco ou outra credencial privada em `EXPO_PUBLIC_*`.
- Builds EAS usam essas mesmas variáveis públicas do ambiente selecionado pelo perfil na configuração do projeto EAS vinculado. Os ambientes `development`, `preview` e `production` usam `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` apontando para o ref `bxamwkrtywoktfmrvmel`.
- `EXPO_TOKEN` é o secret do GitHub Environment `pilot` usado pelo workflow manual de build Android descrito abaixo. Ele já está configurado e nunca deve ir para o repositório, `.env`, logs ou chat. Nenhum outro workflow usa esse token.

## Migrations e deploy no GitHub

A pipeline fica em `.github/workflows/verify.yml` e roda em pull requests e em pushes no `main`. Em push no `main`, os jobs seguem esta ordem: `app` e `local-pilot-e2e` (testes, tipos, lint, export web e e2e com Supabase local) → `migrate-pilot` (dry-run e depois `db push`) → `deploy-vercel` (build estático e deploy de produção). Cada job depende do anterior com `needs`, então uma falha ou um cancelamento impede as etapas seguintes. Todos os jobs fazem checkout de `github.sha`, o commit verificado no mesmo run. Pull requests executam apenas `app` e `local-pilot-e2e`, sem environment, sem secrets e sem deploy.

O alvo das migrations é o projeto Supabase `bxamwkrtywoktfmrvmel`, registrado na variável `SUPABASE_PROJECT_REF` do GitHub Environment `pilot`. O environment já está configurado:

1. O deployment environment `pilot` existe e é restrito à branch `main`.
2. A variável `SUPABASE_PROJECT_REF` contém o ref `bxamwkrtywoktfmrvmel`.
3. Os secrets `SUPABASE_ACCESS_TOKEN` e `SUPABASE_DB_PASSWORD` estão presentes. Use um access token Supabase escopado ao projeto piloto e a senha do banco desse mesmo projeto. Nunca coloque esses valores no repositório, `.env`, logs ou chat.
4. O primeiro push no `main` já validou a ordem: o run `47566560576` executou `app` e `local-pilot-e2e`, depois o dry-run e a aplicação da migration, e por último o deploy de produção na Vercel.

O workflow manual `.github/workflows/migrate-pilot.yml` é somente dry-run, para inspeção. Ele não aplica migrations; a aplicação pertence à pipeline automática. O environment `pilot` injeta somente `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` e `SUPABASE_PROJECT_REF` nos passos da CLI. Cada comando aponta explicitamente ao ref com `--remote`; não depende de um arquivo de link local. A CLI Supabase 3.5.0 é fixada nos workflows. As migrations remotas já foram aplicadas no projeto piloto pelo run `47566560576`.

A única migration, `supabase/migrations/202612040001_pilot.sql`, é aditiva: cria extensão, tipos, tabelas, funções, triggers, policies e grants do zero, sem `DROP` nem alteração de dados existentes. Ela não é idempotente se executada duas vezes no mesmo banco, porque usa `create type` e `create table` sem `if not exists`; a segurança contra reaplicação vem do histórico de migrations da CLI (`supabase_migrations.schema_migrations`), que registra a versão e não repete uma migration já aplicada. Não há rollback automático; uma falha no meio de um `db push` deve ser investigada com o dry-run e o log antes de qualquer correção manual.

## Deploy web na Vercel pelo GitHub Actions

O job `deploy-vercel` em `.github/workflows/verify.yml` publica a exportação estática em produção somente depois que `migrate-pilot` conclui com sucesso para um push no `main`. Ele faz checkout do commit exato que foi verificado, roda `npm ci` e `npm run web:export`, monta a pasta `dist/` no formato Build Output da Vercel e executa `vercel deploy --prebuilt --prod`. Nada é publicado se a verificação ou a migration falhar, se o evento não for um push no `main` ou se o run for de pull request. O job não altera o projeto EAS nem configurações de Git da Vercel. Não existe workflow de deploy separado; este job é o único caminho de publicação.

O GitHub Environment `pilot`, que já é restrito ao `main`, tem os itens de deploy configurados, incluindo `VERCEL_TOKEN`:

| Nome | Tipo | Onde configurar | Uso | Status |
| --- | --- | --- | --- | --- |
| `VERCEL_TOKEN` | secret | environment `pilot` | autentica a Vercel CLI; nunca fica no repositório | configurado |
| `VERCEL_ORG_ID` | variable | environment `pilot` | identifica a equipe/projeto Vercel existente | configurado |
| `VERCEL_PROJECT_ID` | variable | environment `pilot` | identifica o projeto Vercel existente | configurado |
| `EXPO_PUBLIC_SUPABASE_URL` | variable | environment `pilot` | URL pública do Supabase embutida no build | configurado |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | variable | environment `pilot` | chave publishable pública embutida no build | configurado |

Nos itens da Vercel, apenas `VERCEL_TOKEN` é secret; ele está configurado no environment `pilot` e nunca fica no repositório. `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` são variáveis não secretas já definidas; os dois `EXPO_PUBLIC_*` são públicos por definição e ficam embutidos no bundle. O build acontece no runner e é enviado com `--prebuilt`, então o projeto Vercel não precisa de variáveis de ambiente próprias. Nunca coloque `service_role`, senha do banco ou token de acesso em `EXPO_PUBLIC_*`.

O environment `pilot` também guarda os itens das migrations: os secrets `SUPABASE_ACCESS_TOKEN` e `SUPABASE_DB_PASSWORD` e a variável `SUPABASE_PROJECT_REF`, que aponta para `bxamwkrtywoktfmrvmel`. Mantenha esses valores somente no environment. O run `47566560576` aplicou a migration pendente e publicou o site em produção.

O domínio do piloto na Vercel é público. A proteção SSO/deployment protection está desabilitada por decisão do proprietário, então o site publicado pode ser acessado sem login da equipe Vercel.

## Verificação automatizada

```sh
npm ci
npm test
npm run typecheck
npx expo lint
npm run web:export
npx playwright install chromium
npm run verify:local-e2e
```

`verify:local-e2e` inicializa um Supabase local com Docker, aplica migrations, roda pgTAP, cria um fixture local e inicia a aplicação web contra esse mesmo backend. O teste Playwright usa Auth anônimo e a UI real para associar um participante, solicitar escrita e enviar uma execução; interrompe a resposta depois que o RPC foi persistido, muda data/tipo/posição, reenvia e confere que o registro ficou no contexto original sem duplicação. Outro teste usa duas sessões de navegador para gravar no mesmo Culto em simultâneo e confere ordinais únicos. O papel de escrita é promovido diretamente no banco local apenas como fixture de Admin, porque o workflow automatizado não tem caixa de e-mail para confirmar uma conta Admin.

| Critério | Cobertura repetível | Limite atual |
| --- | --- | --- |
| RLS, isolamento entre Comuns Congregações e autorização por papel | pgTAP no PostgreSQL Supabase local; leitura cruzada e mutações não autorizadas são rejeitadas | Não substitui revisão das políticas no projeto hospedado |
| Retry idempotente mesmo se a resposta original se perde e a tela muda | App web real + Supabase local via Playwright; pgTAP também verifica que a mesma chave devolve a execução existente | A falha de resposta é simulada no browser depois do commit do servidor, não é uma rede móvel real |
| Duas gravações concorrentes e ordem sem colisão | Duas sessões web reais chamam o RPC em paralelo contra Supabase local | Realtime concorrente entre redes/dispositivos no projeto hospedado continua manual |
| Sessão anônima, adesão, pedido de escrita, histórico | Browser real e Supabase Auth local | E-mail confirmado, links de recuperação e primeiro Admin dependem do SMTP/Auth do ambiente dono |
| Android/PWA, instalação e atualização | Build/export Android e web locais; bundle web verificado | Instalação PWA, cache/atualização e perda de conexão em aparelho real ainda precisam de teste manual no domínio público |

Os jobs de verificação do workflow `.github/workflows/verify.yml` rodam testes de domínio, tipos, lint, export web e `verify:local-e2e` em CI efêmera. Eles não recebem secrets e usam apenas o Supabase local. Os jobs de migration e deploy vêm depois deles, só em push no `main`, e usam o environment `pilot`. O script local inicia e encerra seu próprio Supabase; exige Docker funcional e Chromium do Playwright. Não configure credenciais reais para essa suíte.

## Escopo implementado por issue

- **#2:** configuração Android/estática web, manifesto e cache seguro de atualização; migrations e pipeline local. O projeto remoto piloto usa o ref `bxamwkrtywoktfmrvmel`; o domínio Vercel do piloto é público, com SSO desabilitado.
- **#3:** sessão anônima, vínculo por e-mail, primeiro Admin confirmado, descoberta por nome/cidade, adesão de leitura e vínculo único protegido por chave primária/RLS.
- **#4:** pedidos de escrita, aprovação/recusa, Convites de uso único com papel e prazo de 48 horas, gestão de membros e proteção do último Admin confirmado.
- **#5:** tipos/data do Culto, validação de Hino/Corinho, execução ordenada por RPC serializado, idempotência e assinatura Realtime.
- **#6:** histórico por data/tipo, correção e remoção autorizadas. A remoção é definitiva desde a ADR 0005: a linha é apagada, sem colunas de remoção, restauração ou auditoria.
- **#7:** cobertura automatizada de domínio e banco; build Android e export PWA gerados. O APK piloto foi instalado e usado em um aparelho Android. Instalação e atualização da PWA em domínio HTTPS, fluxo de rede lenta, clientes concorrentes e publicação em loja ainda precisam do ambiente/dispositivo do proprietário.

## Android

Com `.env` apontando ao projeto Supabase piloto `bxamwkrtywoktfmrvmel` ou a uma instância local, execute `npx expo start`, pressione `a` com emulador Android disponível ou abra o QR em um aparelho com Expo Go. Para teste com dev client use `npx eas-cli@latest build --profile development --platform android`; para distribuir o APK piloto use `npx eas-cli@latest build --profile pilot --platform android` ou dispare o workflow manual **Build Android pilot** (abaixo). Os ambientes EAS `development`, `preview` e `production` já usam as variáveis públicas do projeto `bxamwkrtywoktfmrvmel`. O `app.json` do `main` já contém `owner` e `extra.eas.projectId` desde o commit `9704ee0`, então o workflow manual consegue validar o vínculo; qualquer commit sem essas chaves é recusado antes do build. O identificador Android configurado é `com.leonardolpds.controlehinosccb` e foi usado pelo APK piloto instalado. O fluxo de associação, pedido e gravação foi exercitado em emulador local e o APK piloto `ed654ac9-38dc-4a4d-ab10-f0e58fd81a36` foi instalado e usado no aparelho do proprietário. Ainda faltam autenticação confirmada, recuperação, concorrência entre dois dispositivos e envio repetido após timeout/falha de rede em Android físico.

### Build Android do piloto pelo GitHub Actions

O workflow manual `.github/workflows/build-android-pilot.yml`, chamado **Build Android pilot**, apenas inicia um build EAS na nuvem com o perfil `pilot` e encerra. Ele não espera o build remoto terminar, não publica em loja, não envia atualização EAS e não roda em push nem em pull request.

Pré-requisitos:

1. O environment `pilot` já existe e é restrito à branch `main`.
2. O secret `EXPO_TOKEN` está configurado nesse environment. Se ele for removido, gere um token de acesso pessoal do Expo e guarde apenas no environment, nunca no repositório, em `.env`, em logs ou no chat.
3. O commit selecionado para o run precisa conter o vínculo do projeto EAS em `app.json`: as chaves `owner` e `extra.eas.projectId`. O `app.json` do `main` já tem essas chaves desde o commit `9704ee0`; um commit sem elas falha na verificação antes do build. Isso é separado do `EXPO_TOKEN`: o secret autentica a conta Expo, e o vínculo identifica o projeto EAS.

O workflow faz uma verificação antes do build: resolve a configuração com `npx expo config --json` e falha com mensagem explícita se `owner` ou `extra.eas.projectId` estiverem ausentes. Essa checagem usa o mesmo resolvedor do EAS, então cobre `app.json` estático e `app.config.*` dinâmico, e não altera a configuração do app.

Para disparar, abra a aba **Actions** do repositório, selecione o workflow **Build Android pilot** e clique em **Run workflow** na branch `main`. O job tem a guarda `github.ref == 'refs/heads/main'`, então qualquer outra ref é recusada. Ele faz checkout do commit selecionado, configura Node 22 com cache npm, roda `npm ci` com o lockfile, executa a verificação do vínculo EAS e só então executa:

```sh
npx --yes eas-cli@28.1.1 build --platform android --profile pilot --non-interactive --no-wait
```

O `--no-wait` encerra o job depois de enfileirar o build; acompanhe o progresso no painel do projeto EAS. O run `47567318703` enfileirou o build `ed654ac9-38dc-4a4d-ab10-f0e58fd81a36`, que o proprietário instalou e usou em um aparelho Android. A versão da EAS CLI é fixada no próprio workflow (`eas-cli@28.1.1`) e satisfaz o mínimo `>= 16.0.1` de `eas.json`. O perfil `pilot` gera APK com distribuição interna, canal `pilot` e ambiente EAS `preview`. O workflow usa apenas permissão de leitura de conteúdo e não tem passo de `eas submit`, `eas update` nem deploy.

## PWA

`npm run web:export` gera o site estático em `dist/`, compatível com hospedagem estática HTTPS. Publique a pasta inteira preservando `/manifest.json`, `/sw.js`, os ícones e as rotas de fallback para `index.html`; sirva HTML, JavaScript e service worker com revalidação (sem cache imutável de HTML ou `sw.js`). O workflow `Verify pilot` publica essa pasta em produção depois da verificação e da migration no `main`; consulte a seção de deploy web acima. Abra em Chrome Android, escolha **Instalar app** e valide atualização após uma nova versão. O service worker não armazena HTML, chamadas Supabase, autenticação ou dados; ele só permite fallback da manifestação e favicon e assume a versão nova imediatamente. Instalação e atualização de PWA no domínio Vercel do piloto ainda não foram verificadas.

## Critérios ainda dependentes do proprietário

- O projeto Supabase alvo é `bxamwkrtywoktfmrvmel`. As variáveis `SUPABASE_PROJECT_REF`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e os secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` e `VERCEL_TOKEN` estão configurados no environment `pilot`. O run `47566560576` aplicou a primeira migration remota e publicou o site em produção na Vercel. O `app.json` do `main` já tem o vínculo `owner`/`extra.eas.projectId`, e o secret `EXPO_TOKEN` está configurado no environment `pilot`.
- O emulador Android local permitiu o smoke test, e o APK piloto foi instalado e usado no aparelho do proprietário; rede móvel/física com falha de conexão ainda não foi validada. Instalação e atualização da PWA no domínio Vercel público, eventos Realtime entre contas remotas e distribuição em loja precisam de validação manual do proprietário.
- A pipeline aplica migrations e publica o site automaticamente em pushes no `main`, mas não faz build assinado nem deploy EAS. O workflow manual **Build Android pilot** só enfileira o build EAS do perfil `pilot`; ele não publica em loja e não roda sozinho. As variáveis públicas dos ambientes EAS `development`, `preview` e `production` já apontam para `bxamwkrtywoktfmrvmel`; o build nativo do perfil `pilot` foi instalado, mas falta validar um build de produção/loja.

### Checklist de validação após setup do proprietário

- [x] Environment GitHub `pilot` restrito a `main`, com `SUPABASE_PROJECT_REF` igual a `bxamwkrtywoktfmrvmel` e os secrets `SUPABASE_ACCESS_TOKEN`/`SUPABASE_DB_PASSWORD` presentes.
- [x] Variáveis `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` definidas no mesmo environment e alinhadas ao ref `bxamwkrtywoktfmrvmel`.
- [x] Variáveis públicas dos ambientes EAS `development`, `preview` e `production` alinhadas ao mesmo projeto.
- [x] Domínio público do piloto na Vercel com SSO/deployment protection desabilitado.
- [x] Secret `VERCEL_TOKEN` configurado no environment `pilot`; o valor não foi lido.
- [x] Confirmar no primeiro push no `main` que a pipeline roda `app` e `local-pilot-e2e`, depois o dry-run e a aplicação da migration, e só então o deploy na Vercel. Confirmado no run `47566560576`.
- [ ] Confirmar que um pull request e um push com check falhando não recebem secrets nem publicam deploy.
- [ ] Confirmar SMTP/confirmação de e-mail e redirecionamentos permitidos na configuração Auth do projeto piloto.
- [ ] Após o primeiro deploy na Vercel, publicar a PWA em HTTPS; instalar em Chrome Android, atualizar a versão e repetir o fluxo com perda real de rede.
- [ ] Com duas contas/dispositivos, testar Realtime, gravações simultâneas, timeout após commit e retry com data/tipo/posição editados.
- [x] Confirmar propriedade do identificador Android e gerar/instalar o APK assinado do perfil piloto pelo projeto EAS vinculado. Build `ed654ac9-38dc-4a4d-ab10-f0e58fd81a36` instalado e usado no aparelho do proprietário.
- [x] Confirmar que o secret `EXPO_TOKEN` está presente no environment `pilot` e rodar uma vez o workflow **Build Android pilot** para confirmar que o build EAS é enfileirado. Confirmado no run `47567318703`.
- [ ] Quando produção for criada, decidir a separação por branch, criar o environment GitHub apropriado e mapear variáveis EAS e Supabase antes de habilitar deploys.
