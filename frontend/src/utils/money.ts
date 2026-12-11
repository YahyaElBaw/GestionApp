/**
 * Shared money helper (frontend) — identical behavior to backend common/money.util.ts.
 * Rule R1 & R2: Amounts are represented as integer millimes (1 TND = 1000 millimes).
 * No floating-point math is ever used.
 */

const DECIMAL_AMOUNT_REGEX = /^([+-])?(\d+)(?:\.(\d{1,3}))?$/;

export function toMillimes(value: string): number {
  if (typeof value !== 'string') {
    throw new Error('Money amount must be a string');
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new Error('Money amount cannot be empty');
  }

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

export function toPositiveMillimes(value: string): number {
  const millimes = toMillimes(value);
  if (millimes <= 0) {
    throw new Error(`Amount must be strictly greater than zero: "${value}"`);
  }
  return millimes;
}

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
