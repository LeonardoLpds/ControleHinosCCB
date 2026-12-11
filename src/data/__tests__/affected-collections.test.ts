import { describe, expect, it } from 'vitest';
import { affectedCollections } from '../affected-collections';

describe('affectedCollections', () => {
  it.each([
    ['services', ['services', 'performances']],
    ['performances', ['performances']],
    ['memberships', ['membership', 'members']],
    ['write_requests', ['requests']],
    ['rehearsal_items', ['rehearsal']],
  ])('maps %s to the collections it can change', (table, expected) => {
    expect(affectedCollections(table)).toEqual(expected);
  });

  it('returns nothing for an unknown table', () => {
    expect(affectedCollections('congregations')).toEqual([]);
    expect(affectedCollections('')).toEqual([]);
  });
});
