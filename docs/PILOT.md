# Piloto: setup e verificação

O cliente usa apenas a URL e a chave `anon`/publishable do Supabase, protegidas por RLS. Nunca configure `service_role` ou senha do banco em `EXPO_PUBLIC_*`, no bundle do app ou no repositório.

## Ambiente atual

O piloto usa um projeto Supabase hospedado e um projeto Expo/EAS. O proprietário já configurou Supabase Auth, vinculou o projeto e aplicou as migrations atuais. Desenvolvimento local usa Supabase Local para testes; por enquanto, não há um segundo projeto hospedado. A separação de branches e ambientes será definida quando houver um ambiente de produção.

O proprietário também vinculou o projeto EAS neste checkout. Esta execução não leu `.env`, não inspecionou credenciais, não acessou o projeto hospedado e não iniciou nenhum build ou deploy remoto.

## Configuração de cliente e builds

- O Expo local lê `.env`, que é ignorado pelo Git. Preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` com a URL e chave pública anon/publishable do projeto atual. `.env.example` mostra apenas os nomes, sem valores.
- Essas variáveis são embutidas no app e são públicas por definição. Nunca use `service_role`, token de acesso, senha do banco ou outra credencial privada em `EXPO_PUBLIC_*`.
- Builds EAS usam essas mesmas variáveis públicas do ambiente selecionado pelo perfil na configuração do projeto EAS vinculado. Enquanto houver apenas um ambiente Supabase hospedado, configure os ambientes EAS necessários para apontar para esse projeto.
- `EXPO_TOKEN` só é necessário como secret do GitHub se um workflow passar a invocar a EAS CLI. Os workflows atuais não fazem build nem deploy EAS; não crie esse secret para esta configuração.

## Preparar deploy manual de migrations no GitHub

O workflow `.github/workflows/migrate-pilot.yml` é exclusivamente manual. Para permitir que ele alcance o projeto piloto:

1. No repositório GitHub, crie o deployment environment `pilot` e restrinja deployments à branch `main`.
2. Nesse environment, crie a variável `SUPABASE_PROJECT_REF` com o ref do único projeto Supabase hospedado atual.
3. Crie os environment secrets `SUPABASE_ACCESS_TOKEN` e `SUPABASE_DB_PASSWORD`. Use um access token Supabase escopado ao projeto piloto e a senha do banco desse mesmo projeto. Nunca coloque esses valores no repositório, `.env`, logs ou chat.
4. Abra **Actions → Supabase pilot migrations → Run workflow**, selecione `main` e deixe `apply_migrations` desmarcado. Revise o alvo e a lista apresentada pelo dry-run; ele não aplica alterações.
5. Depois de revisar o dry-run, execute novamente no `main` e marque explicitamente `apply_migrations` para autorizar a aplicação. A execução faz outro dry-run e só então chama `db push --yes`. Não marque a opção para testar ou apenas inspecionar.

O workflow ainda confere `refs/heads/main`, usa o GitHub Environment `pilot` e injeta somente `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` e `SUPABASE_PROJECT_REF` nos passos da CLI. Ele direciona cada comando explicitamente ao ref com `--remote`; não depende de um arquivo de link local. A CLI Supabase 3.5.0 é fixada no workflow. Não execute `db push` neste ambiente de desenvolvimento para validar o workflow: os checks hospedados não foram realizados nesta tarefa.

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
| Android/PWA, instalação e atualização | Build/export Android e web locais; bundle web verificado | Instalação PWA, cache/atualização e perda de conexão em aparelho real precisam de domínio HTTPS e dispositivo do piloto |

O workflow `.github/workflows/verify.yml` roda testes de domínio, tipos, lint, export web e `verify:local-e2e` em CI efêmera. Continua sem segredos e usa apenas o Supabase local. O script local inicia e encerra seu próprio Supabase; exige Docker funcional e Chromium do Playwright. Não configure credenciais reais para essa suíte.

## Escopo implementado por issue

- **#2:** configuração Android/estática web, manifesto e cache seguro de atualização; migrations e pipeline local. O proprietário configurou o único projeto remoto piloto; domínio HTTPS da PWA ainda depende do setup de hospedagem.
- **#3:** sessão anônima, vínculo por e-mail, primeiro Admin confirmado, descoberta por nome/cidade, adesão de leitura e vínculo único protegido por chave primária/RLS.
- **#4:** pedidos de escrita, aprovação/recusa, Convites de uso único com papel e prazo de 48 horas, gestão de membros e proteção do último Admin confirmado.
- **#5:** tipos/data do Culto, validação de Hino/Corinho, execução ordenada por RPC serializado, idempotência e assinatura Realtime.
- **#6:** histórico por data/tipo, correção, remoção lógica e restauração autorizadas; trigger grava eventos de auditoria com autor/horário.
- **#7:** cobertura automatizada de domínio e banco; build Android e export PWA gerados. Instalação real, atualização em domínio HTTPS, fluxo de rede lenta, clientes concorrentes e publicação assinada ainda precisam do ambiente/dispositivo do proprietário.

## Android

Com `.env` apontando ao projeto Supabase hospedado atual ou a uma instância local, execute `npx expo start`, pressione `a` com emulador Android disponível ou abra o QR em um aparelho com Expo Go. Para teste com dev client use `npx eas-cli@latest build --profile development --platform android`; para distribuir o APK piloto use `npx eas-cli@latest build --profile pilot --platform android`. Configure as variáveis públicas Supabase nos ambientes EAS selecionados pelos perfis `development` e `preview`. O projeto EAS já está vinculado pelo proprietário; assinatura e publicação não foram executadas. O identificador Android configurado é `com.leonardolpds.controlehinosccb`; confirme que ele está livre/pertence ao app antes de subir o primeiro build. O fluxo de associação, pedido e gravação foi exercitado em emulador local nesta implementação; após configuração do projeto do dono, repita autenticação confirmada, recuperação, concorrência entre dois dispositivos e envio repetido após timeout/falha de rede em Android físico.

## PWA

`npm run web:export` gera o site estático em `dist/`, compatível com hospedagem estática HTTPS. Publique a pasta inteira preservando `/manifest.json`, `/sw.js`, os ícones e as rotas de fallback para `index.html`; sirva HTML, JavaScript e service worker com revalidação (sem cache imutável de HTML ou `sw.js`). Abra em Chrome Android, escolha **Instalar app** e valide atualização após uma nova versão. O service worker não armazena HTML, chamadas Supabase, autenticação ou dados; ele só permite fallback da manifestação e favicon e assume a versão nova imediatamente. Instalação e atualização de PWA hospedada ainda não foram verificadas, pois faltam domínio e hospedagem do piloto.

## Critérios ainda dependentes do proprietário

- O único projeto hospedado Supabase foi configurado pelo proprietário. Esta tarefa não verificou autenticação, migration history nem consultas no host; configure `.env` e os secrets/variable do environment `pilot` localmente no GitHub sem compartilhar valores no repositório ou chat.
- O emulador Android local permitiu o smoke test, mas rede móvel/física ainda não foi validada. Instalação e atualização da PWA hospedada, eventos Realtime entre contas remotas e distribuição assinada precisam de validação manual do proprietário.
- O workflow valida migrations e RLS localmente, mas não faz deploy remoto nem build assinado. A execução do workflow manual em dry-run e aplicação permanece pendente do setup do environment GitHub e de uma revisão explícita do proprietário.

### Checklist de validação após setup do proprietário

- [ ] Criar o environment GitHub `pilot` restrito a `main`; definir `SUPABASE_PROJECT_REF` como variável e `SUPABASE_ACCESS_TOKEN`/`SUPABASE_DB_PASSWORD` como secrets.
- [ ] Disparar manualmente o workflow no `main` em dry-run, revisar o alvo e só depois executar novamente com `apply_migrations` marcado.
- [ ] Confirmar SMTP/confirmação de e-mail e redirecionamentos permitidos na configuração Auth do projeto piloto.
- [ ] Publicar a PWA em HTTPS; instalar em Chrome Android, atualizar a versão e repetir o fluxo com perda real de rede.
- [ ] Com duas contas/dispositivos, testar Realtime, gravações simultâneas, timeout após commit e retry com data/tipo/posição editados.
- [ ] Confirmar propriedade do identificador Android e gerar/instalar o APK assinado do perfil piloto pelo projeto EAS vinculado.
- [ ] Quando produção for criada, decidir a separação por branch, criar o environment GitHub apropriado e mapear variáveis EAS e Supabase antes de habilitar deploys.
