import {
  formatDateDisplay,
  isFutureUtcDate,
  parseIsoDateToUtc,
  toIsoDateString,
} from './date.util';

describe('date.util', () => {
  it('parses YYYY-MM-DD to 00:00:00.000 UTC and formats back', () => {
    const d = parseIsoDateToUtc('2026-11-03');
    expect(d.toISOString()).toBe('2026-11-03T00:00:00.000Z');
    expect(toIsoDateString(d)).toBe('2026-11-03');
    expect(formatDateDisplay(d)).toBe('03/11/2026');
    expect(formatDateDisplay('2026-11-03')).toBe('03/11/2026');
  });

  it('rejects invalid formats and impossible calendar dates', () => {
    expect(() => parseIsoDateToUtc('03/11/2026')).toThrow();
    expect(() => parseIsoDateToUtc('2026-02-30')).toThrow();
    expect(() => parseIsoDateToUtc('2026-13-01')).toThrow();
    expect(() => parseIsoDateToUtc('')).toThrow();
  });

  it('detects future UTC dates accurately (Rule R8)', () => {
    const ref = new Date('2026-12-10T15:30:00.000Z');
    expect(isFutureUtcDate(parseIsoDateToUtc('2026-12-09'), ref)).toBe(false);
    expect(isFutureUtcDate(parseIsoDateToUtc('2026-12-10'), ref)).toBe(false);
    expect(isFutureUtcDate(parseIsoDateToUtc('2026-12-11'), ref)).toBe(true);
  });
});
