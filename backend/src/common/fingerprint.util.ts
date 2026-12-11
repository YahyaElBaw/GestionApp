import { createHash } from 'crypto';
import { normalizeWhitespace } from './text.util';

export type TransactionKind = 'entry' | 'extract';

/**
 * Rule R10:
 * fingerprint = sha1(kind | YYYY-MM-DD | amountMillimes | lowercase-trimmed description)
 */
export function computeFingerprint(
  kind: TransactionKind,
  isoDate: string,
  amountMillimes: number,
  description: string,
): string {
  const normalizedDesc = normalizeWhitespace(description).toLowerCase();
  const payload = `${kind}|${isoDate.trim()}|${amountMillimes}|${normalizedDesc}`;
  return createHash('sha1').update(payload, 'utf8').digest('hex');
}
