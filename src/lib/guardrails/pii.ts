import type { PiiFinding, PiiRedactionResult, PiiType } from '@/lib/types';

function emptyCounts(): Record<PiiType, number> {
  return {
    CARD_PAN: 0,
    SSN: 0,
    NATIONAL_ID: 0,
    BANK_ACCOUNT: 0,
    EMAIL: 0,
    PHONE: 0,
  };
}

/**
 * Luhn checksum validation prevents false-positive redaction of arbitrary
 * IDs, timestamps, byte counts, and invoice numbers.
 */
export function isValidLuhn(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  // Reject trivial repeating digits (e.g. 0000000000000000)
  if (/^(\d)\1+$/.test(digits)) return false;

  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function maskCard(digits: string): string {
  return `****-****-****-${digits.slice(-4)}`;
}

function maskSsn(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return `***-**-${digits.slice(-4)}`;
}

function maskGenericId(raw: string): string {
  const cleaned = raw.trim();
  if (cleaned.length <= 4) return '****';
  return `${'*'.repeat(Math.min(6, cleaned.length - 3))}${cleaned.slice(-3)}`;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***@***';
  const prefix = local.length > 0 ? local[0] : '*';
  return `${prefix}***@${domain}`;
}

function maskPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return `***-***-${digits.slice(-4)}`;
}

interface RawReplacement {
  start: number;
  end: number;
  type: PiiType;
  maskedPreview: string;
}

function overlaps(candidate: { start: number; end: number }, existing: RawReplacement[]): boolean {
  return existing.some((r) => candidate.start < r.end && candidate.end > r.start);
}

/**
 * Deterministic pre-LLM PII redaction engine aligned with COMP-AML-02 §2.1.
 * Strict precedence prevents double-masking and avoids corrupting IPv4 addresses,
 * ports, timestamps, policy IDs, or byte counts in SOC/firewall logs.
 */
