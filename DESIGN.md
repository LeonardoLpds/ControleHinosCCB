---
name: Controle de Hinos CCB
description: Registro de hinos e coros dos cultos de uma Comum Congregação, na identidade monochrome "quadro de hinos".
colors:
  ink: "#121212"
  ink-muted: "#767676"
  ink-ghost: "#d6d6d6"
  paper: "#ffffff"
  paper-soft: "#f4f4f0"
  hairline: "#e4e4e4"
  ink-inverse: "#f2f2f0"
  paper-inverse: "#0b0b0b"
typography:
  display:
    fontFamily: "Space Grotesk, Inter, sans-serif"
    fontSize: "108px"
    fontWeight: 500
    lineHeight: 1.07
    letterSpacing: "-3px"
  label:
    fontFamily: "Archivo, Inter, sans-serif"
    fontSize: "9px"
    fontWeight: 500
    letterSpacing: "2px"
  value:
    fontFamily: "Space Grotesk, Inter, sans-serif"
    fontSize: "15px"
    fontWeight: 500
rounded:
  none: "0px"
spacing:
  gutter: "20px"
  section: "14px"
  key: "66px"
components:
  keypad-key:
    typography: "{typography.display}"
    height: "66px"
    rounded: "{rounded.none}"
  keypad-ok:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    height: "66px"
    rounded: "{rounded.none}"
  number-display:
    typography: "{typography.display}"
    height: "116px"
  select-value:
    typography: "{typography.value}"
  drop-item:
    height: "44px"
    rounded: "{rounded.none}"
  drop-item-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
---

# Design System: Controle de Hinos CCB

## Overview

**Creative North Star: "O quadro de hinos"**

O app é o quadro de hinos da frente da igreja virando instrumento: números grandes, linhas mínimas, nada de ornamento. A pessoa está num culto, de pé, com uma mão no celular e o hino na outra mão. A tela precisa ser lida de relance e nunca pedir o teclado do aparelho.

A identidade é monochrome e tipográfica. O preto sobre branco faz o trabalho; a hierarquia vem do tamanho do número contra o tamanho minúsculo das labels. Tudo é reto, plano e silencioso: sem cor, sem sombra, sem cartão dentro de cartão. O tom é adulto, solene e preciso, nunca divertido.

**Key Characteristics:**
- Monochrome: uma tinta, um papel. Nenhum acento colorido nesta superfície.
- Reto: raio zero em tudo.
- Número como protagonista: sempre 3 dígitos, sempre o maior elemento da tela.
- Labels em caixa alta minúscula com tracking largo.
- Plano: sem sombra; régua fina só onde a estrutura precisa.
- Teclado numérico embutido; o teclado do aparelho nunca abre.

## Colors

Paleta de duas cores com meios-tons de texto: preto tinta sobre papel branco.

