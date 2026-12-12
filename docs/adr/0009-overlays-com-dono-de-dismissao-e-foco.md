# Overlays com dono de dismissão e foco

**Status:** Aceita.

Sheets e menus usam uma pilha única, mantida em `overlay-stack.ts` e consumida por `useDismissable`. Abrir um overlay prende o foco dentro dele; fechar devolve o foco ao trigger. Escape e toque-fora têm uma regra só, aplicada ao topo da pilha. O chamador declara o conteúdo; não reimplementa foco, dismissão nem ordem.

- **Contexto**: cada chamador tratava Escape, toque-fora, trap e devolução de foco do seu jeito. Dois overlays abertos podiam fechar o de baixo, e o foco se perdia depois do fechamento.
- **Alternativas consideradas**: manter a lógica em cada chamador; adotar uma biblioteca de sheet como dona da regra. Descartamos a primeira pela duplicação e inconsistência; a segunda porque não cobre todos os casos (menu, popover) e aumenta a superfície sem consolidar a pilha do app.
- **Consequências**: uma regra de dismissão e foco, testada uma vez. Só o topo da pilha responde a Escape e toque-fora. O trigger recupera o foco. Overlay novo não precisa de novo código de acessibilidade.
