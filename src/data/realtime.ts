import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import type { AffectedCollection } from './affected-collections';
import { affectedCollections } from './affected-collections';
import { db } from './client';

export type CongregationChangePayload = RealtimePostgresChangesPayload<Record<string, unknown>>;

type ChangeHandler = (payload: CongregationChangePayload) => void | Promise<unknown>;

export type CongregationChangeHandlers = Partial<Record<AffectedCollection, ChangeHandler>>;

type ChannelEntry = {
  channel: RealtimeChannel;
  subscribers: Set<CongregationChangeHandlers>;
};

/** One Realtime channel per congregation, shared by every screen that needs it. */
const channels = new Map<string, ChannelEntry>();

const tables = ['services', 'performances', 'memberships', 'write_requests', 'rehearsal_items'] as const;

const tablesWithCongregation = new Set<string>(['services', 'memberships', 'write_requests', 'rehearsal_items']);

/**
 * Subscribes to every change of one congregation on a single channel.
 *
 * Listeners are registered once per congregation and fanned out to all
 * subscribers, so mounting another screen never opens a second channel.
 * Handlers of one subscriber run in collection order (for example
 * `membership` before `members`); subscribers do not wait for each other.
 * Returns the cleanup that removes the subscriber, and the channel with the
 * last one.
 */
export function subscribeToCongregation(
  congregationId: string,
  handlers: CongregationChangeHandlers,
): () => void {
  let entry = channels.get(congregationId);
  if (!entry) {
    const subscribers = new Set<CongregationChangeHandlers>();
    const channel = db.channel(`congregation:${congregationId}`);
    for (const table of tables) {
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          ...(tablesWithCongregation.has(table) ? { filter: `congregation_id=eq.${congregationId}` } : {}),
        },
        (payload) => {
          const collections = affectedCollections(payload.table);
          if (collections.length === 0) return;
          for (const subscriber of subscribers) {
            void (async () => {
              for (const collection of collections) {
                await subscriber[collection]?.(payload);
              }
            })().catch(() => undefined);
          }
        },
      );
    }
    channel.subscribe();
    entry = { channel, subscribers };
    channels.set(congregationId, entry);
  }
  entry.subscribers.add(handlers);
  return () => {
    const current = channels.get(congregationId);
    if (!current) return;
    current.subscribers.delete(handlers);
    if (current.subscribers.size > 0) return;
    channels.delete(congregationId);
    void db.removeChannel(current.channel);
  };
}
