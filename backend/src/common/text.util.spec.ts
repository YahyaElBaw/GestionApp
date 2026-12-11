import { normalizeKey, normalizeWhitespace } from './text.util';

describe('text.util', () => {
  it('normalizes keys by stripping accents, spaces, underscores, hyphens, and case', () => {
    expect(normalizeKey('Dépenses')).toBe('depenses');
    expect(normalizeKey('date_operation')).toBe('dateoperation');
    expect(normalizeKey('dateOperation')).toBe('dateoperation');
    expect(normalizeKey('  Libellé - Opération ')).toBe('libelleoperation');
  });

  it('trims and collapses whitespace', () => {
    expect(normalizeWhitespace('   Loyer   novembre \n 2026  ')).toBe('Loyer novembre 2026');
  });
});
