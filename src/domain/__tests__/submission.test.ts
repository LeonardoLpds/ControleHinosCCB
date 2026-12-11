import { describe, expect, it } from 'vitest';
import { planSubmission } from '../submission';
import type { PlannedExecution, PlannedService, SubmissionPlan, SubmissionTarget } from '../submission';
import type { Position, ServiceType } from '../song';

function service(id: string, service_date: string, service_type: ServiceType): PlannedService {
  return { id, service_date, service_type };
}

function execution(id: string, service_id: string, position: Position, ordinal: number): PlannedExecution {
  return { id, service_id, position, ordinal };
}

function target(serviceDate: string, serviceType: ServiceType, position: Position): SubmissionTarget {
  return { serviceDate, serviceType, position };
}

type Case = {
  name: string;
  services: PlannedService[];
  executions: PlannedExecution[];
  target: SubmissionTarget;
  plan: SubmissionPlan;
};

const date = '2026-12-04';

const cases: Case[] = [
  {
    name: 'posição vazia → append',
    services: [service('s1', date, 'official')],
    executions: [execution('e1', 's1', 'hymn_1', 1)],
    target: target(date, 'official', 'hymn_2'),
    plan: { kind: 'append' },
  },
  {
    name: 'uma execução na posição → replace',
    services: [service('s1', date, 'official')],
    executions: [execution('e1', 's1', 'hymn_1', 1)],
    target: target(date, 'official', 'hymn_1'),
    plan: { kind: 'replace', targetId: 'e1', removeIds: [] },
  },
  {
    name: 'duas ou mais na posição → replace a mais recente e remove as demais',
    services: [service('s1', date, 'official')],
    executions: [
      execution('e1', 's1', 'hymn_1', 1),
      execution('e2', 's1', 'hymn_1', 2),
      execution('e3', 's1', 'hymn_1', 3),
    ],
    target: target(date, 'official', 'hymn_1'),
    plan: { kind: 'replace', targetId: 'e3', removeIds: ['e1', 'e2'] },
  },
  {
    name: 'execuções em outro culto não interferem',
    services: [
      service('s1', date, 'official'),
      service('s2', date, 'youth'),
      service('s3', '2026-12-11', 'official'),
    ],
    executions: [
      execution('e1', 's2', 'hymn_1', 1),
      execution('e2', 's3', 'hymn_1', 2),
    ],
    target: target(date, 'official', 'hymn_1'),
    plan: { kind: 'append' },
  },
  {
    name: 'execuções em outra posição não interferem',
    services: [service('s1', date, 'official')],
    executions: [execution('e1', 's1', 'hymn_1', 1)],
    target: target(date, 'official', 'hymn_2'),
    plan: { kind: 'append' },
  },
  {
    // The planner never reads the song: only the target position is touched,
    // so the same hymn stays allowed in every other position.
    name: 'repetição do mesmo hino em outra posição continua permitida',
    services: [service('s1', date, 'official')],
    executions: [
      execution('e1', 's1', 'hymn_1', 1),
      execution('e2', 's1', 'hymn_2', 2),
    ],
    target: target(date, 'official', 'hymn_2'),
    plan: { kind: 'replace', targetId: 'e2', removeIds: [] },
  },
  {
    name: 'serviços duplicados com mesma data e tipo contam como o mesmo culto',
    services: [service('s1', date, 'official'), service('s2', date, 'official')],
    executions: [
      execution('e1', 's1', 'hymn_1', 1),
      execution('e2', 's2', 'hymn_1', 2),
    ],
    target: target(date, 'official', 'hymn_1'),
    plan: { kind: 'replace', targetId: 'e2', removeIds: ['e1'] },
  },
  {
    name: 'a ordem de entrada não decide: o maior ordinal é a execução mantida',
    services: [service('s1', date, 'official')],
    executions: [
      execution('e2', 's1', 'hymn_1', 2),
      execution('e3', 's1', 'hymn_1', 3),
      execution('e1', 's1', 'hymn_1', 1),
    ],
    target: target(date, 'official', 'hymn_1'),
    plan: { kind: 'replace', targetId: 'e3', removeIds: ['e2', 'e1'] },
  },
];

describe('planSubmission', () => {
  it.each(cases)('$name', ({ services, executions, target: submissionTarget, plan }) => {
    expect(planSubmission(services, executions, submissionTarget)).toEqual(plan);
  });

  it.each(cases)('keeps at most one execution per position after the plan: $name', ({
    services, executions, target: submissionTarget,
  }) => {
    const plan = planSubmission(services, executions, submissionTarget);
    const removed = new Set(plan.kind === 'replace' ? plan.removeIds : []);
    const remaining = executions.filter((execution) => !removed.has(execution.id));
    const serviceIds = new Set(
      services
        .filter((row) => row.service_date === submissionTarget.serviceDate
          && row.service_type === submissionTarget.serviceType)
        .map((row) => row.id),
    );
    const atPosition = remaining.filter((execution) => serviceIds.has(execution.service_id)
      && execution.position === submissionTarget.position);
    expect(atPosition.length).toBeLessThanOrEqual(1);
    if (plan.kind === 'replace') expect(atPosition.map((execution) => execution.id)).toEqual([plan.targetId]);
  });
});
