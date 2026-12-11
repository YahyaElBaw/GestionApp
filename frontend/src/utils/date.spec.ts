import { describe, expect, it } from 'vitest';
import { formatDateDisplay, isValidIsoDate, todayIsoDate } from './date';

describe('frontend date helper', () => {
  it('validates ISO YYYY-MM-DD dates strictly', () => {
    expect(isValidIsoDate('2026-11-03')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('03/11/2026')).toBe(false);
  });

  it('formats ISO dates as dd/mm/yyyy', () => {
    expect(formatDateDisplay('2026-11-03')).toBe('03/11/2026');
    expect(formatDateDisplay('2026-11-03T00:00:00.000Z')).toBe('03/11/2026');
    expect(() => formatDateDisplay('invalid')).toThrow();
  });

  it('returns today as YYYY-MM-DD', () => {
    expect(isValidIsoDate(todayIsoDate())).toBe(true);
  });
});
