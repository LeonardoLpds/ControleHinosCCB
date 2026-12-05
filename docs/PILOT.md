# Piloto: setup e verificação

O cliente usa apenas a URL e a chave `anon`/publishable do Supabase, protegidas por RLS. Nunca configure `service_role` ou senha do banco em `EXPO_PUBLIC_*`, no bundle do app ou no repositório.

## Preparar ambiente

1. Crie dois projetos Supabase separados, um para desenvolvimento e outro para o piloto. Credenciais dos projetos não estão no repositório; o proprietário deve preencher `.env` local com a URL e a chave pública de cada ambiente.
2. Ative login por e-mail, confirmação de e-mail, sessões anônimas e manual identity linking. No painel Auth, inclua os domínios HTTPS publicados e `controlehinosccb://auth/callback` na lista de redirecionamentos. O `supabase/config.toml` habilita essas opções no ambiente local.
3. Instale a CLI Supabase e o Docker. Execute `supabase start`, `supabase db reset` e `supabase test db` para validar migrations e testes RLS locais.
4. Para aplicar ao projeto remoto depois da revisão do proprietário, use `supabase link --project-ref <ref>` e `supabase db push` após confirmar o projeto selecionado. Desenvolvimento e piloto precisam de refs e `.env` distintos.
5. Configure `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` localmente ou como variáveis públicas nos perfis de build. Não inclua service role em nenhum perfil de cliente.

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

O workflow `.github/workflows/verify.yml` roda testes de domínio, tipos, lint, export web e `verify:local-e2e` em CI efêmera. O script local inicia e encerra seu próprio Supabase; exige Docker funcional e Chromium do Playwright. Não configure credenciais reais para essa suíte.

## Escopo implementado por issue

- **#2:** configuração Android/estática web, manifesto e cache seguro de atualização; migrations e pipeline local. Ambiente remoto de desenvolvimento/piloto e domínio HTTPS ficam pendentes das credenciais do proprietário.
- **#3:** sessão anônima, vínculo por e-mail, primeiro Admin confirmado, descoberta por nome/cidade, adesão de leitura e vínculo único protegido por chave primária/RLS.
- **#4:** pedidos de escrita, aprovação/recusa, Convites de uso único com papel e prazo de 48 horas, gestão de membros e proteção do último Admin confirmado.
- **#5:** tipos/data do Culto, validação de Hino/Corinho, execução ordenada por RPC serializado, idempotência e assinatura Realtime.
- **#6:** histórico por data/tipo, correção, remoção lógica e restauração autorizadas; trigger grava eventos de auditoria com autor/horário.
- **#7:** cobertura automatizada de domínio e banco; build Android e export PWA gerados. Instalação real, atualização em domínio HTTPS, fluxo de rede lenta, clientes concorrentes e publicação assinada ainda precisam do ambiente/dispositivo do proprietário.

## Android

Com `.env` apontando ao projeto de desenvolvimento, execute `npx expo start`, pressione `a` com emulador Android disponível ou abra o QR em um aparelho com Expo Go. Para teste com dev client use `npx eas-cli@latest build --profile development --platform android`; para distribuir o APK piloto use `npx eas-cli@latest build --profile pilot --platform android`. Configure as variáveis públicas Supabase nos ambientes EAS `development` e `preview`. O projeto EAS, as credenciais gerenciadas e a conta de assinatura ainda precisam ser vinculados pelo proprietário. O identificador Android configurado é `com.leonardolpds.controlehinosccb`; confirme que ele está livre/pertence ao app antes de subir o primeiro build. O fluxo de associação, pedido e gravação foi exercitado em emulador local nesta implementação; após configuração do projeto do dono, repita autenticação confirmada, recuperação, concorrência entre dois dispositivos e envio repetido após timeout/falha de rede em Android físico.

## PWA

`npm run web:export` gera o site estático em `dist/`, compatível com hospedagem estática HTTPS. Publique a pasta inteira preservando `/manifest.json`, `/sw.js`, os ícones e as rotas de fallback para `index.html`; sirva HTML, JavaScript e service worker com revalidação (sem cache imutável de HTML ou `sw.js`). Abra em Chrome Android, escolha **Instalar app** e valide atualização após uma nova versão. O service worker não armazena HTML, chamadas Supabase, autenticação ou dados; ele só permite fallback da manifestação e favicon e assume a versão nova imediatamente. Instalação e atualização de PWA hospedada ainda não foram verificadas, pois faltam domínio e hospedagem do piloto.

## Critérios ainda dependentes do proprietário

- Projetos Supabase de desenvolvimento e piloto, domínio HTTPS e chaves públicas não foram fornecidos. Até serem configurados, os fluxos backend e a sessão em Android/PWA mostram a tela de setup.
- O emulador Android local permitiu o smoke test, mas rede móvel/física ainda não foi validada. Instalação e atualização da PWA hospedada, eventos Realtime entre contas remotas e distribuição assinada precisam de validação manual do proprietário.
- O workflow valida migrations e RLS localmente, mas não faz deploy remoto nem build assinado; refs, credenciais e assinatura EAS são decisões/configurações do proprietário.

### Checklist de validação após setup do proprietário

- [ ] Configurar projetos Supabase separados para desenvolvimento e piloto, SMTP/confirmação de e-mail e redirecionamentos permitidos.
- [ ] Aplicar migrations no projeto de desenvolvimento e repetir a matriz de isolamento com usuários em duas Comuns Congregações.
- [ ] Publicar a PWA em HTTPS; instalar em Chrome Android, atualizar a versão e repetir o fluxo com perda real de rede.
- [ ] Com duas contas/dispositivos, testar Realtime, gravações simultâneas, timeout após commit e retry com data/tipo/posição editados.
- [ ] Vincular o projeto EAS, confirmar propriedade do identificador Android e gerar/instalar o APK assinado do perfil piloto.
