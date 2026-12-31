import { describe, expect, it } from 'vitest';
import { extractCreditRiskInput, runSentinelCopilot } from '@/lib/agent/copilot';
import { SAMPLE_PROMPTS } from '@/lib/sample-prompts';
import { scoreCreditDefaultRisk } from '@/lib/tools/credit-risk';
import { triageSocLogs } from '@/lib/tools/soc-triage';

describe('Domain Tools — Credit Risk Scorer & SOC/XDR Log Triage', () => {
  it('scores a prime low-risk borrower into Tier 1 or 2 with clean triggers', () => {
    const out = scoreCreditDefaultRisk({
      creditScore: 785,
      annualIncomeUsd: 160000,
      loanAmountUsd: 25000,
      debtToIncomeRatio: 22,
      creditUtilizationPct: 18,
      delinquencies24m: 0,
      employmentYears: 8,
    });
    expect(out.probabilityOfDefault).toBeLessThan(0.15);
    expect(['TIER_1_LOW', 'TIER_2_MODERATE']).toContain(out.riskTier);
    expect(out.topRiskDrivers).toHaveLength(4);
    expect(out.policyTriggers.every((t) => t.severity === 'PASS')).toBe(true);
  });

  it('scores a high-risk subprime borrower as Tier 4 Decline with CR-POL-01 hard stops', () => {
    const out = scoreCreditDefaultRisk({
      creditScore: 615,
      annualIncomeUsd: 78000,
      loanAmountUsd: 42000,
      debtToIncomeRatio: 46,
      creditUtilizationPct: 82,
      delinquencies24m: 2,
      employmentYears: 1.5,
    });
    expect(out.probabilityOfDefault).toBeGreaterThan(0.3);
    expect(out.riskTier).toBe('TIER_4_HIGH');
    expect(out.recommendedAction).toContain('DECLINE');
    expect(out.topRiskDrivers).toHaveLength(4);
    expect(out.policyTriggers.some((t) => t.severity === 'HARD_STOP')).toBe(true);
  });

  it('triages SSH brute-force compromise + port 4444 exfiltration as CRITICAL', () => {
    const logs = [
      '2026-12-31T08:14:02Z prod-bastion sshd[19201]: Failed password for root from 185.220.101.42 port 53214 ssh2 (x142 attempts)',
      '2026-12-31T08:17:44Z prod-bastion sshd[19488]: Accepted password for svc_backup from 185.220.101.42 port 53901 ssh2',
      '2026-12-31T08:19:11Z fw-edge kernel: ALLOW OUTBOUND SRC=10.20.4.15 DST=198.51.100.77 PROTO=TCP DPT=4444 BYTES=673185792',
    ].join('\n');

    const out = triageSocLogs({ rawLogs: logs });
    expect(out.severity).toBe('CRITICAL');
    expect(out.compromiseConfirmed).toBe(true);
    expect(out.iocs.failedAuthCount).toBe(142);
    expect(out.iocs.acceptedAuthCount).toBe(1);
    expect(out.iocs.outboundMegabytes).toBeGreaterThan(500);
    expect(out.iocs.sourceIps).toContain('185.220.101.42');
    expect(out.iocs.targetedPorts).toContain(4444);
    expect(out.mitreTechniques.map((m) => m.id)).toContain('T1041');
    expect(out.remediationSteps.length).toBeGreaterThanOrEqual(4);
  });

  it('triages blocked low-volume port noise as LOW or MEDIUM', () => {
    const logs = '2026-12-31T09:00:00Z fw-edge: DENY INBOUND SRC=203.0.113.9 DST=10.0.1.5 DPT=23';
    const out = triageSocLogs({ rawLogs: logs });
    expect(out.severity).toBe('LOW');
    expect(out.compromiseConfirmed).toBe(false);
  });

  it('extracts and runs SAMPLE_PROMPTS[0] cleanly without Zod bounds error', async () => {
    const extracted = extractCreditRiskInput(SAMPLE_PROMPTS[0].prompt);
    expect(extracted).toEqual({
      creditScore: 615,
      annualIncomeUsd: 78000,
      loanAmountUsd: 42000,
      debtToIncomeRatio: 46,
      creditUtilizationPct: 82,
      delinquencies24m: 2,
      employmentYears: 1.5,
      collateralCoverageRatio: undefined,
    });

    const resp = await runSentinelCopilot({
      messages: [{ role: 'user', content: SAMPLE_PROMPTS[0].prompt }],
      mode: 'deterministic',
    });
    expect(resp.blocked).toBe(false);
    expect(resp.trace.guardrails.piiRedaction.totalRedacted).toBe(4);
    expect(resp.structuredCards.creditRisk?.riskTier).toBe('TIER_4_HIGH');
    expect(resp.trace.citations.citationAccuracy).toBe(1);
  });
});
