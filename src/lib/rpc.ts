import { db } from '../data/client';

/** The session action runner: shows the success message and surfaces failures. */
export type RpcRunner = (action: () => PromiseLike<unknown>, success: string) => Promise<boolean>;

/** Runs a Supabase RPC through the session action runner. */
export function runRpc(
  run: RpcRunner,
  name: string,
  args: Record<string, unknown>,
  success: string,
): void {
  void run(() => db.rpc(name, args), success);
}
