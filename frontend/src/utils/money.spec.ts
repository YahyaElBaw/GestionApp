import { describe, expect, it } from 'vitest';
import { formatTND, fromMillimes, toMillimes, toPositiveMillimes } from './money';

describe('frontend money helper', () => {
  it('converts decimal strings to integer millimes without float errors', () => {
    expect(toMillimes('1250.500')).toBe(1250500);
    expect(toMillimes('1250.5')).toBe(1250500);
    expect(toMillimes('1250')).toBe(1250000);
    expect(toMillimes('350,000')).toBe(350000);
    expect(toMillimes('0.1') + toMillimes('0.2')).toBe(300);
    expect(toMillimes('-250.750')).toBe(-250750);
    expect(Object.is(toMillimes('-0.000'), -0)).toBe(false);
  });

  it('enforces strictly positive amounts via toPositiveMillimes (Rule R1)', () => {
    expect(toPositiveMillimes('0.001')).toBe(1);
    expect(() => toPositiveMillimes('0')).toThrow();
    expect(() => toPositiveMillimes('-5.000')).toThrow();
  });

  it('rejects invalid formats and >3 decimals', () => {
    expect(() => toMillimes('')).toThrow();
    expect(() => toMillimes('1.2345')).toThrow();
    expect(() => toMillimes('abc')).toThrow();
  });

  it('formats millimes back to API strings and TND display strings', () => {
    expect(fromMillimes(1250500)).toBe('1250.500');
    expect(fromMillimes(0)).toBe('0.000');
    expect(fromMillimes(-50)).toBe('-0.050');
    expect(formatTND(1250500)).toBe('1 250,500 TND');
    expect(formatTND(-350250)).toBe('-350,250 TND');
  });
});