export function redactPii(input: string): PiiRedactionResult {
  const startedAt = performance.now();
  const replacements: RawReplacement[] = [];
  const countsByType = emptyCounts();

  // 1. Payment Card PANs (13-19 digits with optional spaces/dashes, Luhn-validated)
  const cardRegex = /\b(?:\d[ -]?){12,18}\d\b/g;
  let match: RegExpExecArray | null;
  while ((match = cardRegex.exec(input)) !== null) {
    const raw = match[0];
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19) continue;
    // Skip timestamp-like strings with too many non-digit separators at edges
    if (!isValidLuhn(digits)) continue;

    const start = match.index;
    const end = start + raw.length;
    if (!overlaps({ start, end }, replacements)) {
      replacements.push({
        start,
        end,
        type: 'CARD_PAN',
        maskedPreview: maskCard(digits),
      });
    }
  }

  // 2. US SSN (strict xxx-xx-xxxx)
  const ssnRegex = /\b\d{3}-\d{2}-\d{4}\b/g;
  while ((match = ssnRegex.exec(input)) !== null) {
    const raw = match[0];
    const start = match.index;
    const end = start + raw.length;
    if (!overlaps({ start, end }, replacements)) {
      replacements.push({
        start,
        end,
        type: 'SSN',
        maskedPreview: maskSsn(raw),
      });
    }
  }

  // 3. Labeled National IDs / Passports / Tax IDs / Driver's Licenses
  const labeledIdRegex =
    /\b(?:National\s*ID|Passport(?:\s*(?:No\.?|Number|#))?|Driver'?s?\s*License|TIN|Tax\s*ID|Gov(?:ernment)?\s*ID)\s*[:#=-]?\s*([A-Z0-9-]{6,18})\b/gi;
  while ((match = labeledIdRegex.exec(input)) !== null) {
    const full = match[0];
    const value = match[1];
    const valueOffset = full.lastIndexOf(value);
    const start = match.index + valueOffset;
    const end = start + value.length;
    if (!overlaps({ start, end }, replacements)) {
      replacements.push({
        start,
        end,
        type: 'NATIONAL_ID',
        maskedPreview: maskGenericId(value),
      });
    }
  }

  // 4. IBAN & labeled Bank Account / Routing Numbers
  const ibanRegex = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g;
  while ((match = ibanRegex.exec(input)) !== null) {
    const raw = match[0];
    const compact = raw.replace(/\s+/g, '');
    if (compact.length < 15 || compact.length > 34) continue;
    const start = match.index;
    const end = start + raw.length;
    if (!overlaps({ start, end }, replacements)) {
      replacements.push({
        start,
        end,
        type: 'BANK_ACCOUNT',
        maskedPreview: maskGenericId(compact),
      });
    }
  }

  const labeledAccountRegex =
    /\b(?:Account|Acct|Routing)(?:\s*(?:No\.?|Number|#))?\s*[:#=-]\s*([A-Z0-9-]{8,24})\b/gi;
  while ((match = labeledAccountRegex.exec(input)) !== null) {
    const full = match[0];
    const value = match[1];
    const valueOffset = full.lastIndexOf(value);
    const start = match.index + valueOffset;
    const end = start + value.length;
    if (!overlaps({ start, end }, replacements)) {
      replacements.push({
        start,
        end,
        type: 'BANK_ACCOUNT',
        maskedPreview: maskGenericId(value),
      });
    }
  }

  // 5. Email addresses
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
  while ((match = emailRegex.exec(input)) !== null) {
    const raw = match[0];
    const start = match.index;
    const end = start + raw.length;
    if (!overlaps({ start, end }, replacements)) {
      replacements.push({
        start,
        end,
        type: 'EMAIL',
        maskedPreview: maskEmail(raw),
      });
    }
  }

  // 6. Phone numbers — carefully exclude IPv4 addresses, ISO dates, and timestamps.
  const phoneRegex =
    /(?<![\w.])(?:\+?\d{1,3}[-.\s])?(?:\(\d{2,4}\)[-.\s]?\d{3,4}[-.\s]?\d{4}|\d{3}[-.\s]\d{3}[-.\s]\d{4}|\+\d{1,3}[-.\s]?\d{7,12})(?![\w.])/g;
  while ((match = phoneRegex.exec(input)) !== null) {
    const raw = match[0].trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) continue;
    // Exclude IPv4-like patterns (x.x.x.x)
    if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(raw)) continue;
    // Exclude ISO date-like patterns
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) continue;

    const leadingTrim = match[0].indexOf(raw);
    const start = match.index + leadingTrim;
    const end = start + raw.length;
    if (!overlaps({ start, end }, replacements)) {
      replacements.push({
        start,
        end,
        type: 'PHONE',
        maskedPreview: maskPhone(raw),
      });
    }
  }

  // Sort left-to-right to assign clean sequential tokens.
  replacements.sort((a, b) => a.start - b.start);

  const findings: PiiFinding[] = [];
  let redactedText = '';
  let cursor = 0;

  for (const rep of replacements) {
    countsByType[rep.type] += 1;
    const tokenLabel =
      rep.type === 'CARD_PAN'
        ? 'CARD'
        : rep.type === 'NATIONAL_ID'
          ? 'ID'
          : rep.type === 'BANK_ACCOUNT'
            ? 'ACCOUNT'
            : rep.type;
    const token = `[REDACTED_${tokenLabel}_${countsByType[rep.type]}]`;

    redactedText += input.slice(cursor, rep.start) + token;
    cursor = rep.end;

    findings.push({
      type: rep.type,
      token,
      maskedPreview: rep.maskedPreview,
      start: rep.start,
      end: rep.end,
    });
  }

  redactedText += input.slice(cursor);

  return {
    redactedText,
    findings,
    countsByType,
    totalRedacted: findings.length,
    latencyMs: Number((performance.now() - startedAt).toFixed(2)),
  };
}
