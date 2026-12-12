# Especificação de Produto, Fluxos e Wireframes — Controle de Hinos CCB

**Documento:** Product & UX Design Specification  
**Objetivo:** Servir como referência de fluxo e histórico de decisão para a interface do aplicativo (Web PWA e Mobile Expo), garantindo uma interface minimalista, sem atrito e orientada ao uso real durante os cultos.

> **Estado:** referência de fluxo, não descrição do app atual. O comportamento vigente está em [`PRODUCT.md`](../PRODUCT.md), [`DESIGN.md`](../DESIGN.md) e no código; quando este documento divergir, vale o código.

> **Referência visual vs. referência de fluxo:** o [`wireframe.png`](./wireframe.png) é a referência visual (layout, rótulos e hierarquia). Este documento é a referência de fluxo (navegação, regras e estados). Se um wireframe em texto abaixo divergir do PNG, siga o PNG para a aparência e mantenha as regras de fluxo descritas aqui.

---

## 1. Diretrizes Gerais de Design e Navegação

1. **Minimalismo Radical durante o Culto:** A tela de lançamento exibe exclusivamente o estritamente necessário para registrar um hino em segundos. Nenhuma lista extensa, formulário complexo ou banner publicitário deve competir pela atenção do operador na tela principal.
2. **Roteamento Baseado em Papel (RBAC na Navegação):**
   * Usuários com papel **`escrita`** ou **`admin`** iniciam diretamente na **Tela Principal (Lançamento Rápido)**.
   * Usuários com papel **`leitura`** iniciam diretamente na **Tela de Histórico** e **não possuem acesso** à Tela Principal de lançamento.
3. **Autenticação Anônima em Duas Camadas (Zero Atrito):**
   * **Anônimo sem E-mail:** Utilizado quando o usuário entra em uma comum já existente. Executa `signInAnonymously()` silenciosamente e salva apenas o `display_name` e a `congregation_id`.
   * **Anônimo com E-mail:** Utilizado quando o usuário cria uma nova comum (assumindo papel `admin`). Executa `signInAnonymously()` silenciosamente e persiste o `email` informado diretamente na tabela `memberships` (sem exigir senha, link mágico ou e-mail de confirmação).
   * **Upgrade de Conta (Opcional):** A qualquer momento, pelo menu lateral, ambos os perfis podem acessar o fluxo de conta para atrelar Google ou definir e-mail/senha oficiais no Auth, preservando o `user_id` e todo o histórico.
4. **Menu Hambúrguer Centralizado:** Todas as telas secundárias (Histórico, Ensaio Mensal, Analítica, Convites/Solicitações, Vincular Conta e Sair da Comum) ficam organizadas atrás de um menu lateral (`Drawer`), mantendo o cabeçalho das telas limpo.

---

## 2. Diagrama Geral de Fluxo e Arquitetura de Navegação

```mermaid
flowchart TD
    Start([Abrir App]) --> CheckSession{Sessão Ativa com Comum?}
    
    %% Fluxo Autenticado
    CheckSession -- Sim --> CheckRole{Qual o Papel?}
    CheckRole -- escrita / admin --> MainScreen[Tela Principal: Lançamento Rápido]
    CheckRole -- leitura --> HistoryScreen[Tela de Histórico]

    %% Fluxo Novo Usuário
    CheckSession -- Não --> Onboarding[Tela Inicial: Nome + Busca Comum]
    Onboarding --> LinkHaveAccount[Link: Já tenho conta]
    Onboarding --> LinkInvite[Link: Entrar com convite]
    
    LinkHaveAccount --> LoginScreen[Tela de Login / Recuperação]
    LinkInvite --> InviteModal[Input Código de Convite]
    InviteModal --> CheckRole

    Onboarding -- Clicar em Entrar --> CheckComum{Comum Já Existe?}
    
    %% Comum Existente
    CheckComum -- Sim --> AnonNoEmail[Sign-In Anônimo sem E-mail\nPapel: leitura]
    AnonNoEmail --> HistoryScreen

    %% Nova Comum
    CheckComum -- Não --> NewComumScreen[Tela Nova Congregação\nApenas campo E-mail]
    NewComumScreen -- Clicar em Entrar --> AnonWithEmail[Sign-In Anônimo com E-mail\nCria Comum + Papel: admin]
    AnonWithEmail --> MainScreen

    %% Navegação via Menu Hambúrguer
    MainScreen <--> Drawer((Menu Hambúrguer))
    HistoryScreen <--> Drawer
    Drawer --> HistoryScreen
    Drawer --> RehearsalScreen[Tela de Ensaio Mensal]
    Drawer --> AnalyticsScreen[Tela de Analítica]
    Drawer --> AccountScreen[Finalizar / Vincular Conta]
    Drawer --> RoleAction{Papel no Menu}
    RoleAction -- admin --> SheetInvite[Bottom-Sheet: Gerar Convite]
    RoleAction -- leitura / escrita --> SheetRequest[Bottom-Sheet: Solicitar Acesso]
```

