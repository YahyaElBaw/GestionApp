/**
 * Shared date utilities (backend).
 * Storage/API format: ISO YYYY-MM-DD stored as Date at 00:00:00.000 UTC.
 * Display format: dd/mm/yyyy.
 */

const ISO_DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses a strict YYYY-MM-DD string into a Date at 00:00:00.000 UTC.
 * Rejects invalid calendar dates such as 2026-02-30.
 */
export function parseIsoDateToUtc(isoDate: string): Date {
  if (typeof isoDate !== 'string') {
    throw new Error('Date must be an ISO YYYY-MM-DD string');
  }

  const trimmed = isoDate.trim();
  const match = ISO_DATE_ONLY_REGEX.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid ISO date format (expected YYYY-MM-DD): "${isoDate}"`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: "${isoDate}"`);
  }

  return date;
}

/**
 * Formats a Date into YYYY-MM-DD (UTC).
 */
export function toIsoDateString(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error('Invalid Date instance');
  }
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a Date or YYYY-MM-DD string into dd/mm/yyyy (UTC).
 */
export function formatDateDisplay(input: Date | string): string {
  const date = typeof input === 'string' ? parseIsoDateToUtc(input) : input;
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error('Invalid Date instance');
  }
  const d = String(date.getUTCDate()).padStart(2, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  return `${d}/${m}/${y}`;
}

/**
 * Rule R8: Checks whether a date is strictly after today's UTC calendar date.
 */
export function isFutureUtcDate(date: Date, referenceNow: Date = new Date()): boolean {
  const todayUtc = Date.UTC(
    referenceNow.getUTCFullYear(),
    referenceNow.getUTCMonth(),
    referenceNow.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  const targetUtc = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  return targetUtc > todayUtc;
}
