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

**Corinho**:
Hino curto composto por um único coro, numerado de 1 a 6 e identificado como **Corinho** para distingui-lo dos demais **Hinos**.
_Avoid_: hino infantil

**Execução**:
Ocorrência de um **Hino** ou **Corinho** tocado durante um **Culto**. Repetir o mesmo item gera outra execução.

**Posição litúrgica**:
Momento de uma **Execução** na ordem do culto: silêncio, hinos 1 a 6, encerramento ou extra.

**Papel de acesso**:
Nível de permissão de um **Usuário** em uma **Comum Congregação**: leitura, escrita ou admin.

**Admin confirmado**:
**Usuário** com papel admin cuja identidade de acesso está vinculada a Google ou e-mail, permitindo recuperar a conta. Cada **Comum Congregação** mantém pelo menos um.

**Convite**:
Código de uso único que dá entrada em uma **Comum Congregação** com um papel de acesso atribuído.

**Solicitação de escrita**:
Pedido de um **Usuário** com acesso de leitura para receber o papel de escrita, sujeito à aprovação de um admin.
