/**
 * Pure validation of the rehearsal reason, shared by every screen that marks
 * an execution (or a manual song) for rehearsal.
 *
 * The three original implementations only required a non-empty reason after
 * trimming. None imposed a maximum length and the database has no length
 * constraint, so this function does not invent one: "length" here means the
 * normalized reason must have at least one character.
 */

export const REHEARSAL_REASON_REQUIRED = 'Informe o motivo do ensaio.';

export type RehearsalReasonValidation =
  | { ok: true; reason: string }
  | { ok: false; error: string };

/** Trims the reason and rejects it when nothing is left. */
export function validateRehearsalReason(value: string): RehearsalReasonValidation {
  const reason = value.trim();
  if (!reason) return { ok: false, error: REHEARSAL_REASON_REQUIRED };
  return { ok: true, reason };
}
