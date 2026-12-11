import { db, runQuery } from './client';
import type { Result } from './client';

/** Deletes one Culto; its Execuções are removed by the database cascade. */
export function removeService(id: string): Promise<Result<void>> {
  return runQuery<void>(() => db.from('services').delete().eq('id', id));
}

/** Deletes one Execução from the history. */
export function removePerformance(id: string): Promise<Result<void>> {
  return runQuery<void>(() => db.rpc('remove_performance', { target_id: id }));
}
