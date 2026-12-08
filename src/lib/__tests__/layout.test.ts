import { describe, expect, it } from 'vitest';
import { contentWidths, getBreakpoint, pageGutters } from '../layout';

describe('getBreakpoint', () => {
  it('is compact below 600', () => {
    expect(getBreakpoint(320)).toBe('compact');
    expect(getBreakpoint(599)).toBe('compact');
  });

  it('is medium from 600 to 839', () => {
    expect(getBreakpoint(600)).toBe('medium');
    expect(getBreakpoint(768)).toBe('medium');
    expect(getBreakpoint(839)).toBe('medium');
  });

  it('is expanded from 840', () => {
    expect(getBreakpoint(840)).toBe('expanded');
    expect(getBreakpoint(1280)).toBe('expanded');
  });
});

describe('responsive scale', () => {
  it('uses 16/24/32 gutters', () => {
    expect(pageGutters).toEqual({ compact: 16, medium: 24, expanded: 32 });
  });

  it('caps page, form, quick entry and home at 720/480/520/400', () => {
    expect(contentWidths).toEqual({ page: 720, form: 480, quickEntry: 520, home: 400 });
  });
});