---

## 3. Wireframes de Baixa Fidelidade e Especificação de Telas

### 3.1. Tela 1 — Inicial (Onboarding Sem Atrito)

Exibida quando não há sessão vinculada a uma comum no dispositivo.

```text
+---------------------------------------+
|  10:31                        📶 🔋  |
|                                       |
|                                       |
|                                       |
|                                       |
|   +-------------------------------+   |
|   | Nome                          |   |
|   +-------------------------------+   |
|                                       |
|   +-------------------------------+   |
|   | Comum Congregação          🔍 |   |
|   +-------------------------------+   |
|   | ▸ Cohab Raposo Tavares        |   | <- Autocomplete (pg_trgm)
|   | ▸ Jd. Boa Vista               |   |
|   +-------------------------------+   |
|                                       |
|   +-------------------------------+   |
|   |            Entrar             |   |
|   +-------------------------------+   |
|   Já tenho conta   Entrar com convite |
|                                       |
|                                       |
+---------------------------------------+
```

* **Componentes e Regras:**
  * **Campo `Nome` (Obrigatório):** Nome do irmão que está acessando.
  * **Campo `Comum Congregação` (Obrigatório com Autocomplete):** Ao digitar 2+ caracteres, consulta congregações similares (`pg_trgm`) e exibe sugestões abaixo do campo.
  * **Ação `Entrar`:**
    * Se o usuário selecionou (ou digitou exatamente) uma comum existente → cria sessão anônima sem e-mail com papel `leitura` e redireciona imediatamente para a **Tela de Histórico**.
    * Se o nome digitado não corresponde a nenhuma comum → navega para a **Tela 2 (Nova Congregação)** mantendo o `Nome` e o nome da `Comum` em memória.
  * **Links inferiores discretos:**
    * `Já tenho conta`: Abre fluxo de login (Google / E-mail com senha / Magic Link) para quem trocou de aparelho.
    * `Entrar com convite`: Abre modal/bottom-sheet para colar o código de convite de uso único.

---

### 3.2. Tela 2 — Nova Congregação (Auto-Admin sem Confirmação)

Exibida exclusivamente quando a comum informada na tela anterior ainda não existe na base.

```text
+---------------------------------------+
|  10:31                        📶 🔋  |
|  ←                                    |
|                                       |
|                                       |
|  Nova Congregação                     |
|  A paz de Deus, você é o primeiro a   |
|  entrar nessa congregação             |
|                                       |
|  Como primeiro usuário você terá      |
|  acesso total                         |
|   +-------------------------------+   |
|   | E-mail                        |   |
|   +-------------------------------+   |
|                                       |
|   +-------------------------------+   |
|   |            Entrar             |   |
|   +-------------------------------+   |
|                                       |
|                                       |
+---------------------------------------+
```

