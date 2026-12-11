import { describe, expect, it } from 'vitest';
import {
  MAX_IMPORT_FILE_BYTES,
  parseJsonTextWithPosition,
  validateJsonImportFile,
} from './import-file';

describe('import-file helpers', () => {
  it('validates .json extension, non-empty size, and 5 MB max size', () => {
    expect(validateJsonImportFile({ name: 'export.json', size: 1024 })).toEqual({
      valid: true,
    });
    expect(validateJsonImportFile({ name: 'export.csv', size: 1024 }).valid).toBe(false);
    expect(validateJsonImportFile({ name: 'empty.json', size: 0 }).valid).toBe(false);
    expect(
      validateJsonImportFile({
        name: 'huge.json',
        size: MAX_IMPORT_FILE_BYTES + 1,
      }).valid,
    ).toBe(false);
  });

  it('parses valid JSON and reports line/column for invalid JSON', () => {
    const ok = parseJsonTextWithPosition('{"recettes": []}');
    expect(ok.ok).toBe(true);

    const bad = parseJsonTextWithPosition('{\n  "recettes": [\n    { bad }\n  ]\n}');
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.error).toContain('JSON invalide');
    }
  });
});
