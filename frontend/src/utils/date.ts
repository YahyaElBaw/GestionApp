import dayjs from 'dayjs';

const ISO_DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Validates an ISO YYYY-MM-DD date string (strict calendar check).
 */
export function isValidIsoDate(isoDate: string): boolean {
  const trimmed = isoDate.trim();
  const match = ISO_DATE_ONLY_REGEX.exec(trimmed);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  return (
    !Number.isNaN(d.getTime()) &&
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Formats an ISO date string (YYYY-MM-DD or ISO timestamp) into French display format dd/mm/yyyy.
 */
export function formatDateDisplay(isoInput: string): string {
  const datePart = isoInput.trim().slice(0, 10);
  if (!isValidIsoDate(datePart)) {
    throw new Error(`Invalid ISO date: "${isoInput}"`);
  }
  const [year, month, day] = datePart.split('-');
  return `${day}/${month}/${year}`;
}

/**
 * Returns today's local date in ISO YYYY-MM-DD format for date inputs.
 */
export function todayIsoDate(): string {
  return dayjs().format('YYYY-MM-DD');
}
