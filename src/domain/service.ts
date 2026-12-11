import type { Position, ServiceType, SongKind } from './song';

/** Row of `public.services`, mirroring supabase/schema.sql. */
export type ServiceRow = {
  id: string;
  congregation_id: string;
  service_date: string;
  service_type: ServiceType;
  created_by: string;
  created_at: string;
};

/** Row of `public.performances`, mirroring supabase/schema.sql. */
export type PerformanceRow = {
  id: string;
  service_id: string;
  kind: SongKind;
  number: number;
  position: Position;
  ordinal: number;
  created_by: string;
  idempotency_key: string;
  created_at: string;
  updated_at: string | null;
  updated_by: string | null;
};

/** Service fields a session loads to list services and match a date/type. */
export type ServiceSummary = Pick<ServiceRow, 'id' | 'service_date' | 'service_type'>;

/** Performance fields a session loads to correct and group executions. */
export type PerformanceSummary = Pick<
  PerformanceRow,
  'id' | 'service_id' | 'kind' | 'number' | 'position' | 'ordinal' | 'created_by'
>;

/** A service paired with its performances, as screens group them. */
export type ServiceWithPerformances<
  S extends Pick<ServiceRow, 'id'> = ServiceRow,
  P extends Pick<PerformanceRow, 'service_id' | 'ordinal'> = PerformanceRow,
> = {
  service: S;
  performances: P[];
};
