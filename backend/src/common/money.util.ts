/**
 * Shared money helper (backend).
 * Rule R1 & R2: Amounts are represented as integer millimes (1 TND = 1000 millimes).
 * No floating-point math is ever used.
 */

const DECIMAL_AMOUNT_REGEX = /^([+-])?(\d+)(?:\.(\d{1,3}))?$/;

/**
 * Converts a decimal amount string (e.g. "1250.500", "1250.5", "1250", "-25.100")
 * into exact integer millimes without using floating-point arithmetic.
 */
export function toMillimes(value: string): number {
  if (typeof value !== 'string') {
    throw new Error('Money amount must be a string');
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new Error('Money amount cannot be empty');
  }

  // Allow a single comma as decimal separator when no dot is present (e.g. "1250,500")
  const normalized =
    trimmed.includes(',') && !trimmed.includes('.') && trimmed.split(',').length === 2
      ? trimmed.replace(',', '.')
      : trimmed;

  const match = DECIMAL_AMOUNT_REGEX.exec(normalized);
  if (!match) {
    throw new Error(`Invalid money amount format: "${value}"`);
  }

  const signStr = match[1];
  const wholePartStr = match[2];
  const fracPartStr = (match[3] ?? '').padEnd(3, '0');

  const sign = signStr === '-' ? -1n : 1n;
  const millimesBigInt = sign * (BigInt(wholePartStr) * 1000n + BigInt(fracPartStr));

  if (
    millimesBigInt > BigInt(Number.MAX_SAFE_INTEGER) ||
    millimesBigInt < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    throw new Error(`Money amount out of safe integer range: "${value}"`);
  }

  const result = Number(millimesBigInt);
  return result === 0 ? 0 : result;
}

/**
 * Converts a decimal amount string into strictly positive integer millimes (Rule R1: amount > 0).
 */
export function toPositiveMillimes(value: string): number {
  const millimes = toMillimes(value);
  if (millimes <= 0) {
    throw new Error(`Amount must be strictly greater than zero: "${value}"`);
  }
  return millimes;
}

/**
 * Converts integer millimes to a canonical 3-decimal API string (e.g. 1250500 -> "1250.500").
 */
export function fromMillimes(millimes: number): string {
  if (
    typeof millimes !== 'number' ||
    !Number.isInteger(millimes) ||
    !Number.isSafeInteger(millimes)
  ) {
    throw new Error(`Millimes must be a safe integer, received: ${String(millimes)}`);
  }

  const isNegative = millimes < 0;
  const absBigInt = BigInt(Math.abs(millimes));
  const whole = (absBigInt / 1000n).toString();
  const frac = (absBigInt % 1000n).toString().padStart(3, '0');

  return `${isNegative ? '-' : ''}${whole}.${frac}`;
}

/**
 * Formats integer millimes for human/PDF display with space thousands separator and comma decimal:
 * e.g. 1250500 -> "1 250,500 TND", -500 -> "-0,500 TND".
 */
export function formatTND(millimes: number, currency = 'TND'): string {
  const canonical = fromMillimes(millimes);
  const isNegative = canonical.startsWith('-');
  const unsigned = isNegative ? canonical.slice(1) : canonical;
  const [whole, frac] = unsigned.split('.');
  const formattedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const formattedNumber = `${isNegative ? '-' : ''}${formattedWhole},${frac}`;

  const trimmedCurrency = currency.trim();
  return trimmedCurrency ? `${formattedNumber} ${trimmedCurrency}` : formattedNumber;
}
