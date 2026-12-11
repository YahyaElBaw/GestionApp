import { computeFingerprint } from './fingerprint.util';

describe('fingerprint.util', () => {
  it('produces identical SHA-1 fingerprints regardless of description casing or extra spaces', () => {
    const fp1 = computeFingerprint('extract', '2026-11-05', 350000, 'Loyer novembre');
    const fp2 = computeFingerprint('extract', '2026-11-05', 350000, '  loyer   NOVEMBRE ');
    expect(fp1).toHaveLength(40);
    expect(fp1).toBe(fp2);
  });

  it('produces distinct fingerprints when kind, date, amount, or description differs', () => {
    const base = computeFingerprint('entry', '2026-11-03', 1200500, 'Vente');
    expect(computeFingerprint('extract', '2026-11-03', 1200500, 'Vente')).not.toBe(base);
    expect(computeFingerprint('entry', '2026-11-04', 1200500, 'Vente')).not.toBe(base);
    expect(computeFingerprint('entry', '2026-11-03', 1200501, 'Vente')).not.toBe(base);
    expect(computeFingerprint('entry', '2026-11-03', 1200500, 'Vente B')).not.toBe(base);
  });
});
