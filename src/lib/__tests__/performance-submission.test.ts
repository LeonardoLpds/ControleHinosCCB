import { describe, expect, it, vi } from 'vitest';

import { createPerformanceSubmission, invokePerformanceSubmission } from '../performance-submission';

describe('performance submission retry snapshot', () => {
  it('retries the original service, song, position, and idempotency key after the screen context changes', async () => {
    const editableContext = {
      serviceDate: '2026-12-04',
      serviceType: 'official',
      position: 'hymn_1',
    } as const;
    const submission = createPerformanceSubmission('12', 'submission-1', editableContext);
    const append = vi.fn().mockRejectedValueOnce(new Error('connection lost')).mockResolvedValueOnce({ id: 'performance-1' });

    await expect(invokePerformanceSubmission(submission, append)).rejects.toThrow('connection lost');

    Object.assign(editableContext, {
      serviceDate: '2026-12-11',
      serviceType: 'youth',
      position: 'closing',
    });
    expect(editableContext).toEqual({ serviceDate: '2026-12-11', serviceType: 'youth', position: 'closing' });
    await invokePerformanceSubmission(submission, append);

    expect(append).toHaveBeenNthCalledWith(1, {
      target_date: '2026-12-04',
      target_type: 'official',
      song_kind: 'hymn',
      song_number: 12,
      liturgical_position: 'hymn_1',
      submission_id: 'submission-1',
    });
    expect(append).toHaveBeenNthCalledWith(2, {
      target_date: '2026-12-04',
      target_type: 'official',
      song_kind: 'hymn',
      song_number: 12,
      liturgical_position: 'hymn_1',
      submission_id: 'submission-1',
    });
  });

  it('rejects invalid songs using the Coro terminology', () => {
    const submission = createPerformanceSubmission('C7', 'submission-2', {
      serviceDate: '2026-12-04',
      serviceType: 'official',
      position: 'hymn_1',
    });

    expect(() => invokePerformanceSubmission(submission, vi.fn())).toThrow(
      'Use um Hino de 1 a 480 ou Coro no formato C1 a C6.',
    );
  });
});
