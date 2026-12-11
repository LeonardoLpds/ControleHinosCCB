import { beforeEach, describe, expect, it } from 'vitest';

import { extractInviteCode } from '../../lib/invites';
import {
  claimInvite,
  INVITE_REQUIRED_MESSAGE,
  initialInviteFlow,
  reduceInviteFlow,
  redeemInvite,
  resetInviteMemory,
} from '../invites';
import type { InviteFlow, InviteFlowEvent } from '../invites';

const flow = (status: InviteFlow['status'], code = ''): InviteFlow => ({ status, code });

describe('extractInviteCode (tabela)', () => {
  const cases: { name: string; input: string; expected: string }[] = [
    { name: 'URL completa', input: 'https://hinos.example/?invite=abc123', expected: 'abc123' },
    { name: 'fragmento', input: 'controlehinosccb://#invite=abc123', expected: 'abc123' },
    { name: 'query', input: '?invite=abc123', expected: 'abc123' },
    { name: 'código cru', input: '  abc123  ', expected: 'abc123' },
    { name: 'inválido (URL sem convite)', input: 'https://hinos.example/history', expected: '' },
  ];

  it.each(cases)('$name', ({ input, expected }) => {
    expect(extractInviteCode(input)).toBe(expected);
  });
});

describe('reduceInviteFlow (tabela)', () => {
  const cases: { name: string; from: InviteFlow; event: InviteFlowEvent; expected: InviteFlow }[] = [
    { name: 'início', from: initialInviteFlow, event: { type: 'start', code: 'abc123' }, expected: flow('redeeming', 'abc123') },
    { name: 'sucesso', from: flow('redeeming', 'abc123'), event: { type: 'success', code: 'abc123' }, expected: flow('done', 'abc123') },
    { name: 'erro', from: flow('redeeming', 'abc123'), event: { type: 'error', code: 'abc123' }, expected: flow('error', 'abc123') },
    { name: 'repetido em andamento', from: flow('redeeming', 'abc123'), event: { type: 'start', code: 'abc123' }, expected: flow('redeeming', 'abc123') },
    { name: 'repetido depois de resgatado', from: flow('done', 'abc123'), event: { type: 'start', code: 'abc123' }, expected: flow('done', 'abc123') },
  ];

  it.each(cases)('$name', ({ from, event, expected }) => {
    expect(reduceInviteFlow(from, event)).toEqual(expected);
  });
});

describe('claimInvite', () => {
  beforeEach(resetInviteMemory);

  it('claims each invite only once, whatever form it arrives in', () => {
    expect(claimInvite('?invite=abc123')).toBe(true);
    expect(claimInvite('abc123')).toBe(false);
    expect(claimInvite('https://hinos.example/?invite=def456')).toBe(true);
    expect(claimInvite('https://hinos.example/history')).toBe(false);
  });
});

describe('redeemInvite', () => {
  it('rejects an empty code with the current message without touching the RPC', async () => {
    await expect(redeemInvite('   ')).resolves.toMatchObject({
      ok: false,
      error: { message: INVITE_REQUIRED_MESSAGE },
    });
  });
});
