export interface CurrencyInfo {
  code: string;
  symbol: string;
  name: string;
  exponent: number;
}

export const SUPPORTED_CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', exponent: 2 },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso', exponent: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', exponent: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', exponent: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', exponent: 0 },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', exponent: 2 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', exponent: 2 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', exponent: 2 },
  { code: 'KRW', symbol: '₩', name: 'South Korean Won', exponent: 0 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', exponent: 2 },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', exponent: 2 },
  { code: 'THB', symbol: '฿', name: 'Thai Baht', exponent: 2 },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', exponent: 0 },
  { code: 'VND', symbol: '₫', name: 'Vietnamese Dong', exponent: 0 },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', exponent: 2 },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', exponent: 2 },
  { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', exponent: 2 },
  { code: 'TWD', symbol: 'NT$', name: 'Taiwan Dollar', exponent: 2 },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', exponent: 2 },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', exponent: 2 },
];

const REGION_TO_CURRENCY: Record<string, string> = {
  US: 'USD',
  PH: 'PHP',
  GB: 'GBP',
  UK: 'GBP',
  JP: 'JPY',
  CA: 'CAD',
  AU: 'AUD',
  SG: 'SGD',
  KR: 'KRW',
  IN: 'INR',
  MY: 'MYR',
  TH: 'THB',
  ID: 'IDR',
  VN: 'VND',
  NZ: 'NZD',
  CH: 'CHF',
  HK: 'HKD',
  TW: 'TWD',
  MX: 'MXN',
  BR: 'BRL',
  DE: 'EUR',
  FR: 'EUR',
  ES: 'EUR',
  IT: 'EUR',
  NL: 'EUR',
  BE: 'EUR',
  AT: 'EUR',
  IE: 'EUR',
  PT: 'EUR',
  FI: 'EUR',
  GR: 'EUR',
};

const exponentCache = new Map<string, number>();

export function getCurrencyExponent(currencyCode: string): number {
  const code = currencyCode.toUpperCase();
  const cached = exponentCache.get(code);
  if (cached !== undefined) return cached;

  const known = SUPPORTED_CURRENCIES.find((c) => c.code === code);
  if (known) {
    exponentCache.set(code, known.exponent);
    return known.exponent;
  }

  try {
    const resolved = new Intl.NumberFormat('en', {
      style: 'currency',
      currency: code,
    }).resolvedOptions();
    const exp = resolved.maximumFractionDigits ?? 2;
    exponentCache.set(code, exp);
    return exp;
  } catch {
    return 2;
  }
}

export function getCurrencyInfo(currencyCode: string): CurrencyInfo {
  const code = currencyCode.toUpperCase();
  const known = SUPPORTED_CURRENCIES.find((c) => c.code === code);
  if (known) return known;
  return {
    code,
    symbol: code,
    name: code,
    exponent: getCurrencyExponent(code),
  };
}

export function detectDefaultCurrency(localeOverride?: string): string {
  try {
    const locale =
      localeOverride ||
      (typeof navigator !== 'undefined' ? navigator.language : '') ||
      Intl.DateTimeFormat().resolvedOptions().locale ||
      'en-US';
    const parts = locale.replace('_', '-').split('-');
    // Look for a 2-letter region subtag (e.g. en-PH -> PH, zh-Hant-TW -> TW)
    for (let i = parts.length - 1; i >= 1; i--) {
      const part = parts[i].toUpperCase();
      if (/^[A-Z]{2}$/.test(part) && REGION_TO_CURRENCY[part]) {
        return REGION_TO_CURRENCY[part];
      }
    }
    const lang = parts[0].toLowerCase();
    if (lang === 'ja') return 'JPY';
    if (lang === 'ko') return 'KRW';
    if (lang === 'vi') return 'VND';
    if (lang === 'th') return 'THB';
    if (lang === 'id') return 'IDR';
    if (lang === 'tl' || lang === 'fil') return 'PHP';
  } catch {
    // Fallback below
  }
  return 'USD';
}

