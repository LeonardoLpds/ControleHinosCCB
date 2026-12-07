# Remoções são definitivas

**Status:** Aceita. Substitui a [ADR 0003](./0003-remocoes-sao-recuperaveis.md).

Remover um **Culto** ou uma **Execução** apaga a linha. Não existe restauro, coluna de remoção nem trilha de auditoria de remoção: o **Usuário** pediu para apagar o registro e o app não guarda dados sem uso. As permissões continuam as mesmas: `escrita` e `admin` removem **Execução**; `admin` remove **Culto**; `leitura` não remove nada. A exclusão de um **Culto** apaga em cascata as **Execuções** dele, e uma **Pendência de ensaio** ligada a uma **Execução** mantém tipo e número, apenas perde o vínculo.

- **Considered Options**: A ADR 0003 mantinha remoções lógicas com autoria e restauro por admin. Descartamos essa opção porque o histórico de removidos não é usado pelo **Usuário** e o custo aparece em schema, RPCs, RLS, testes e telas.
