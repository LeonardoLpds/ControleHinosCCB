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
supabase start -x studio,imgproxy
supabase db reset
supabase test db
```

O workflow `.github/workflows/verify.yml` executa lint, tipos, testes de domínio, export web e testes da migration em banco Supabase efêmero. A suíte pgTAP cobre primeiro Admin confirmado, adesão anônima de leitura, pedidos e aprovação, convite de uso único/papel atribuído, ordem e retry idempotente, isolamento de leitura e escrita, auditoria de remoção/restauração, remoção do último Admin confirmado e mutações entre Comuns Congregações. O cliente mantém o rascunho e reutiliza a chave idempotente se uma gravação falhar. Concorrência simultânea real, eventos Realtime entre clientes e testes de rede em aparelhos ainda exigem uma instância Supabase configurada.

## Escopo implementado por issue

- **#2:** configuração Android/estática web, manifesto e cache seguro de atualização; migrations e pipeline local. Ambiente remoto de desenvolvimento/piloto e domínio HTTPS ficam pendentes das credenciais do proprietário.
- **#3:** sessão anônima, vínculo por e-mail, primeiro Admin confirmado, descoberta por nome/cidade, adesão de leitura e vínculo único protegido por chave primária/RLS.
- **#4:** pedidos de escrita, aprovação/recusa, Convites de uso único com papel e prazo de 48 horas, gestão de membros e proteção do último Admin confirmado.
- **#5:** tipos/data do Culto, validação de Hino/Corinho, execução ordenada por RPC serializado, idempotência e assinatura Realtime.
- **#6:** histórico por data/tipo, correção, remoção lógica e restauração autorizadas; trigger grava eventos de auditoria com autor/horário.
- **#7:** cobertura automatizada de domínio e banco; build Android e export PWA gerados. Instalação real, atualização em domínio HTTPS, fluxo de rede lenta, clientes concorrentes e publicação assinada ainda precisam do ambiente/dispositivo do proprietário.

## Android

Com `.env` apontando ao projeto de desenvolvimento, execute `npx expo start`, pressione `a` com emulador Android disponível ou abra o QR em um aparelho com Expo Go. Para teste com dev client use `npx eas-cli@latest build --profile development --platform android`; para distribuir o APK piloto use `npx eas-cli@latest build --profile pilot --platform android`. Configure as variáveis públicas Supabase nos ambientes EAS `development` e `preview`. O projeto EAS, as credenciais gerenciadas e a conta de assinatura ainda precisam ser vinculados pelo proprietário. O identificador Android configurado é `com.leonardolpds.controlehinosccb`; confirme que ele está livre/pertence ao app antes de subir o primeiro build. Valide sessão anônima, confirmação de e-mail, associação, papéis, duas gravações concorrentes, repetição do mesmo envio após timeout e manutenção do rascunho quando a rede cai.

## PWA

`npm run web:export` gera o site estático em `dist/`, compatível com hospedagem estática HTTPS. Publique a pasta inteira preservando `/manifest.json`, `/sw.js`, os ícones e as rotas de fallback para `index.html`; sirva HTML, JavaScript e service worker com revalidação (sem cache imutável de HTML ou `sw.js`). Abra em Chrome Android, escolha **Instalar app** e valide atualização após uma nova versão. O service worker não armazena HTML, chamadas Supabase, autenticação ou dados; ele só permite fallback da manifestação e favicon e assume a versão nova imediatamente.

## Critérios ainda dependentes do proprietário

- Projetos Supabase de desenvolvimento e piloto, domínio HTTPS e chaves públicas não foram fornecidos. Até serem configurados, os fluxos backend e a sessão em Android/PWA mostram a tela de setup.
- Nenhum dispositivo/emulador Android ou domínio HTTPS de piloto foi disponibilizado nesta execução; instalação, falha de rede real, eventos Realtime entre contas e distribuição de build precisam de validação manual pelo proprietário.
- O workflow valida migrations e RLS localmente, mas não faz deploy remoto nem build assinado; refs, credenciais e assinatura EAS são decisões/configurações do proprietário.
