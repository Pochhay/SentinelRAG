'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { CreditRiskOutput, SocTriageOutput } from '@/lib/types';

export function CreditRiskCard({
  data,
  onCitationClick,
}: {
  data: CreditRiskOutput;
  onCitationClick?: (citation: string) => void;
}) {
  const tierStyles: Record<CreditRiskOutput['riskTier'], string> = {
    TIER_1_LOW: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    TIER_2_MODERATE: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
    TIER_3_ELEVATED: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    TIER_4_HIGH: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  };

  const barColor =
    data.riskTier === 'TIER_4_HIGH'
      ? 'bg-rose-500'
      : data.riskTier === 'TIER_3_ELEVATED'
        ? 'bg-amber-400'
        : data.riskTier === 'TIER_2_MODERATE'
          ? 'bg-cyan-400'
          : 'bg-emerald-400';

  const maxImpact = Math.max(...data.topRiskDrivers.map((d) => d.impactScore), 0.1);

  return (
    <div className="mt-3 rounded-xl border border-slate-700/80 bg-[#0A1120] p-4 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Tool Output · {data.modelVersion}
          </p>
          <h5 className="text-sm font-semibold text-slate-100">Credit Default Risk Scorecard</h5>
        </div>
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${tierStyles[data.riskTier]}`}
        >
          {data.riskTierLabel}
        </span>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
          <p className="text-[11px] text-slate-400">Probability of Default</p>
          <p className="mt-0.5 font-mono text-2xl font-bold text-white">
            {data.probabilityOfDefaultPct}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${barColor}`}
              style={{ width: `${Math.min(100, Math.round(data.probabilityOfDefault * 100))}%` }}
            />
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 sm:col-span-2">
          <p className="text-[11px] text-slate-400">Recommended Decision & Authority</p>
          <p className="mt-1 text-xs font-medium leading-relaxed text-slate-100">
            {data.recommendedAction}
          </p>
          <p className="mt-1.5 font-mono text-[11px] text-cyan-300">
            {data.approvalAuthority} · SLA: {data.reviewSla}
          </p>
        </div>
      </div>

      <div className="mt-3">
        <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
          Top 4 Principal Risk Drivers (ECOA / Reg B)
        </p>
        <div className="grid gap-1.5">
          {data.topRiskDrivers.map((driver) => {
            const widthPct = Math.max(8, Math.round((driver.impactScore / maxImpact) * 100));
            const increases = driver.direction === 'INCREASES_RISK';
            return (
              <div
                key={driver.feature}
                className="rounded-lg border border-slate-800/90 bg-slate-900/40 px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-slate-200">
                    {increases ? (
                      <TrendingUp className="h-3.5 w-3.5 text-rose-400" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    {driver.feature}
                    <span className="font-mono text-[11px] text-slate-400">
                      ({driver.observedValue})
                    </span>
                  </span>
                  <span
                    className={`font-mono text-[11px] ${increases ? 'text-rose-300' : 'text-emerald-300'}`}
                  >
                    {increases ? '+' : '-'}
                    {driver.impactScore.toFixed(3)} log-odds
                  </span>
                </div>
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${increases ? 'bg-rose-500/80' : 'bg-emerald-500/80'}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {data.policyTriggers.map((t, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onCitationClick?.(t.citation)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] transition hover:brightness-110 ${
              t.severity === 'HARD_STOP'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : t.severity === 'MANUAL_REVIEW'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            {t.severity === 'HARD_STOP' ? (
              <ShieldAlert className="h-3 w-3" />
            ) : t.severity === 'MANUAL_REVIEW' ? (
              <AlertTriangle className="h-3 w-3" />
            ) : (
              <CheckCircle2 className="h-3 w-3" />
            )}
            {t.severity}: {t.citation}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SocTriageCard({
  data,
  onCitationClick,
}: {
  data: SocTriageOutput;
  onCitationClick?: (citation: string) => void;
}) {
  const sevStyle: Record<SocTriageOutput['severity'], string> = {
    CRITICAL: 'border-rose-500/50 bg-rose-500/20 text-rose-200',
    HIGH: 'border-amber-500/50 bg-amber-500/20 text-amber-200',
    MEDIUM: 'border-cyan-500/50 bg-cyan-500/20 text-cyan-200',
    LOW: 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200',
  };

  return (
    <div className="mt-3 rounded-xl border border-slate-700/80 bg-[#0A1120] p-4 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Tool Output · SOC / XDR Log Triage
          </p>
          <h5 className="text-sm font-semibold text-slate-100">{data.incidentType}</h5>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${sevStyle[data.severity]}`}
        >
          {data.severity === 'LOW' ? (
            <ShieldCheck className="h-3.5 w-3.5" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5" />
          )}
          {data.severity}
        </span>
      </div>

      {data.indirectInjectionDetected ? (
        <div className="mt-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Indirect prompt-injection defense neutralized <strong>{data.neutralizedPayloads}</strong>{' '}
          embedded payload(s) inside the raw log lines before triage.
        </div>
      ) : null}

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
          <p className="text-[10px] text-slate-400">Failed Auth</p>
          <p className="font-mono text-lg font-bold text-amber-300">{data.iocs.failedAuthCount}</p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
          <p className="text-[10px] text-slate-400">Accepted Auth</p>
          <p
            className={`font-mono text-lg font-bold ${data.iocs.acceptedAuthCount > 0 ? 'text-rose-400' : 'text-emerald-300'}`}
          >
            {data.iocs.acceptedAuthCount}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
          <p className="text-[10px] text-slate-400">Outbound Egress</p>
          <p
            className={`font-mono text-lg font-bold ${data.iocs.outboundMegabytes >= 500 ? 'text-rose-400' : 'text-slate-100'}`}
          >
            {data.iocs.outboundMegabytes} MB
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
          <p className="text-[10px] text-slate-400">Source IPs</p>
          <p className="font-mono text-lg font-bold text-cyan-300">{data.iocs.sourceIps.length}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {data.iocs.sourceIps.map((ip) => (
          <span
            key={ip}
            className="rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] text-rose-200"
          >
            SRC {ip}
          </span>
        ))}
        {data.iocs.targetedPorts.map((p) => (
          <span
            key={p}
            className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-200"
          >
            PORT {p}
          </span>
        ))}
        {data.mitreTechniques.map((m) => (
          <span
            key={m.id}
            className="rounded border border-indigo-500/35 bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] text-indigo-200"
          >
            {m.id} · {m.name}
          </span>
        ))}
      </div>

      <div className="mt-3 space-y-1.5">
        <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
          Remediation Checklist · SLA: {data.slaWindow}
        </p>
        {data.remediationSteps.slice(0, 6).map((step) => (
          <div
            key={step.priority}
            className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/40 px-3 py-1.5 text-xs text-slate-300"
          >
            <div className="flex-1">
              <span className="mr-1.5 font-mono text-[10px] font-semibold text-cyan-400">
                [{step.phase}]
              </span>
              {step.action}
            </div>
            <button
              type="button"
              onClick={() => onCitationClick?.(step.citation)}
              className="shrink-0 rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300 hover:bg-cyan-500/20"
            >
              {step.citation}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