* **Componentes e Regras:**
  * **Campo `E-mail` (Obrigatório):** Valida apenas formato sintático (`usuario@dominio.com`).
  * **Zero Burocracia:** Não exige senha, não envia e-mail de confirmação e não bloqueia o acesso.
  * **Ação `Entrar`:**
    1. Executa `supabase.auth.signInAnonymously()` (caso ainda não haja UID anônimo).
    2. Chama RPC atômica no banco que cria a congregação, cria o registro em `memberships` com `papel = 'admin'`, `display_name` e salva o `email` informado.
    3. Redireciona direto para a **Tela 3 (Principal - Logado)**.

---

### 3.3. Tela 3 — Principal / Lançamento Rápido (Apenas `escrita` e `admin`)

Tela limpa de foco único para registro durante o culto. **Usuários `leitura` não têm acesso a esta tela.**

```text
+---------------------------------------+
|  10:31                        📶 🔋  |
|  ☰                                    |
|                                       |
|                                       |
|                                       |
|   Culto Oficial ⌄   06/12/2026 📅     |
|   Posição S ⌄                         |
|                                       |
|            HINO / CORO                |
|                000                    |
|                                       |
|   [1] [2] [3]                         |
|   [4] [5] [6]                         |
|   [7] [8] [9]                         |
|   [⌫] [0] [OK]                        |
|                  MARCAR PARA ENSAIAR › | <- oculto se não houver hino no dia
+---------------------------------------+
```

* **Componentes e Comportamento:**
  1. **Cabeçalho:** Apenas o ícone de **Menu Hambúrguer (`☰`)** no canto superior esquerdo.
  2. **Linha de Contexto do Culto (rótulos clicáveis, sem aparência de campo de formulário):**
     * `Culto Oficial ⌄`: Ao tocar, abre um *Bottom-Sheet* com as opções: `Culto Oficial`, `Reunião de Jovens e Menores` e `Santa Ceia`.
     * `06/12/2026 📅`: Padrão é a data atual. Ao tocar, abre o *Date Picker* nativo para lançamentos retroativos.
  3. **Etiqueta de Posição (`Posição S ⌄`):**
     * Exibe o próximo slot automático da sequência (`S` → `1` → `2` → `3` → `4` → `5` → `6` → `E` → `Extra`).
     * Ao tocar na etiqueta, abre um seletor rápido para pular uma posição (ex: hino suprimido) ou corrigir um slot específico. Os próximos lançamentos seguem a partir da posição escolhida.
  4. **Bloco de Entrada (`[Abas HINO/CORO] + [Display] + [Teclado embutido]`):**
     * **Abas de Prefixo:** Alternam entre `HINO` (valida números de `1` a `480`) e `CORO` (valida números de `1` a `6`).
     * **Display numérico:** mostrador de 3 dígitos. O campo real é acessível, mas o teclado do aparelho nunca abre (`inputMode="none"`, `showSoftInputOnFocus={false}`); a digitação usa o teclado numérico da tela.
     * **Botão `OK`:** Valida o intervalo (`1-480` ou `1-6`), salva o hino no culto da data/tipo selecionados após a confirmação do servidor, limpa o campo e avança a posição para o próximo slot. Falha de rede mantém o rascunho e permite tentar de novo.
  5. **Atalho de Ensaio (`MARCAR PARA ENSAIAR ›`):**
     * **Regra de Exibição:** Fica oculto se ainda não houver nenhum hino lançado no culto do dia. Assim que o primeiro hino é confirmado, aparece no rodapé; o *Bottom-Sheet* abre com o título `Ensaio · N` do **último hino registrado**.
     * **Interação:** Como o encarregado só percebe falhas técnicas *depois* que a orquestra toca o hino, basta tocar nesse atalho antes de digitar o próximo. Abre-se um *Bottom-Sheet* com campo de motivo (ex: *"Andamento lento na 2ª estrofe"*) e botão `Salvar`.

---

### 3.4. Menu Hambúrguer (`Drawer`) e Bottom-Sheets de Governança

Ao tocar no ícone `☰` (disponível tanto na Tela Principal para `escrita`/`admin` quanto na Tela de Histórico para `leitura`), abre-se o menu lateral:

