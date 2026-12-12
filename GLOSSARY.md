# Controle de Hinos CCB

Vocabulário do produto usado para registrar e acompanhar a execução de hinos nas Comuns Congregações.

## Linguagem

**Comum Congregação**:
Unidade local que compartilha registros de cultos e hinos. Um **Usuário** pertence a uma Comum Congregação por vez.
_Avoid_: Comum, Congregação

**Usuário**:
Pessoa que acessa o sistema e participa de uma **Comum Congregação**. Pode deixar uma e associar-se a outra, perdendo o acesso à anterior.

**Culto**:
Reunião de uma **Comum Congregação** identificada por data e **Tipo de culto**.

**Tipo de culto**:
Classificação de um **Culto**: Oficial, Reunião de Jovens e Menores, ou Santa Ceia.

**Hino**:
Item musical do hinário oficial, numerado de 1 a 480.

**Coro**:
Hino curto composto por um único coro, numerado de 1 a 6 e exibido com prefixo `C` (`C2`) para distingui-lo dos demais **Hinos**.
_Avoid_: corinho, hino infantil

**Execução**:
Ocorrência de um **Hino** ou **Coro** tocado durante um **Culto**. Repetir o mesmo item gera outra execução.

**Posição litúrgica**:
Momento de uma **Execução** na ordem do culto: silêncio, hinos 1 a 6, encerramento ou extra.

**Papel de acesso**:
Nível de permissão de um **Usuário** em uma **Comum Congregação**: leitura, escrita ou admin.

**Convite**:
Código de uso único que dá entrada em uma **Comum Congregação** com um papel de acesso atribuído (`leitura`, `escrita` ou `admin`).

**Solicitação de acesso**:
Pedido de um **Usuário** para receber um papel de acesso superior (`escrita` ou `admin`), sujeito à aprovação de um admin.

**Pendência de ensaio**:
Registro de um **Hino** ou **Coro** marcado após a execução para ser trabalhado no ensaio mensal da orquestra, com motivo técnico e status (`pendente` ou `concluído`).
