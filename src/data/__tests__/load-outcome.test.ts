import { describe, expect, it } from 'vitest';

import type { QueryOutcome } from '../load-outcome';
import { decideLoadOutcome } from '../load-outcome';

type Row = {
  name: string;
  results: [QueryOutcome<unknown>, QueryOutcome<unknown>];
  expectedData?: unknown[];
  expectedError?: { code: string; message: string };
};

const table: Row[] = [
  {
    name: 'todas as consultas ok',
    results: [{ data: ['culto'] }, { data: [{ id: 'm1' }] }],
    expectedData: [['culto'], [{ id: 'm1' }]],
  },
  {
    name: 'uma consulta falha',
    results: [
      { data: null },
      { data: null, error: { code: '500', message: 'falhou', details: '', hint: '' } },
    ],
    expectedError: { code: 'database', message: 'falhou' },
  },
  {
    name: 'falha com dados parciais não vira listas vazias',
    results: [
      { data: ['culto'] },
      { data: [], error: new Error('Failed to fetch') },
    ],
    expectedError: { code: 'network', message: 'Failed to fetch' },
  },
];

describe('decideLoadOutcome', () => {
  it.each(table)('$name', ({ results, expectedData, expectedError }) => {
    const outcome = decideLoadOutcome(results);

    if (expectedError) {
      expect(outcome).toMatchObject({ error: expectedError });
      expect(outcome).not.toHaveProperty('data');
      return;
    }
    expect(outcome).toEqual({ data: expectedData });
  });
});
