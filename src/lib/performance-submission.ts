import { parseSong } from '../domain/song';
import type { Position, ServiceType } from '../domain/song';

export type PerformanceContext = Readonly<{
  serviceDate: string;
  serviceType: ServiceType;
  position: Position;
}>;

export type PerformanceSubmission = Readonly<PerformanceContext & {
  value: string;
  key: string;
}>;

export type AppendPerformanceArgs = {
  target_date: string;
  target_type: ServiceType;
  song_kind: 'hymn' | 'chorus';
  song_number: number;
  liturgical_position: Position;
  submission_id: string;
};

export function createPerformanceSubmission(value: string, key: string, context: PerformanceContext): PerformanceSubmission {
  return Object.freeze({ value, key, ...context });
}

export function toAppendPerformanceArgs(submission: PerformanceSubmission): AppendPerformanceArgs {
  const song = parseSong(submission.value);
  if (!song) throw new Error('Use um Hino de 1 a 480 ou Coro no formato C1 a C6.');
  return {
    target_date: submission.serviceDate,
    target_type: submission.serviceType,
    song_kind: song.kind,
    song_number: song.number,
    liturgical_position: submission.position,
    submission_id: submission.key,
  };
}

export function invokePerformanceSubmission<T>(
  submission: PerformanceSubmission,
  append: (args: AppendPerformanceArgs) => PromiseLike<T>,
): PromiseLike<T> {
  return append(toAppendPerformanceArgs(submission));
}
