# Sessão em três interfaces

**Status:** Aceita.

A sessão é exposta em três interfaces por assunto, com um único dono do estado: identidade (`useIdentity()` com `status`, `user` e `congregationId`), dados da congregação (consultas e cache) e ações (comandos como resgate de convite e troca de congregação). O estado continua num provider só para não duplicar fonte; os consumidores importam apenas a interface de que precisam.

- **Contexto**: um contexto de sessão único misturava identidade, dados de membros e congregação, e comandos. Consumidor que só lia o papel re-renderizava quando qualquer parte mudava, e testar uma parte exigia montar o todo.
- **Alternativas consideradas**: manter o contexto monolítico; mover o estado para uma store externa. Descartamos a primeira pelo re-render e pela interface grande; a segunda porque adiciona dependência sem resolver o problema de contrato por assunto.
- **Consequências**: interface menor por assunto, menos re-render e teste isolado por interface. O dono único permanece, então não há estado duplicado entre provider e store. Troca de congregação é comando atômico; o último admin transfere a administração antes de sair.
