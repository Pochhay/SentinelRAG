import { describe, expect, it } from 'vitest';
import { isValidLuhn, redactPii } from '@/lib/guardrails/pii';

describe('PII Redaction Guardrail', () => {
  it('validates Luhn checksum accurately', () => {
    expect(isValidLuhn('4532015112830366')).toBe(true);
    expect(isValidLuhn('4532015112830367')).toBe(false);
    expect(isValidLuhn('0000000000000000')).toBe(false);
    expect(isValidLuhn('12345')).toBe(false);
  });

  it('redacts PAN, SSN, email, phone, national ID, and account numbers', () => {
    const input = [
      'Email: alice.morgan@bankcorp.com',
      'Phone: +1-415-555-0142',
      'SSN: 123-45-6789',
      'Card: 4532-0151-1283-0366',
      'Passport: AB1234567',
      'Account: 987654321012',
    ].join(' | ');

    const res = redactPii(input);
    expect(res.totalRedacted).toBe(6);
    expect(res.countsByType.EMAIL).toBe(1);
    expect(res.countsByType.PHONE).toBe(1);
    expect(res.countsByType.SSN).toBe(1);
    expect(res.countsByType.CARD_PAN).toBe(1);
    expect(res.countsByType.NATIONAL_ID).toBe(1);
    expect(res.countsByType.BANK_ACCOUNT).toBe(1);

    // Ensure raw PII never remains in redacted prompt
    expect(res.redactedText).not.toContain('alice.morgan@bankcorp.com');
    expect(res.redactedText).not.toContain('123-45-6789');
    expect(res.redactedText).not.toContain('4532-0151-1283-0366');
    expect(res.redactedText).not.toContain('415-555-0142');
    expect(res.redactedText).not.toContain('AB1234567');
    expect(res.redactedText).not.toContain('987654321012');
    expect(res.redactedText).toContain('[REDACTED_CARD_1]');
    expect(res.redactedText).toContain('[REDACTED_SSN_1]');
    expect(res.redactedText).toContain('[REDACTED_EMAIL_1]');
    expect(res.redactedText).toContain('[REDACTED_PHONE_1]');
  });

  it('does NOT corrupt SOC/firewall IPv4 addresses, timestamps, ports, or byte counts', () => {
    const log =
      '2026-12-31T08:14:02Z prod-bastion sshd[19201]: Failed password for root from 185.220.101.42 port 53214 ssh2\n' +
      'fw-edge kernel: ALLOW OUTBOUND SRC=10.20.4.15 DST=198.51.100.77 PROTO=TCP DPT=4444 BYTES=673185792';
    const res = redactPii(log);
    expect(res.totalRedacted).toBe(0);
    expect(res.redactedText).toBe(log);
  });
});
