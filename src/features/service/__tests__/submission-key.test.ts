import { describe, expect, it } from 'vitest';
import { createSubmissionKey } from '../submission-key';

describe('createSubmissionKey', () => {
  it('returns an RFC 4122 version 4 key', () => {
    expect(createSubmissionKey()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('returns a fresh key per call', () => {
    expect(createSubmissionKey()).not.toBe(createSubmissionKey());
  });
});
