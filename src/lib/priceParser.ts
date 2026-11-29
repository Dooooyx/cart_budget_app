import { formatMinor, getCurrencyExponent } from './money';

export interface OcrToken {
  text: string;
  /** Pixel height of the recognized text bounding box, if available */
  bboxHeight?: number;
  /** Recognition confidence 0..100, if available */
  confidence?: number;
}

export interface PriceCandidate {
  minorValue: number;
  rawText: string;
  formatted: string;
  score: number;
  hasCurrencySymbol: boolean;
  isUnitPriceContext: boolean;
}

const CURRENCY_PREFIX_RE = /^(?:₱|PHP|Php|P|\$|US\$|CA\$|A\$|S\$|€|£|¥|₩|₹|RM|฿|Rp|₫|CHF)\s*/i;
const CURRENCY_SUFFIX_RE = /\s*(?:€|£|¥|₱|PHP|USD|EUR|GBP|JPY)$/i;
const UNIT_MEASURE_AFTER_RE = /^\s*(?:%|\/?\s*(?:kg|g|gr|gm|mg|ml|cl|dl|l|ltr|oz|lb|lbs|fl\.?\s*oz|pc|pcs|pack|pk|ct|count|ea|each|cal|kcal|cm|mm|m|in)\b)/i;
const UNIT_CONTEXT_BEFORE_RE = /(?:per|\/|unit\s*price|price\s*per|@)\s*$/i;
const OLD_PRICE_CONTEXT_RE = /(?:was|reg\.?|regular|save|off|orig\.?|compare\s*at)\s*$/i;
const DATE_CONTEXT_RE = /^\s*(?:\/|-)\s*\d{1,4}\b/;

/**
 * Parses a single numeric token (without surrounding currency symbols) into integer minor units.
 */
function parseNumericTokenToMinor(numToken: string, currencyCode: string): {
  minorValue: number;
  hasExplicitDecimals: boolean;
} | null {
  const token = numToken.trim();
  if (!token) return null;

  const exp = getCurrencyExponent(currencyCode);

  // Reject barcode-length contiguous digits (7+ digits with no separators)
  if (/^\d{7,}$/.test(token)) return null;

  // Reject leading zero multi-digit integers like "0045" or "012" (SKU/code)
  if (/^0\d+$/.test(token)) return null;

  const lastDot = token.lastIndexOf('.');
  const lastComma = token.lastIndexOf(',');

  let majorStr = '';
  let fracStr = '';
  let hasExplicitDecimals = false;

  if (lastDot !== -1 && lastComma !== -1) {
    // Both separators present: last one is decimal (e.g. 1,250.00 or 1.250,00)
    const decIdx = Math.max(lastDot, lastComma);
    const before = token.slice(0, decIdx);
    const after = token.slice(decIdx + 1);
    if (!/^\d{1,2}$/.test(after)) return null;
    majorStr = before.replace(/[.,]/g, '');
    fracStr = after;
    hasExplicitDecimals = true;
  } else if (lastDot !== -1 || lastComma !== -1) {
    const sep = lastDot !== -1 ? '.' : ',';
    const parts = token.split(sep);
    if (parts.length > 2) {
      // Multiple separators: valid only as thousands grouping (e.g. 1,250,000)
      if (parts.slice(1).every((p) => p.length === 3)) {
        majorStr = parts.join('');
        fracStr = '';
      } else {
        return null;
      }
    } else {
      const [before, after] = parts;
      if (!before || !after) return null;
      if (after.length === 2) {
        // 45.00, 4.99, 12,50, 4,99 -> decimal!
        majorStr = before;
        fracStr = after;
        hasExplicitDecimals = true;
      } else if (after.length === 3 && before.length >= 1 && before.length <= 3 && !/^0$/.test(before)) {
        // 1,250 or 1.250 -> thousands separator
        majorStr = before + after;
        fracStr = '';
      } else if (after.length === 1 && sep === '.') {
        // 45.5 -> decimal
        majorStr = before;
        fracStr = after;
        hasExplicitDecimals = true;
      } else {
        return null;
      }
    }
  } else {
    // Plain integer: 45, 198, 1250
    majorStr = token;
    fracStr = '';
  }

  if (!/^\d+$/.test(majorStr)) return null;
  if (majorStr.length > 6) return null; // > 999,999 is almost certainly not a single grocery item

  const majorInt = Number.parseInt(majorStr, 10);
  if (!Number.isSafeInteger(majorInt)) return null;

  let minorValue: number;
  if (exp === 0) {
    minorValue = majorInt;
  } else {
    const factor = 10 ** exp;
    const paddedFrac = fracStr.slice(0, exp).padEnd(exp, '0');
    const minorInt = Number.parseInt(paddedFrac || '0', 10);
    minorValue = majorInt * factor + minorInt;
  }

  if (minorValue <= 0) return null;
  return { minorValue, hasExplicitDecimals };
}

/**
 * Matches price-like tokens inside a line of OCR text, capturing optional currency prefix/suffix
 * and surrounding context so non-prices can be down-ranked or excluded.
 */
const CANDIDATE_REGEX =
  /(?:^|[^\dA-Za-z])((?:₱|PHP|Php|P(?=\s*\d)|US\$|CA\$|A\$|S\$|\$|€|£|¥|₩|₹|RM|฿|Rp|₫|CHF)?\s*(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!\d)\s*(?:€|£|¥|₱)?)/g;

