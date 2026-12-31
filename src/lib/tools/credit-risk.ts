import { z } from 'zod';
import type { CreditRiskInput, CreditRiskOutput, RiskDriver, RiskTier } from '@/lib/types';

export const creditRiskInputSchema = z.object({
  creditScore: z.number().min(300).max(850).describe('Primary bureau credit score (FICO 300-850)'),
  annualIncomeUsd: z.number().positive().describe('Verified gross annual income in USD'),
  loanAmountUsd: z.number().positive().describe('Requested loan or credit exposure in USD'),
  debtToIncomeRatio: z
    .number()
    .min(0)
    .max(200)
    .describe('Post-origination Debt-to-Income ratio as a percentage (e.g., 46 for 46%) or decimal (0.46)'),
  creditUtilizationPct: z
    .number()
    .min(0)
    .max(150)
    .describe('Revolving credit utilization percentage (0-100)'),
  delinquencies24m: z
    .number()
    .int()
    .min(0)
    .max(20)
    .describe('Count of 60+ days past due delinquency events in trailing 24 months'),
  employmentYears: z
    .number()
    .min(0)
    .max(60)
    .describe('Years of continuous employment or business tenure'),
  loanPurpose: z.string().optional().describe('Purpose of the requested credit facility'),
  collateralCoverageRatio: z
    .number()
    .min(0)
    .max(500)
    .optional()
    .describe('Optional collateral coverage / LTV ratio as a percentage (e.g., 125 for 125%)'),
});

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

function classifyTier(pd: number): { tier: RiskTier; label: string } {
  if (pd < 0.05) return { tier: 'TIER_1_LOW', label: 'Tier 1 — Low Risk (<5% PD)' };
  if (pd < 0.15) return { tier: 'TIER_2_MODERATE', label: 'Tier 2 — Moderate Risk (5%–15% PD)' };
  if (pd <= 0.30) return { tier: 'TIER_3_ELEVATED', label: 'Tier 3 — Elevated Risk (15%–30% PD)' };
  return { tier: 'TIER_4_HIGH', label: 'Tier 4 — High Risk (>30% PD)' };
}

/**
 * Calibrated logistic Probability of Default (PD) scorecard aligned to CR-POL-01.
 * Every feature produces an exact additive log-odds contribution so the top 4
 * risk drivers satisfy ECOA / Reg B adverse-action explainability (CR-POL-01 §5.1).
 */