### Primary
- **Tinta** (#121212): dígitos, texto principal, preenchimento do OK e do item ativo do dropdown.
- **Papel** (#FFFFFF): fundo da tela e dos painéis.

### Neutral
- **Tinta média** (#767676): labels terciários, valores secundários, itens inativos. Passa AA (4.5:1) sobre papel.
- **Tinta fantasma** (#D6D6D6): o 000 vazio do display e dias fora do mês.
- **Régua** (#E4E4E4): borda do dropdown e linhas de estrutura. Usar com parcimônia.
- **Papel suave** (#F4F4F0): hover e pressed de itens claros.
- **Inverso** (#0B0B0B fundo / #F2F2F0 tinta): tema escuro, implementado e alternável pelo menu.

Os tokens semânticos que implementam esta paleta vivem em `src/global.css`:
`text`, `textSecondary`, `textTertiary`, `textDisabled`, `bg`, `surface`,
`surfaceMuted`, `border`, `accent`, `onAccent`.

### Named Rules
**A Regra da Tinta Única.** Uma cor de tinta e uma de papel por superfície. Nenhum segundo matiz entra na tela de lançamento, nem em estado de erro: erro se resolve com peso e posição, não com vermelho novo.

## Typography

**Display Font:** Space Grotesk (fallback Inter)
**Label Font:** Archivo (fallback Inter)
**Numeric display:** Space Grotesk Medium, tabular

### Hierarchy
- **Número do hino** (Space Grotesk Medium, 108/116, tracking -3): o maior elemento, sempre.
- **Valor do select** (Space Grotesk Medium, 15): culto, posição.
- **Label de seção** (Archivo Medium, 9, caixa alta, tracking 2): CULTO, POSIÇÃO, NESTE CULTO.
- **Teclas** (Space Grotesk Regular, 27).
- **OK** (Archivo Medium, 13, tracking 3).
- **Links do rodapé** (Archivo Medium, 9, tracking 1.5).

### Named Rules
**A Regra do Número Rei.** Nenhum outro elemento da tela pode ter altura tipográfica maior que o número do hino. Nem o título do app.

## Layout

Uma coluna só, 20px de gutter, dentro de 360×800 de referência:
- Cabeçalho 44: menu (44×44) · HINOS CCB · data à direita.
- Selects 62: CULTO à esquerda, POSIÇÃO à direita (alinhada ao fim da coluna).
- Área do número: flexível, número centralizado verticalmente.
- Teclado: 3 colunas × 4 linhas, 66 por tecla.
- Rodapé 44: NESTE CULTO · último número › à esquerda; MARCAR PARA ENSAIAR › à direita.

No PWA/desktop mantém a coluna centrada com largura máxima de 520. O número sempre ocupa 3 dígitos (001, 020, 123).

## Elevation & Depth

Sem elevação. A tela é plana. Overlays (dropdown, sheets, drawer) não usam sombra; o dropdown usa borda de 1px. A profundidade é dada pela ordem de leitura, não por sombra.

## Shapes

Raio zero em tudo. Retângulos puros, bordas de 1px quando existem, nenhum círculo decorativo. O OK é o único bloco preenchido da tela.

## Components

### Buttons
- **Shape:** retangular, 0 de raio.
- **OK:** fundo tinta, texto papel, 66 de altura, ocupa uma célula do teclado.
- **Links (Neste culto, Marcar para ensaiar):** só texto, 9px, tracking 1.5, sem sublinhado; o chevron › indica ação.

### Chips (if used)
Não usados na tela principal. HINO/CORO é texto puro com barra, não chip.

### Cards / Containers
- **Corner Style:** 0.
- **Background:** papel.
- **Shadow Strategy:** nenhuma.
- **Border:** só no dropdown, 1px régua.
- **Internal Padding:** 14 nas linhas do dropdown.

### Inputs / Fields
- **Display do número:** 3 slots de 1ch, 116 de altura, overflow escondido; cada slot empurra o dígito novo para cima.
- **Focus:** o campo real continua focável para acessibilidade e teclado físico, mas o teclado do aparelho nunca abre (`showSoftInputOnFocus={false}`).
- **Error:** a mensagem de validação aparece abaixo, em texto tinta, 14, e o número sacode.

### Navigation
- **Header:** hamburguer abre o drawer; marca à esquerda, data à direita.
- **Selects:** abrem um dropdown ancorado abaixo do próprio select; item ativo invertido; fecha ao escolher, ao tocar fora ou com Esc.

### Teclado numérico (assinatura)
1–9, ⌫, 0, OK. Alvo mínimo 44×44 (66 de altura na referência). Sem bordas entre teclas. OK invertido. É o único jeito de digitar na tela: o teclado nativo fica desligado.

## Do's and Don'ts

### Do:
- **Do** mostrar sempre 3 dígitos: 001, 020, 123.
- **Do** manter no máximo uma régua por seção.
- **Do** usar labels minúsculas em caixa alta com tracking.
- **Do** preservar alvos de toque de 44px ou mais.
- **Do** animar o número no sentido para cima: o novo dígito entra por baixo e empurra o antigo.

### Don't:
- **Don't** usar botões redondos ou raio em nada.
- **Don't** colocar card dentro de card.
- **Don't** introduzir cor nesta superfície.
- **Don't** abrir o teclado do aparelho na tela de lançamento.
- **Don't** duplicar o número no rodapé: ele mostra só o último lançado; o sheet NESTE CULTO lista todas as Execuções do culto.
- **Don't** empilhar informação no topo: cabeçalho e dois selects, nada mais.