function extractCandidatesFromText(
  text: string,
  currencyCode: string,
  bboxHeight?: number,
  confidence?: number
): PriceCandidate[] {
  const results: PriceCandidate[] = [];
  if (!text) return results;

  // Normalize common OCR confusions near digits (e.g. 'O' in "$4.OO" -> "$4.00", 'l' in "1.99")
  const normalized = text
    .replace(/(\d[.,])O{1,2}\b/g, (_, p) => `${p}${'0'.repeat(2)}`)
    .replace(/\b(\d)[oO](\d)\b/g, '$10$2')
    .replace(/\u00A0/g, ' ');

  const matches = normalized.matchAll(CANDIDATE_REGEX);
  for (const match of matches) {
    const fullMatch = match[0];
    const tokenRaw = match[1]?.trim();
    if (!tokenRaw) continue;

    const matchStart = (match.index ?? 0) + (fullMatch.length - match[1].length);
    const matchEnd = matchStart + match[1].length;

    const beforeCtx = normalized.slice(Math.max(0, matchStart - 18), matchStart);
    const afterCtx = normalized.slice(matchEnd, Math.min(normalized.length, matchEnd + 16));

    // Skip dates like 11/28 or 2026-11
    if (DATE_CONTEXT_RE.test(afterCtx) || /\d\s*\/\s*$/.test(beforeCtx)) {
      continue;
    }

    // Check currency symbols
    const hasPrefixSymbol = CURRENCY_PREFIX_RE.test(tokenRaw);
    const hasSuffixSymbol = CURRENCY_SUFFIX_RE.test(tokenRaw);
    const hasCurrencySymbol = hasPrefixSymbol || hasSuffixSymbol;

    const numericOnly = tokenRaw
      .replace(CURRENCY_PREFIX_RE, '')
      .replace(CURRENCY_SUFFIX_RE, '')
      .trim();

    // If preceded immediately by a letter that isn't a currency prefix (e.g. "SKU45", "A12"), skip
    if (!hasPrefixSymbol && /[A-Za-z]$/.test(beforeCtx)) {
      continue;
    }

    // Check for immediate weight/volume/percent unit after the number (e.g. "500g", "1.5L", "20%")
    const isMeasurement = UNIT_MEASURE_AFTER_RE.test(afterCtx);
    const isPerUnit =
      UNIT_CONTEXT_BEFORE_RE.test(beforeCtx) ||
      /^\s*(?:\/|per\s+)(?:kg|100g|g|lb|oz|l|ml|ea|each|pc|unit)/i.test(afterCtx);
    const isOldPrice = OLD_PRICE_CONTEXT_RE.test(beforeCtx);

    // Pure measurements with no currency symbol (e.g., "500g", "250ml", "20%") are not prices
    if (isMeasurement && !hasCurrencySymbol) {
      continue;
    }

    const parsed = parseNumericTokenToMinor(numericOnly, currencyCode);
    if (!parsed) continue;

    const exp = getCurrencyExponent(currencyCode);

    // Compute ranking score
    let score = 50;

    // 1. Visual prominence (bounding box height from Tesseract)
    if (bboxHeight && bboxHeight > 0) {
      score += Math.min(45, bboxHeight * 0.45);
    }

    // 2. Explicit currency symbol is a strong price signal
    if (hasCurrencySymbol) {
      score += 28;
    }

    // 3. Two-decimal format (e.g. 4.99, 45.50, 12,50) for decimal currencies
    if (exp > 0 && parsed.hasExplicitDecimals) {
      score += 22;
    }

    // 4. Confidence nudge
    if (confidence !== undefined && confidence >= 0) {
      score += (confidence - 50) * 0.1;
    }

    // 5. Down-rank unit prices ("$0.89/100g", "per kg") when a main price exists
    if (isPerUnit) {
      score -= 32;
    }

    // 6. Down-rank crossed-out / "Was" / "Save" prices
    if (isOldPrice) {
      score -= 22;
    }

    // 7. Tiny plain integers like "1" or "2" without decimals or symbol are often pack counts
    if (!hasCurrencySymbol && !parsed.hasExplicitDecimals) {
      const majorVal = exp > 0 ? parsed.minorValue / 10 ** exp : parsed.minorValue;
      if (majorVal < 10) {
        score -= 18;
      }
    }

    results.push({
      minorValue: parsed.minorValue,
      rawText: tokenRaw,
      formatted: formatMinor(parsed.minorValue, currencyCode),
      score: Math.round(score * 10) / 10,
      hasCurrencySymbol,
      isUnitPriceContext: isPerUnit,
    });
  }

  return results;
}

/**
 * Extracts, scores, ranks, and deduplicates price candidates from OCR lines/tokens or plain text.
 */
export function parsePriceCandidates(
  input: string | OcrToken[],
  currencyCode: string
): PriceCandidate[] {
  const tokens: OcrToken[] =
    typeof input === 'string'
      ? input
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((text) => ({ text }))
      : input;

  const allCandidates: PriceCandidate[] = [];
  for (const token of tokens) {
    const extracted = extractCandidatesFromText(
      token.text,
      currencyCode,
      token.bboxHeight,
      token.confidence
    );
    allCandidates.push(...extracted);
  }

  // Deduplicate by minorValue, keeping the highest-scoring occurrence
  const bestByValue = new Map<number, PriceCandidate>();
  for (const cand of allCandidates) {
    const existing = bestByValue.get(cand.minorValue);
    if (!existing || cand.score > existing.score) {
      bestByValue.set(cand.minorValue, cand);
    }
  }

  return Array.from(bestByValue.values())
    .sort((a, b) => b.score - a.score || b.minorValue - a.minorValue)
    .slice(0, 6);
}
