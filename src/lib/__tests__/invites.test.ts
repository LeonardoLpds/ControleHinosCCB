import { describe, expect, it } from 'vitest';
import { buildInviteUrl, extractInviteCode } from '../invites';

describe('buildInviteUrl', () => {
  it('builds a relative invite link when no origin is given', () => {
    expect(buildInviteUrl('abc123')).toBe('?invite=abc123');
  });

  it('appends the invite parameter to an origin', () => {
    expect(buildInviteUrl('abc123', 'https://hinos.example')).toBe('https://hinos.example?invite=abc123');
    expect(buildInviteUrl('abc123', 'https://hinos.example/')).toBe('https://hinos.example/?invite=abc123');
  });

  it('keeps an existing query string on the origin', () => {
    expect(buildInviteUrl('abc123', 'https://hinos.example/?lang=pt')).toBe('https://hinos.example/?lang=pt&invite=abc123');
  });

  it('trims the code and encodes reserved characters', () => {
    expect(buildInviteUrl('  ab c  ')).toBe('?invite=ab%20c');
  });

  it('returns an empty string for an empty code', () => {
    expect(buildInviteUrl('   ')).toBe('');
  });
});

describe('extractInviteCode', () => {
  it('accepts a raw code', () => {
    expect(extractInviteCode('abc123')).toBe('abc123');
    expect(extractInviteCode('  abc123  ')).toBe('abc123');
  });

  it('accepts the bare invite parameter', () => {
    expect(extractInviteCode('invite=abc123')).toBe('abc123');
  });

  it('accepts a query string', () => {
    expect(extractInviteCode('?invite=abc123')).toBe('abc123');
  });

  it('accepts a full web URL', () => {
    expect(extractInviteCode('https://hinos.example/?invite=abc123')).toBe('abc123');
    expect(extractInviteCode('https://hinos.example/?foo=1&invite=abc123&bar=2')).toBe('abc123');
  });

  it('accepts a deep link and a hash fragment', () => {
    expect(extractInviteCode('controlehinosccb:///?invite=abc123')).toBe('abc123');
    expect(extractInviteCode('controlehinosccb://#invite=abc123')).toBe('abc123');
  });

  it('decodes URL-encoded codes', () => {
    expect(extractInviteCode('?invite=ab%20c')).toBe('ab c');
  });

  it('returns an empty string for empty input or URLs without an invite', () => {
    expect(extractInviteCode('')).toBe('');
    expect(extractInviteCode('   ')).toBe('');
    expect(extractInviteCode('https://hinos.example/history')).toBe('');
    expect(extractInviteCode('controlehinosccb:///launch')).toBe('');
  });
});