function addGrouping(integerDigits: string): string {
  return integerDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Formats integer minor units without ever passing through floating-point arithmetic.
 */
export function formatMinor(
  amountMinor: number,
  currencyCode: string,
  options?: { showSymbol?: boolean; showSign?: boolean }
): string {
  const showSymbol = options?.showSymbol ?? true;
  const showSign = options?.showSign ?? false;
  const safeInt = Math.trunc(Number.isFinite(amountMinor) ? amountMinor : 0);
  const info = getCurrencyInfo(currencyCode);
  const exp = info.exponent;

  const isNegative = safeInt < 0;
  const absInt = Math.abs(safeInt);

  let numberStr: string;
  if (exp === 0) {
    numberStr = addGrouping(String(absInt));
  } else {
    const factor = 10 ** exp;
    const major = Math.floor(absInt / factor);
    const minor = absInt % factor;
    const minorStr = String(minor).padStart(exp, '0');
    numberStr = `${addGrouping(String(major))}.${minorStr}`;
  }

  const sign = isNegative ? '-' : showSign && safeInt > 0 ? '+' : '';
  if (!showSymbol) {
    return `${sign}${numberStr}`;
  }

  // Put a thin space after multi-letter currency codes like CHF or RM
  const spacer = /^[A-Z]{2,}$/i.test(info.symbol) ? ' ' : '';
  return `${sign}${info.symbol}${spacer}${numberStr}`;
}

/**
 * Converts integer minor units to an ungrouped editable numeric string (e.g. 499 -> "4.99", 1200 JPY -> "1200").
 */
export function minorToInputString(amountMinor: number, currencyCode: string): string {
  const safeInt = Math.trunc(Number.isFinite(amountMinor) ? amountMinor : 0);
  if (safeInt === 0) return '';
  const exp = getCurrencyExponent(currencyCode);
  const absInt = Math.abs(safeInt);
  if (exp === 0) {
    return String(absInt);
  }
  const factor = 10 ** exp;
  const major = Math.floor(absInt / factor);
  const minor = absInt % factor;
  return `${major}.${String(minor).padStart(exp, '0')}`;
}

/**
 * Strictly parses a numeric string into integer minor units using string manipulation (zero floats).
 * Handles "45", "45.5", "45.50", "1,250.00", "4,99", "1.250,00".
 * Returns null if the string cannot be parsed as a valid non-negative monetary amount.
 */
export function parseInputToMinor(rawInput: string, currencyCode: string): number | null {
  const cleaned = rawInput.trim().replace(/[^\d.,]/g, '');
  if (!cleaned || !/\d/.test(cleaned)) return null;

  const exp = getCurrencyExponent(currencyCode);
  const lastDot = cleaned.lastIndexOf('.');
  const lastComma = cleaned.lastIndexOf(',');

  let majorPart = '';
  let fracPart = '';

  if (lastDot !== -1 && lastComma !== -1) {
    // Both separators present: the last one is the decimal separator
    const decIndex = Math.max(lastDot, lastComma);
    majorPart = cleaned.slice(0, decIndex).replace(/[.,]/g, '');
    fracPart = cleaned.slice(decIndex + 1).replace(/[.,]/g, '');
  } else if (lastDot !== -1 || lastComma !== -1) {
    const sep = lastDot !== -1 ? '.' : ',';
    const sepIndex = lastDot !== -1 ? lastDot : lastComma;
    const count = cleaned.split(sep).length - 1;
    const after = cleaned.slice(sepIndex + 1);
    const before = cleaned.slice(0, sepIndex);

    if (count > 1) {
      // Multiple of the same separator -> thousands grouping (e.g. 1,250,000)
      majorPart = cleaned.replace(/[.,]/g, '');
      fracPart = '';
    } else if (
      exp > 0 &&
      (after.length <= exp || (sep === '.' && after.length !== 3) || (sep === ',' && after.length === 2))
    ) {
      // Treat as decimal separator (e.g. 4.99, 45.5, 4,99, 12.500? wait: check 3 digits)
      if (sep === ',' && after.length === 3 && before.length >= 1 && before.length <= 3) {
        // e.g. "1,250" -> thousands separator
        majorPart = before + after;
        fracPart = '';
      } else if (sep === '.' && after.length === 3 && before.length >= 1 && before.length <= 3 && !cleaned.startsWith('0.')) {
        // Could be European thousands "1.250" when no decimals, vs "0.125"
        // If currency has 2 decimals, 3 digits after dot without leading zero is ambiguous; treat 1.250 as thousands if >0
        majorPart = before + after;
        fracPart = '';
      } else {
        majorPart = before.replace(/[.,]/g, '');
        fracPart = after.replace(/[.,]/g, '');
      }
    } else if (after.length === 3 && before.length >= 1 && before.length <= 3) {
      // e.g. JPY "1,250" or "1.250"
      majorPart = before + after;
      fracPart = '';
    } else if (exp === 0) {
      majorPart = before.replace(/[.,]/g, '');
      fracPart = '';
    } else {
      majorPart = before.replace(/[.,]/g, '');
      fracPart = after.replace(/[.,]/g, '');
    }
  } else {
    majorPart = cleaned;
    fracPart = '';
  }

  majorPart = majorPart.replace(/^0+(?=\d)/, '') || '0';
  if (!/^\d+$/.test(majorPart)) return null;
  if (majorPart.length > 10) return null; // Guard against barcode-length overflow

  if (exp === 0) {
    const val = Number.parseInt(majorPart, 10);
    return Number.isSafeInteger(val) ? val : null;
  }

  // Round/truncate fractional digits strictly in integer space
  let minorDigits = fracPart.slice(0, exp).padEnd(exp, '0');
  let carry = 0;
  if (fracPart.length > exp) {
    const nextDigit = Number.parseInt(fracPart[exp], 10);
    if (!Number.isNaN(nextDigit) && nextDigit >= 5) {
      carry = 1;
    }
  }

  const factor = 10 ** exp;
  const majorInt = Number.parseInt(majorPart, 10);
  const minorInt = Number.parseInt(minorDigits || '0', 10);
  const total = majorInt * factor + minorInt + carry;
  return Number.isSafeInteger(total) ? total : null;
}

export function computeLineTotalMinor(unitPriceMinor: number, quantity: number): number {
  const safePrice = Math.trunc(unitPriceMinor);
  const safeQty = Math.max(1, Math.trunc(quantity));
  return safePrice * safeQty;
}

export interface CartItemLike {
  unitPriceMinor: number;
  quantity: number;
}

export interface TripTotals {
  totalSpentMinor: number;
  remainingMinor: number;
  itemCount: number;
  lineCount: number;
  isOverBudget: boolean;
}

export function computeTripTotals(budgetMinor: number, items: CartItemLike[]): TripTotals {
  let totalSpentMinor = 0;
  let itemCount = 0;

  for (const item of items) {
    const qty = Math.max(1, Math.trunc(item.quantity));
    totalSpentMinor += computeLineTotalMinor(item.unitPriceMinor, qty);
    itemCount += qty;
  }

  const remainingMinor = Math.trunc(budgetMinor) - totalSpentMinor;
  return {
    totalSpentMinor,
    remainingMinor,
    itemCount,
    lineCount: items.length,
    isOverBudget: remainingMinor < 0,
  };
}
