import { formatTND, fromMillimes, toMillimes, toPositiveMillimes } from './money.util';

describe('money.util', () => {
  describe('toMillimes', () => {
    it('converts 3-decimal strings accurately without float drift', () => {
      expect(toMillimes('1250.500')).toBe(1250500);
      expect(toMillimes('0.001')).toBe(1);
      expect(toMillimes('19.990')).toBe(19990);
      expect(toMillimes('0.1')).toBe(100);
      expect(toMillimes('0.2')).toBe(200);
      expect(toMillimes('0.1') + toMillimes('0.2')).toBe(300);
    });

    it('supports integers, 1-2 decimals, leading/trailing spaces, and single comma decimal', () => {
      expect(toMillimes('1250')).toBe(1250000);
      expect(toMillimes('1250.5')).toBe(1250500);
      expect(toMillimes('1250.55')).toBe(1250550);
      expect(toMillimes('  350,000  ')).toBe(350000);
      expect(toMillimes('+42.125')).toBe(42125);
    });

    it('supports zero and negative values (e.g. balances) and normalizes -0 to 0', () => {
      expect(toMillimes('0')).toBe(0);
      expect(toMillimes('-0.000')).toBe(0);
      expect(Object.is(toMillimes('-0.000'), -0)).toBe(false);
      expect(toMillimes('-250.750')).toBe(-250750);
    });

    it('rejects more than 3 decimals, empty strings, non-numeric input, and unsafe integers', () => {
      expect(() => toMillimes('')).toThrow();
      expect(() => toMillimes('   ')).toThrow();
      expect(() => toMillimes('12.3456')).toThrow();
      expect(() => toMillimes('abc')).toThrow();
      expect(() => toMillimes('12.3.4')).toThrow();
      expect(() => toMillimes('99999999999999.999')).toThrow();
    });
  });

  describe('toPositiveMillimes', () => {
    it('returns millimes when > 0 and rejects <= 0 (Rule R1)', () => {
      expect(toPositiveMillimes('0.001')).toBe(1);
      expect(toPositiveMillimes('100.000')).toBe(100000);
      expect(() => toPositiveMillimes('0')).toThrow();
      expect(() => toPositiveMillimes('0.000')).toThrow();
      expect(() => toPositiveMillimes('-10.000')).toThrow();
    });
  });

  describe('fromMillimes', () => {
    it('converts integer millimes to 3-decimal strings', () => {
      expect(fromMillimes(1250500)).toBe('1250.500');
      expect(fromMillimes(5)).toBe('0.005');
      expect(fromMillimes(0)).toBe('0.000');
      expect(fromMillimes(-1250500)).toBe('-1250.500');
      expect(fromMillimes(-50)).toBe('-0.050');
    });

    it('rejects floats, NaN, and unsafe integers', () => {
      expect(() => fromMillimes(12.5)).toThrow();
      expect(() => fromMillimes(Number.NaN)).toThrow();
      expect(() => fromMillimes(Number.MAX_SAFE_INTEGER + 1)).toThrow();
    });
  });

  describe('formatTND', () => {
    it('formats amounts with space thousands separator and comma decimal', () => {
      expect(formatTND(1250500)).toBe('1 250,500 TND');
      expect(formatTND(1000000000)).toBe('1 000 000,000 TND');
      expect(formatTND(0)).toBe('0,000 TND');
      expect(formatTND(-350250)).toBe('-350,250 TND');
      expect(formatTND(1250500, 'EUR')).toBe('1 250,500 EUR');
      expect(formatTND(1250500, '')).toBe('1 250,500');
    });
  });
});
