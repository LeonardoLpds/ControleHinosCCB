import type { Position, ServiceType } from './song';
import type { PerformanceSummary, ServiceSummary } from './service';

/** Service fields the planner reads to locate the target service. */
export type PlannedService = Pick<ServiceSummary, 'id' | 'service_date' | 'service_type'>;

/** Execution fields the planner reads to find duplicates at a position. */
export type PlannedExecution = Pick<PerformanceSummary, 'id' | 'service_id' | 'position' | 'ordinal'>;

/** Service and position a submission targets. */
export type SubmissionTarget = Readonly<{
  serviceDate: string;
  serviceType: ServiceType;
  position: Position;
}>;

/**
 * Action the session must execute for one submission.
 *
 * Invariant: after the plan runs, the target position has at most one
 * execution. `replace` keeps `targetId` (the most recent execution) and
 * removes every other duplicate listed in `removeIds`; `append` runs only
 * when the position is empty.
 */
export type SubmissionPlan =
  | Readonly<{ kind: 'append' }>
  | Readonly<{ kind: 'replace'; targetId: string; removeIds: string[] }>;

/**
 * Decides between appending a new execution and correcting the one already
 * recorded at the target position. The submitted hymn/chorus does not change
 * the decision: any valid song replaces the position, and the executor writes
 * the submitted value. Pure: no Supabase, clock or global state.
 */
export function planSubmission(
  services: readonly PlannedService[],
  executions: readonly PlannedExecution[],
  target: SubmissionTarget,
): SubmissionPlan {
  const serviceIds = new Set(
    services
      .filter((service) => service.service_date === target.serviceDate
        && service.service_type === target.serviceType)
      .map((service) => service.id),
  );
  const matching = executions.filter((execution) => serviceIds.has(execution.service_id)
    && execution.position === target.position);
  if (matching.length === 0) return { kind: 'append' };

  // The most recent execution is the one the replacement keeps; any earlier
  // duplicates left by the old append-only behavior are removed.
  let kept = matching[0];
  for (const execution of matching) {
    if (execution.ordinal >= kept.ordinal) kept = execution;
  }
  return {
    kind: 'replace',
    targetId: kept.id,
    removeIds: matching.filter((execution) => execution !== kept).map((execution) => execution.id),
  };
}
