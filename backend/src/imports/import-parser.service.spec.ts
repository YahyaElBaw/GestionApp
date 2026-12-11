import * as fs from 'fs';
import * as path from 'path';
import {
  ImportParserService,
  MAX_IMPORT_ROWS,
  normalizeImportDescription,
  parseImportAmount,
  parseImportDate,
  parseRowKindFromType,
  unwrapImportContent,
} from './import-parser.service';

describe('ImportParserService (pure unit tests)', () => {
  const parser = new ImportParserService();
  const refNow = new Date('2026-12-11T12:00:00.000Z');
  const existingCategories = [
    { id: 'c1', name: 'Loyer' },
    { id: 'c2', name: 'Électricité/Eau' },
    { id: 'c3', name: 'Divers' },
    { id: 'c4', name: 'Transport' },
  ];
  const existingGroups = [
    { id: 'g1', name: 'Charges fixes' },
    { id: 'g2', name: 'Exceptionnel' },
    { id: 'g3', name: 'Charges variables' },
  ];

  describe('parseImportDate (all Section 5.3 formats)', () => {
    it('parses YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, ISO datetime, and Unix timestamps (s & ms)', () => {
      expect(parseImportDate('2026-11-03', refNow)).toEqual({
        isoDate: '2026-11-03',
      });
      expect(parseImportDate('03/11/2026', refNow)).toEqual({
        isoDate: '2026-11-03',
      });
      expect(parseImportDate('03-11-2026', refNow)).toEqual({
        isoDate: '2026-11-03',
      });
      expect(parseImportDate('2026-11-03T18:45:12.000Z', refNow)).toEqual({
        isoDate: '2026-11-03',
      });

      const unixSec = Math.floor(Date.UTC(2026, 10, 3, 10, 0, 0) / 1000);
      const unixMs = Date.UTC(2026, 10, 3, 10, 0, 0);
      expect(parseImportDate(unixSec, refNow)).toEqual({
        isoDate: '2026-11-03',
      });
      expect(parseImportDate(unixMs, refNow)).toEqual({
        isoDate: '2026-11-03',
      });
      expect(parseImportDate(String(unixSec), refNow)).toEqual({
        isoDate: '2026-11-03',
      });
    });

    it('rejects impossible calendar dates and future dates (Rule R8)', () => {
      expect('error' in parseImportDate('30/02/2026', refNow)).toBe(true);
      expect('error' in parseImportDate('2026-12-12', refNow)).toBe(true);
      expect('error' in parseImportDate('not-a-date', refNow)).toBe(true);
      expect('error' in parseImportDate('', refNow)).toBe(true);
    });
  });

  describe('parseImportAmount (all Section 5.3 formats)', () => {
    it('parses numbers, spaces, NBSP, currency text, French & US separators into exact millimes', () => {
      expect(parseImportAmount(1250.5)).toEqual({ signedMillimes: 1250500 });
      expect(parseImportAmount('1250.5')).toEqual({ signedMillimes: 1250500 });
      expect(parseImportAmount('1 250,500')).toEqual({ signedMillimes: 1250500 });
      expect(parseImportAmount('1\u00A0250,500 TND')).toEqual({
        signedMillimes: 1250500,
      });
      expect(parseImportAmount('1,250.500 DT')).toEqual({
        signedMillimes: 1250500,
      });
      expect(parseImportAmount('1.250,500')).toEqual({
        signedMillimes: 1250500,
      });
      expect(parseImportAmount('350,000')).toEqual({ signedMillimes: 350000 });
      expect(parseImportAmount('-75.250')).toEqual({ signedMillimes: -75250 });
    });

    it('rejects > 3 decimals and non-numeric strings', () => {
      expect('error' in parseImportAmount('12.3456')).toBe(true);
      expect('error' in parseImportAmount(12.3456)).toBe(true);
      expect('error' in parseImportAmount('abc TND')).toBe(true);
      expect('error' in parseImportAmount('')).toBe(true);
    });
  });

  describe('parseRowKindFromType (all Section 5.2 aliases)', () => {
    it('recognizes all entry and extract aliases case/accent-insensitively', () => {
      const entryAliases = [
        'recette',
        'entree',
        'entrée',
        'ENTRÉE',
        'entry',
        'income',
        'in',
        'credit',
        '+',
      ];
      const extractAliases = [
        'depense',
        'dépense',
        'Dépense',
        'sortie',
        'extract',
        'expense',
        'out',
        'debit',
        '-',
      ];

      for (const alias of entryAliases) {
        expect(parseRowKindFromType(alias)).toBe('entry');
      }
      for (const alias of extractAliases) {
        expect(parseRowKindFromType(alias)).toBe('extract');
      }
    });

    it('supports custom typeValueMap', () => {
      expect(
        parseRowKindFromType('CREDIT_OP', {
          CREDIT_OP: 'entry',
          DEBIT_OP: 'extract',
        }),
      ).toBe('entry');
    });
  });

  describe('normalizeImportDescription', () => {
    it('falls back to Import <sourceLabel> when empty and truncates > 255 chars with warning', () => {
      expect(normalizeImportDescription('   ', 'App caisse')).toEqual({
        description: 'Import App caisse',
        warnings: [],
      });
      const longText = 'A'.repeat(270);
      const res = normalizeImportDescription(longText);
      expect(res.description).toHaveLength(255);
      expect(res.warnings).toHaveLength(1);
    });
  });

  describe('Format A (grouped), Format B (flat), wrapped { data }, and custom mapping', () => {
    it('parses all grouped array key aliases and wrapped { data } objects', () => {
      const result = parser.parse({
        content: {
          data: {
            Revenus: [
              {
                date_operation: '2026-11-01',
                somme: '1 000,000',
                libellé: 'Prestation A',
              },
            ],
            Charges: [
              {
                jour: '05/11/2026',
                prix: '250,500',
                motif: 'Facture électricité',
                catégorie: 'electricite/eau',
                famille: 'charges_fixes',
              },
            ],
          },
        },
        existingCategories,
        existingGroups,
        referenceNow: refNow,
      });

      expect(result.detectedFormat).toBe('grouped');
      expect(result.rows).toHaveLength(2);
      expect(result.rows[0].kind).toBe('entry');
      expect(result.rows[0].normalized.amountMillimes).toBe(1000000);
      expect(result.rows[1].kind).toBe('extract');
      expect(result.rows[1].normalized.matchedCategoryId).toBe('c2');
      expect(result.rows[1].normalized.matchedGroupId).toBe('g1');
      expect(result.unknownCategories).toEqual([]);
      expect(result.unknownGroups).toEqual([]);
    });

    it('parses flat arrays and infers extract from negative amount when type is missing', () => {
      const result = parser.parse({
        content: [
          { date: '2026-11-02', amount: 500, designation: 'Encaissement' },
          {
            date: '2026-11-03',
            amount: -120.5,
            note: 'Achat rapide',
            cat: 'NouvelleCat',
            type_charge: 'NouveauGrp',
          },
        ],
        existingCategories,
        existingGroups,
        referenceNow: refNow,
      });

      expect(result.detectedFormat).toBe('flat');
      expect(result.rows[0].kind).toBe('entry');
      expect(result.rows[0].normalized.amountMillimes).toBe(500000);
      expect(result.rows[1].kind).toBe('extract');
      expect(result.rows[1].normalized.amountMillimes).toBe(120500);
      expect(result.unknownCategories).toEqual(['NouvelleCat']);
      expect(result.unknownGroups).toEqual(['NouveauGrp']);
    });

    it('detects custom format when keys are unrecognized, then parses with explicit fieldMapping', () => {
      const customContent = [
        { d_op: '2026-11-04', val: '400.000', txt: 'Test custom', flux: 'IN' },
        { d_op: '2026-11-05', val: '100.000', txt: 'Sortie custom', flux: 'OUT' },
      ];

      const initial = parser.parse({
        content: customContent,
        existingCategories,
        existingGroups,
        referenceNow: refNow,
      });
      expect(initial.detectedFormat).toBe('custom');
      expect(initial.availableKeys).toEqual(['d_op', 'val', 'txt', 'flux']);

      const mapped = parser.parse({
        content: customContent,
        fieldMapping: {
          date: 'd_op',
          amount: 'val',
          description: 'txt',
          type: 'flux',
          typeValueMap: { IN: 'entry', OUT: 'extract' },
        },
        existingCategories,
        existingGroups,
        referenceNow: refNow,
      });

      expect(mapped.rows).toHaveLength(2);
      expect(mapped.rows[0].kind).toBe('entry');
      expect(mapped.rows[1].kind).toBe('extract');
      expect(mapped.rows[0].errors).toEqual([]);
      expect(mapped.rows[1].errors).toEqual([]);
    });

    it('rejects files exceeding 10,000 rows', () => {
      const tooMany = Array.from({ length: MAX_IMPORT_ROWS + 1 }, () => ({
        date: '2026-11-01',
        amount: 10,
      }));
      expect(() =>
        parser.parse({
          content: tooMany,
          existingCategories,
          existingGroups,
          referenceNow: refNow,
        }),
      ).toThrow();
    });

    it('unwraps { data } and parses docs/sample-import.json cleanly', () => {
      const samplePath = path.resolve(__dirname, '..', '..', '..', 'docs', 'sample-import.json');
      const raw = JSON.parse(fs.readFileSync(samplePath, 'utf8')) as unknown;
      expect(unwrapImportContent(raw)).toEqual(raw);

      const parsed = parser.parse({
        content: raw,
        sourceLabel: 'Exemple',
        existingCategories,
        existingGroups,
        referenceNow: refNow,
      });

      expect(parsed.detectedFormat).toBe('grouped');
      expect(parsed.rows).toHaveLength(8);
      expect(parsed.unknownCategories).toEqual(['Marketing Digital']);
      expect(parsed.unknownGroups).toEqual(['Communication']);
      // Row 3 has 2099-01-15 future date error
      expect(parsed.rows[3].errors.length).toBeGreaterThan(0);
    });
  });
});