```text
+-------------------------------+
|  Cohab Raposo Tavares         |
|  Leonardo • Admin             |
+-------------------------------+
|  🎹  Lançar Hinos (Culto)     | <- Oculto para papel 'leitura'
|  📜  Histórico de Cultos      | <- Tela inicial para papel 'leitura'
|  🎼  Ensaio Mensal            |
|  📊  Analítica (Em breve)     |
+-------------------------------+
|  🎟️  Gerar Convite            | <- Exibido apenas se papel == 'admin'
|  👥  Gerenciar Membros        | <- Exibido apenas se papel == 'admin'
|  🙋  Solicitar Acesso         | <- Exibido apenas se papel != 'admin'
+-------------------------------+
|  🔗  Vincular Conta           | <- "Criar Conta" (se sem e-mail) ou "Vincular Conta"
|  🚪  Sair da Comum            |
+-------------------------------+
|                               |
|  ☕ Apoiar projeto no Ko-fi   | <- Rodapé fixo do menu
+-------------------------------+
```

* **Bottom-Sheet: Gerar Convite (Apenas `admin`):**
  * Abre com botões de escolha de perfil para o convidado: **`Leitura`**, **`Escrita`** ou **`Admin`**.
  * Ao tocar em uma das opções, gera o token de uso único no banco, copia o link/código automaticamente para a área de transferência (`Clipboard`) e aciona a folha nativa de compartilhamento (`Share API`) do celular (WhatsApp, etc.).
* **Bottom-Sheet: Solicitar Acesso (`leitura` ou `escrita`):**
  * Abre perguntando qual nível o irmão deseja solicitar: **`Escrita`** (se for leitura) ou **`Admin`**.
  * Ao confirmar, registra a solicitação no banco; administradores aprovam ou recusam em **Gerenciar Membros e Solicitações**.
* **Item `Criar Conta` / `Vincular Conta`:**
  * Se o usuário for anônimo sem e-mail, o texto exibe `Criar Conta`; se já tiver e-mail, exibe `Vincular Conta`. Ambos levam ao mesmo fluxo de conta (informar/alterar e-mail, vincular conta Google ou definir uma senha).

---

### 3.5. Tela 4 — Histórico de Cultos (Tela Inicial do Modo `leitura`)

```text
+---------------------------------------+
|  10:31                        📶 🔋  |
|  ☰   Histórico                        |
|                                       |
|  Data 📅      (Oficial) (Jovens) (Ceia)|
|                                       |
|  +---------------------------------+  |
|  | 06/12/2026 • Culto Oficial      |  |
|  | S: 157  | 1: 434  | 2: C2  ...  |  |
|  | [Ver detalhes / Marcar ensaio]  |  |
|  +---------------------------------+  |
|                                       |
|  +---------------------------------+  |
|  | 03/12/2026 • Culto Oficial      |  |
|  | S: 012  | 1: 108  | 2: 245 ...  |  |
|  +---------------------------------+  |
|                                       |
|  +---------------------------------+  |
+---------------------------------------+
```

* **Filtros:**
  * **Data:** é um *datepicker* (`DateField`), não um campo de texto livre. Permite filtrar um dia exato e limpar o filtro para voltar à lista completa.
  * **Tipo de culto:** filtros de texto para `Culto Oficial`, `Reunião de Jovens e Menores` e `Santa Ceia` (sem anúncios no piloto).
* **Funcionalidades:**
  * Para perfil **`leitura`**: Visualização em tempo real dos hinos lançados no culto atual e nos cultos anteriores.
  * Para perfis **`escrita` / `admin`**: Além de visualizar, ao abrir um culto passado ou do dia, pode editar posições, excluir hinos e **marcar qualquer hino histórico para ensaio**.

---

## 4. Fluxograma de Interação na Tela Principal e Ensaio

