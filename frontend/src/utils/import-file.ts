export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export function validateJsonImportFile(file: { name: string; size: number }): FileValidationResult {
  if (!file.name.toLowerCase().endsWith('.json')) {
    return {
      valid: false,
      error: 'Seuls les fichiers .json sont acceptés.',
    };
  }
  if (file.size === 0) {
    return {
      valid: false,
      error: 'Le fichier sélectionné est vide.',
    };
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return {
      valid: false,
      error: 'Le fichier dépasse la taille maximale autorisée de 5 Mo.',
    };
  }
  return { valid: true };
}

export function parseJsonTextWithPosition(
  rawText: string,
): { ok: true; data: unknown } | { ok: false; error: string } {
  try {
    const data = JSON.parse(rawText) as unknown;
    return { ok: true, data };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const posMatch = /position\s+(\d+)/i.exec(msg);
    if (posMatch) {
      const pos = Number(posMatch[1]);
      const prefix = rawText.slice(0, pos);
      const lines = prefix.split(/\r?\n/);
      const line = lines.length;
      const col = lines[lines.length - 1].length + 1;
      return {
        ok: false,
        error: `JSON invalide à la ligne ${line}, colonne ${col} (${msg}).`,
      };
    }
    return {
      ok: false,
      error: `JSON invalide : ${msg}`,
    };
  }
}
