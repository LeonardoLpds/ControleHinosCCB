import { supabase } from './supabase';

/** The session action runner: shows the success message and surfaces failures. */
export type RpcRunner = (action: () => PromiseLike<unknown>, success: string) => Promise<boolean>;

/**
 * Runs a Supabase RPC through the session action runner. Does nothing when
 * Supabase is not configured, matching the screens' offline behavior.
 */
export function runRpc(
  run: RpcRunner,
  name: string,
  args: Record<string, unknown>,
  success: string,
): void {
  const client = supabase;
  if (!client) return;
  void run(() => client.rpc(name, args), success);
}