```mermaid
sequenceDiagram
    actor M as Músico / Encarregado
    participant UI as Tela Principal
    participant DB as Supabase (PostgreSQL)

    Note over UI: Culto Oficial · 06/12/2026<br/>Posição S (Silêncio)
    M->>UI: Seleciona [Hino], digita "157" e toca em [OK]
    UI->>DB: append_performance (hino: 157, pos: S)
    DB-->>UI: Sucesso
    UI->>UI: Limpa campo, avança para "Posição 1"<br/>Habilita "MARCAR PARA ENSAIAR"

    Note over M: Orquestra toca o Hino 157.<br/>Encarregado nota andamento lento.

    M->>UI: Toca em "MARCAR PARA ENSAIAR"
    UI-->>M: Abre Bottom-Sheet (Motivo)
    M->>UI: Digita "Andamento muito lento" e salva
    UI->>DB: mark_for_rehearsal (hino: 157, motivo)
    DB-->>UI: Salvo na lista de Ensaio Mensal

    M->>UI: Digita próximo hino "434" e toca em [OK]
    UI->>DB: append_performance (hino: 434, pos: 1)
    UI->>UI: Avança para "Posição 2"<br/>Atalho de ensaio aponta para 434
```

---

## 5. Casos de Uso Principais (Use Cases)

| ID | Caso de Uso | Ator | Fluxo Principal e Critério de Aceite |
| :--- | :--- | :--- | :--- |
| **UC-01** | **Entrada Rápida em Comum Existente** | Irmão (Novo no App) | 1. Informa Nome e digita "Cohab".<br>2. Seleciona "Cohab Raposo Tavares" no autocomplete.<br>3. Toca em `Entrar`.<br>4. Sistema autentica anonimamente sem e-mail como `leitura` e abre direto na **Tela de Histórico**. |
| **UC-02** | **Fundação de Nova Comum (Auto-Admin)** | Encarregado / Músico | 1. Informa Nome e digita nome de comum inexistente.<br>2. Toca em `Entrar` e cai na tela *Nova Congregação*.<br>3. Digita apenas o e-mail e toca em `Entrar`.<br>4. Sistema cria comum, atribui `admin` ao usuário sem confirmação de e-mail e abre a **Tela Principal**. |
| **UC-03** | **Lançamento Sequencial com Abas** | `escrita` / `admin` | 1. Na Tela Principal, escolhe `CORO` nas abas.<br>2. Tenta digitar `8` → sistema bloqueia pois `Coro` aceita apenas `1` a `6`.<br>3. Digita `2` e toca em `OK`.<br>4. Salva `C2` na posição atual, limpa o input e avança posição. |
| **UC-04** | **Alteração de Tipo de Culto e Data** | `escrita` / `admin` | 1. Toca em `Culto Oficial ⌄` → escolhe `Santa Ceia`.<br>2. Toca na data → escolhe domingo passado.<br>3. Lançamentos seguintes passam a gravar no culto retroativo de Santa Ceia. |
| **UC-05** | **Marcar Hino Anterior para Ensaio** | `escrita` / `admin` | 1. Após lançar o hino `157`, toca em `MARCAR PARA ENSAIAR`.<br>2. Informa o motivo no bottom-sheet e salva.<br>3. O hino aparece pendente na tela **Ensaio Mensal** acessível via menu hambúrguer. |
| **UC-06** | **Compartilhar Convite de Uso Único** | `admin` | 1. Abre menu hambúrguer → toca em `Gerar Convite`.<br>2. Escolhe `Escrita` no bottom-sheet.<br>3. Código único é gerado, copiado para área de transferência e abre o menu de compartilhamento nativo. |
| **UC-07** | **Solicitar Permissão de Acesso** | `leitura` / `escrita` | 1. Abre menu hambúrguer → toca em `Solicitar Acesso`.<br>2. Escolhe `Escrita` ou `Admin`.<br>3. Sistema registra o pedido; administradores aprovam ou recusam em **Gerenciar Membros e Solicitações**. |
| **UC-08** | **Finalizar / Vincular Conta** | Qualquer Usuário | 1. Abre menu hambúrguer → toca em `Criar Conta` (ou `Vincular Conta`).<br>2. Vincula conta Google ou define senha para o e-mail.<br>3. Mantém o mesmo `user_id`, comum e permissões sem perda de dados. |