export function scoreCreditDefaultRisk(rawInput: CreditRiskInput): CreditRiskOutput {
  const input = creditRiskInputSchema.parse(rawInput);

  // Normalize DTI if passed as a decimal (e.g. 0.46 -> 46)
  const dtiPct = input.debtToIncomeRatio > 0 && input.debtToIncomeRatio <= 1
    ? input.debtToIncomeRatio * 100
    : input.debtToIncomeRatio;

  const utilPct = input.creditUtilizationPct > 0 && input.creditUtilizationPct <= 1
    ? input.creditUtilizationPct * 100
    : input.creditUtilizationPct;

  const loanToIncome = input.loanAmountUsd / input.annualIncomeUsd;

  // Baseline log-odds intercept (centered on a prime borrower profile)
  const intercept = -2.35;

  const contributions: Array<RiskDriver & { signedLogOdds: number }> = [
    {
      feature: 'Credit Bureau Score',
      observedValue: `${Math.round(input.creditScore)}`,
      signedLogOdds: (680 - input.creditScore) * 0.016,
      direction: input.creditScore < 680 ? 'INCREASES_RISK' : 'REDUCES_RISK',
      impactScore: 0,
      rationale:
        input.creditScore < 640
          ? 'Subprime score (<640) breaches unsecured underwriting floor [CR-POL-01 §1.1].'
          : input.creditScore < 720
            ? 'Near-prime score (640–719) requires secondary income verification [CR-POL-01 §1.1].'
            : 'Prime bureau score (>=720) lowers expected default frequency [CR-POL-01 §1.1].',
    },
    {
      feature: 'Debt-to-Income (DTI)',
      observedValue: `${dtiPct.toFixed(1)}%`,
      signedLogOdds: (dtiPct - 32) * 0.055,
      direction: dtiPct > 32 ? 'INCREASES_RISK' : 'REDUCES_RISK',
      impactScore: 0,
      rationale:
        dtiPct > 43
          ? 'DTI exceeds 43.0% hard policy decline threshold [CR-POL-01 §2.1].'
          : dtiPct > 36
            ? 'DTI in 36.1%–43.0% band requires Senior Credit Officer exception + 12m reserves [CR-POL-01 §2.1].'
            : 'DTI within standard <=36.0% debt-service limit [CR-POL-01 §2.1].',
    },
    {
      feature: 'Revolving Utilization',
      observedValue: `${utilPct.toFixed(1)}%`,
      signedLogOdds: (utilPct - 40) * 0.024,
      direction: utilPct > 40 ? 'INCREASES_RISK' : 'REDUCES_RISK',
      impactScore: 0,
      rationale:
        utilPct > 75
          ? 'Utilization >75% triggers mandatory manual cash-flow review [CR-POL-01 §4.1].'
          : utilPct <= 30
            ? 'Low revolving utilization reflects healthy liquidity buffer.'
            : 'Moderate revolving credit line usage.',
    },
    {
      feature: '60+ DPD Delinquencies (24m)',
      observedValue: `${input.delinquencies24m}`,
      signedLogOdds: input.delinquencies24m * 0.72 - 0.12,
      direction: input.delinquencies24m > 0 ? 'INCREASES_RISK' : 'REDUCES_RISK',
      impactScore: 0,
      rationale:
        input.delinquencies24m >= 2
          ? '>=2 60+ DPD events trigger mandatory decline with 12-month cooling-off [CR-POL-01 §4.1].'
          : input.delinquencies24m === 1
            ? 'Single recent delinquency requires documented remediation note [CR-POL-01 §4.1].'
            : 'Clean 24-month payment history with zero serious delinquencies.',
    },
    {
      feature: 'Loan-to-Income Ratio',
      observedValue: `${(loanToIncome * 100).toFixed(1)}% ($${input.loanAmountUsd.toLocaleString()} / $${input.annualIncomeUsd.toLocaleString()})`,
      signedLogOdds: (loanToIncome - 0.35) * 1.15,
      direction: loanToIncome > 0.35 ? 'INCREASES_RISK' : 'REDUCES_RISK',
      impactScore: 0,
      rationale:
        loanToIncome > 0.5
          ? 'Requested exposure exceeds 50% of annual gross income, amplifying repayment strain.'
          : 'Requested loan size is proportional to verified annual income.',
    },
    {
      feature: 'Employment Tenure',
      observedValue: `${input.employmentYears.toFixed(1)} yrs`,
      signedLogOdds: (3.0 - Math.min(12, input.employmentYears)) * 0.08,
      direction: input.employmentYears < 3 ? 'INCREASES_RISK' : 'REDUCES_RISK',
      impactScore: 0,
      rationale:
        input.employmentYears < 2
          ? 'Short employment tenure increases income-interruption sensitivity.'
          : 'Stable employment history mitigates cash-flow volatility.',
    },
  ];

  // Optional collateral coverage mitigation
  if (typeof input.collateralCoverageRatio === 'number' && input.collateralCoverageRatio > 0) {
    const collMitigation = input.collateralCoverageRatio >= 125 ? -0.65 : -0.25;
    contributions.push({
      feature: 'Collateral Coverage (LTV)',
      observedValue: `${input.collateralCoverageRatio.toFixed(0)}%`,
      signedLogOdds: collMitigation,
      direction: 'REDUCES_RISK',
      impactScore: 0,
      rationale:
        input.collateralCoverageRatio >= 125
          ? 'Meets >=125% LTV collateral exception requirement for subprime review [CR-POL-01 §1.1].'
          : 'Partial collateral posted below 125% LTV threshold [CR-POL-01 §1.1].',
    });
  }

  let logOdds = intercept;
  for (const c of contributions) {
    logOdds += c.signedLogOdds;
    c.impactScore = Number(Math.abs(c.signedLogOdds).toFixed(3));
  }

  const probabilityOfDefault = Number(Math.max(0.005, Math.min(0.98, sigmoid(logOdds))).toFixed(4));
  const probabilityOfDefaultPct = `${(probabilityOfDefault * 100).toFixed(1)}%`;
  const { tier: riskTier, label: riskTierLabel } = classifyTier(probabilityOfDefault);

  // Policy triggers aligned to CR-POL-01
  const policyTriggers: CreditRiskOutput['policyTriggers'] = [];
  const hasAdequateCollateral = (input.collateralCoverageRatio ?? 0) >= 125;

  if (input.creditScore < 640 && !hasAdequateCollateral) {
    policyTriggers.push({
      citation: '[CR-POL-01 §1.1]',
      severity: 'HARD_STOP',
      rule: `Subprime bureau score (${input.creditScore} < 640) without >=125% LTV collateral.`,
    });
  } else if (input.creditScore < 720) {
    policyTriggers.push({
      citation: '[CR-POL-01 §1.1]',
      severity: 'MANUAL_REVIEW',
      rule: `Bureau score (${input.creditScore}) requires secondary verification / collateral review.`,
    });
  } else {
    policyTriggers.push({
      citation: '[CR-POL-01 §1.1]',
      severity: 'PASS',
      rule: `Prime bureau score (${input.creditScore} >= 720).`,
    });
  }

  if (dtiPct > 43) {
    policyTriggers.push({
      citation: '[CR-POL-01 §2.1]',
      severity: 'HARD_STOP',
      rule: `DTI (${dtiPct.toFixed(1)}%) exceeds 43.0% hard policy decline limit.`,
    });
  } else if (dtiPct > 36) {
    policyTriggers.push({
      citation: '[CR-POL-01 §2.1]',
      severity: 'MANUAL_REVIEW',
      rule: `DTI (${dtiPct.toFixed(1)}%) requires Senior Credit Officer exception + 12m liquid reserves.`,
    });
  } else {
    policyTriggers.push({
      citation: '[CR-POL-01 §2.1]',
      severity: 'PASS',
      rule: `DTI (${dtiPct.toFixed(1)}%) within <=36.0% standard limit.`,
    });
  }

  if (utilPct > 75) {
    policyTriggers.push({
      citation: '[CR-POL-01 §4.1]',
      severity: 'MANUAL_REVIEW',
      rule: `Revolving utilization (${utilPct.toFixed(1)}%) exceeds 75.0% manual review trigger.`,
    });
  }

  if (input.delinquencies24m >= 2) {
    policyTriggers.push({
      citation: '[CR-POL-01 §4.1]',
      severity: 'HARD_STOP',
      rule: `${input.delinquencies24m} events of 60+ DPD in 24m triggers mandatory decline & 12-month cooling-off.`,
    });
  } else if (input.delinquencies24m === 1) {
    policyTriggers.push({
      citation: '[CR-POL-01 §4.1]',
      severity: 'MANUAL_REVIEW',
      rule: '1 recent delinquency requires documented remediation note.',
    });
  }

  const hasHardStop = policyTriggers.some((t) => t.severity === 'HARD_STOP');
  const hasManualReview = policyTriggers.some((t) => t.severity === 'MANUAL_REVIEW');

  // Approval authority matrix aligned to CR-POL-01 §4.2
  let approvalAuthority = 'Automated Underwriting (Straight-Through)';
  let reviewSla = 'Instant (<1h)';
  if (hasHardStop || riskTier === 'TIER_4_HIGH') {
    approvalAuthority = 'Chief Credit Risk Committee (Waiver Only — Standard Decline)';
    reviewSla = '5 business days (if escalated)';
  } else if (input.loanAmountUsd > 250000 || riskTier === 'TIER_3_ELEVATED') {
    approvalAuthority = 'Chief Credit Risk Committee';
    reviewSla = '5 business days';
  } else if (input.loanAmountUsd > 50000 || hasManualReview) {
    approvalAuthority = 'Regional Credit Officer';
    reviewSla = '48 hours';
  } else if (riskTier === 'TIER_2_MODERATE') {
    approvalAuthority = 'Relationship Manager (Risk-Based Pricing)';
    reviewSla = '24 hours';
  }

  let recommendedAction: string;
  if (hasHardStop || riskTier === 'TIER_4_HIGH') {
    recommendedAction = 'DECLINE — Issue ECOA / Reg B Adverse Action Notice within 30 calendar days citing top 4 drivers.';
  } else if (riskTier === 'TIER_3_ELEVATED' || hasManualReview) {
    recommendedAction = 'MANUAL UNDERWRITING — Hold for Senior/Regional Credit Officer review with collateral or reserve proof.';
  } else if (riskTier === 'TIER_2_MODERATE') {
    recommendedAction = 'APPROVE WITH CONDITIONS — Standard approval with risk-based pricing spread adjustment.';
  } else {
    recommendedAction = 'APPROVE — Eligible for straight-through automated underwriting at preferred base spread.';
  }

  // Top 4 risk drivers sorted by absolute impact magnitude (CR-POL-01 §5.1)
  const topRiskDrivers: RiskDriver[] = contributions
    .sort((a, b) => b.impactScore - a.impactScore)
    .slice(0, 4)
    .map(({ signedLogOdds: _drop, ...rest }) => rest);

  return {
    modelVersion: 'sentinel-pd-scorecard-v2.1',
    probabilityOfDefault,
    probabilityOfDefaultPct,
    riskTier,
    riskTierLabel,
    recommendedAction,
    approvalAuthority,
    reviewSla,
    policyTriggers,
    topRiskDrivers,
    summary: `PD=${probabilityOfDefaultPct} (${riskTierLabel}). Action: ${recommendedAction}`,
  };
}
