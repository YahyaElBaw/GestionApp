/**
 * Text normalization helpers.
 * Used for case/accent/separator-insensitive key and category/group matching.
 */

/**
 * Lowercases and strips accents, spaces, underscores, and hyphens.
 * Example: "Catégorie_Opération" -> "categorieoperation", "Entrées" -> "entrees"
 */
export function normalizeKey(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

/**
 * Trims leading/trailing whitespace and collapses internal runs of whitespace into a single space.
 */
export function normalizeWhitespace(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

/**
 * Escapes special regular-expression characters for safe MongoDB $regex queries.
 */
export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
