/**
 * Collections a Realtime table change can invalidate.
 *
 * `services` also affects `performances` because every performance belongs to
 * a service, and `memberships` also affects `members` because the member list
 * is built from memberships. A table that is not listed here invalidates
 * nothing.
 */
export type AffectedCollection =
  | 'services'
  | 'performances'
  | 'members'
  | 'requests'
  | 'membership'
  | 'rehearsal';

const affectedByTable: Record<string, readonly AffectedCollection[]> = {
  services: ['services', 'performances'],
  performances: ['performances'],
  memberships: ['membership', 'members'],
  write_requests: ['requests'],
  // The rehearsal screen shares the congregation channel instead of opening
  // a second one; its items are not part of the session collections.
  rehearsal_items: ['rehearsal'],
};

/** Collections a change on `table` can invalidate, in refresh order. */
export function affectedCollections(table: string): readonly AffectedCollection[] {
  return affectedByTable[table] ?? [];
}
