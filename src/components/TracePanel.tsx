'use client';

import React, { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  Database,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import type { SentinelTrace } from '@/lib/types';

interface TracePanelProps {
  trace: SentinelTrace | null;
  highlightedCitation: string | null;
  onSelectCitation?: (citation: string | null) => void;
  providerLabel?: string;
  modelLabel?: string;
}

const READINESS_ITEMS = [
  {
    icon: Lock,
    title: 'Pre-LLM Guardrails',
    detail: 'Luhn PAN, SSN, ID, account, email & phone masking + injection block',
    accent: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
  },
  {
    icon: Database,
    title: 'Hybrid RAG Engine',
    detail: 'Okapi BM25 + 128-dim dense cosine + RRF (k=60) + cross-feature reranker',
    accent: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
  },
  {
    icon: Wrench,
    title: '3 Typed Agent Tools',
    detail: 'policy_rag_search · credit_default_risk_score · soc_xdr_log_triage',
    accent: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
  },
  {
    icon: Cpu,
    title: 'Model-Agnostic Runtime',
    detail: 'Automatic multi-model failover · 1-env-var Ollama / vLLM cutover',
    accent: 'text-indigo-400 border-indigo-500/30 bg-indigo-500/10',
  },
] as const;

export function TracePanel({
  trace,
  highlightedCitation,
  onSelectCitation,
  providerLabel,
  modelLabel,
}: TracePanelProps) {
  const [showRedactedPrompt, setShowRedactedPrompt] = useState(false);
  const [expandedTool, setExpandedTool] = useState<string | null>(null);
  const [copiedAudit, setCopiedAudit] = useState(false);

  useEffect(() => {
    if (!highlightedCitation || !trace) return;
    const el = document.getElementById(`chunk-${highlightedCitation.replace(/[^a-zA-Z0-9]/g, '-')}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedCitation, trace]);

  async function handleCopyAudit() {
    if (!trace) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(trace, null, 2));
      setCopiedAudit(true);
      window.setTimeout(() => setCopiedAudit(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }

  if (!trace) {
    return (
      <div className="flex h-full flex-col justify-between gap-4 rounded-2xl border border-slate-800/90 bg-[#0B1221]/85 p-5">
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10">
                <Activity className="h-4.5 w-4.5 text-cyan-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Live Trace &amp; Citations Panel
                </h3>
                <p className="text-[11px] text-slate-400">
                  Pipeline telemetry ready for inspection
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              READY
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            {READINESS_ITEMS.map(({ icon: Icon, title, detail, accent }) => (
              <div
                key={title}
                className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-[#0D1526] p-3"
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${accent}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-100">{title}</p>
                    <span className="font-mono text-[9px] uppercase tracking-wider text-emerald-400">
                      Active
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3 text-[11px] leading-relaxed text-slate-400">
          {providerLabel && modelLabel ? (
            <p className="mb-1 font-mono text-[10px] text-slate-300">
              Active target: <span className="text-cyan-300">{providerLabel}</span> / {modelLabel}
            </p>
          ) : null}
          Run any sample prompt or ask a policy question to inspect masked PII tokens, injection
          scores, tool payloads, BM25/Dense/Rerank scores, and an exportable SR 11-7 audit JSON.
        </div>
      </div>
    );
  }

  const totalMs = Math.max(trace.latency.totalMs, 1);
  const segments = [
    { label: 'Guardrails', ms: trace.latency.guardrailsMs, color: 'bg-emerald-400' },
    { label: 'Retrieval', ms: trace.latency.retrievalMs, color: 'bg-cyan-400' },
    { label: 'Tools', ms: trace.latency.toolsMs, color: 'bg-amber-400' },
    { label: 'Synthesis', ms: trace.latency.synthesisMs, color: 'bg-indigo-400' },
  ];

  const modeBadge =
    trace.llm.mode === 'live'
      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
      : trace.llm.mode === 'blocked'
        ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
        : 'border-amber-500/40 bg-amber-500/15 text-amber-300';

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto pr-1">
      {/* 1. Latency & Runtime Card */}
      <section className="rounded-xl border border-slate-800 bg-[#0D1526] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-cyan-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Latency &amp; Runtime Trace
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyAudit}
              title="Copy sanitized SR 11-7 audit trace JSON"
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-300 transition hover:border-cyan-500/50 hover:text-cyan-200"
            >
              {copiedAudit ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy Audit JSON
                </>
              )}
            </button>
            <span className="font-mono text-xs font-bold text-cyan-300">
              {trace.latency.totalMs >= 1000
                ? `${(trace.latency.totalMs / 1000).toFixed(2)} s`
                : `${trace.latency.totalMs.toFixed(1)} ms`}
            </span>
          </div>
        </div>

        {/* Waterfall bar */}
        <div className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
          {segments.map((seg) => {
            const pct = seg.ms > 0 ? Math.max(2, (seg.ms / totalMs) * 100) : 0;
            return (
              <div
                key={seg.label}
                className={`${seg.color} h-full transition-all`}
                style={{ width: `${pct}%` }}
                title={`${seg.label}: ${seg.ms.toFixed(2)} ms`}
              />
            );
          })}
        </div>

        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {segments.map((seg) => (
            <div key={seg.label} className="rounded-md bg-slate-900/70 px-2 py-1">
              <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                <span className={`h-1.5 w-1.5 rounded-full ${seg.color}`} />
                {seg.label}
              </div>
              <p className="font-mono text-[11px] font-medium text-slate-200">
                {seg.ms.toFixed(1)} ms
              </p>
            </div>
          ))}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-[11px]">
          <div className="flex min-w-0 items-center gap-1.5 text-slate-300">
            <Cpu className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
            <span className="font-mono">{trace.llm.provider}</span>
            <span className="text-slate-600">/</span>
            <span className="truncate font-mono text-slate-400">{trace.llm.model}</span>
          </div>
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${modeBadge}`}
          >
            {trace.llm.mode.toUpperCase()}
          </span>
        </div>

        {trace.llm.fallbackUsed && trace.llm.fallbackReason ? (
          <p className="mt-1.5 rounded border border-amber-500/25 bg-amber-500/5 px-2 py-1 font-mono text-[10px] text-amber-200/90">
            Grounded fallback active: {trace.llm.fallbackReason}
          </p>
        ) : null}

        {typeof trace.llm.promptTokens === 'number' ? (
          <div className="mt-1.5 flex gap-3 font-mono text-[10px] text-slate-400">
            <span>Input tokens: {trace.llm.promptTokens.toLocaleString()}</span>
            <span>Output tokens: {(trace.llm.completionTokens ?? 0).toLocaleString()}</span>
          </div>
        ) : null}
      </section>

      {/* 2. Privacy & Safety Guardrails Card */}
      <section className="rounded-xl border border-slate-800 bg-[#0D1526] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-emerald-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Privacy &amp; Safety Guardrails
            </h3>
          </div>
          <span className="font-mono text-[10px] text-slate-400">{trace.requestId}</span>
        </div>

        {/* Injection verdict */}
        <div
          className={`mt-2.5 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
            trace.guardrails.promptInjection.blocked
              ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
              : trace.guardrails.promptInjection.indirectLogInjectionDetected
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          <span className="flex items-center gap-1.5 font-medium">
            {trace.guardrails.promptInjection.blocked ? (
              <ShieldAlert className="h-4 w-4 text-rose-400" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            )}
            {trace.guardrails.promptInjection.blocked
              ? 'Prompt Injection BLOCKED (SEC-GUARD-BLOCK)'
              : trace.guardrails.promptInjection.indirectLogInjectionDetected
                ? 'Indirect Log Injection Neutralized'
                : 'Prompt Injection Scan: Clean'}
          </span>
          <span className="font-mono text-[11px]">
            risk {(trace.guardrails.promptInjection.riskScore * 100).toFixed(0)}%
          </span>
        </div>

        {trace.guardrails.promptInjection.matches.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {trace.guardrails.promptInjection.matches.map((m, i) => (
              <span
                key={i}
                className="rounded border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] text-rose-200"
              >
                {m.category}: {m.rule}
              </span>
            ))}
          </div>
        ) : null}

        {/* PII Redaction Manifest */}
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              PII Redaction Manifest ({trace.guardrails.piiRedaction.totalRedacted} masked)
            </span>
            <button
              type="button"
              onClick={() => setShowRedactedPrompt((v) => !v)}
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 transition hover:border-cyan-500/50 hover:text-cyan-200"
            >
              {showRedactedPrompt ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              {showRedactedPrompt ? 'Hide Prompt' : 'View Redacted Prompt'}
            </button>
          </div>

          {trace.guardrails.piiRedaction.findings.length > 0 ? (
            <div className="mt-2 overflow-hidden rounded-lg border border-slate-800">
              <table className="w-full text-left font-mono text-[10px]">
                <thead className="bg-slate-900/90 text-slate-400">
                  <tr>
                    <th className="px-2.5 py-1.5 font-medium">Type</th>
                    <th className="px-2.5 py-1.5 font-medium">Token</th>
                    <th className="px-2.5 py-1.5 font-medium">Masked Preview</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-slate-950/40 text-slate-200">
                  {trace.guardrails.piiRedaction.findings.map((f, i) => (
                    <tr key={i}>
                      <td className="px-2.5 py-1.5 text-emerald-300">{f.type}</td>
                      <td className="px-2.5 py-1.5 text-cyan-300">{f.token}</td>
                      <td className="px-2.5 py-1.5 text-slate-400">{f.maskedPreview}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] text-slate-500">
              Zero PII entities (PAN, SSN, ID, email, phone, account) detected in input.
            </p>
          )}

          {showRedactedPrompt ? (
            <pre className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-950 p-2.5 font-mono text-[10px] leading-relaxed text-emerald-200/90">
              {trace.guardrails.redactedPromptSentToLlm}
            </pre>
          ) : null}
        </div>
      </section>

      {/* 3. Tool Calls Card */}
      <section className="rounded-xl border border-slate-800 bg-[#0D1526] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-amber-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Agent Tool Calls ({trace.toolCalls.length})
            </h3>
          </div>
          <span className="font-mono text-[10px] text-slate-400">
            Citation accuracy: {(trace.citations.citationAccuracy * 100).toFixed(0)}%
          </span>
        </div>

        {trace.toolCalls.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            {trace.guardrails.promptInjection.blocked
              ? 'No tools executed (intercepted pre-inference by SEC-GUARD-BLOCK).'
              : 'No tools required (model answered or declined out-of-scope query directly).'}
          </p>
        ) : (
          <div className="mt-2.5 space-y-2">
            {trace.toolCalls.map((tc) => {
              const isOpen = expandedTool === tc.id;
              return (
                <div
                  key={tc.id}
                  className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900/50"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedTool(isOpen ? null : tc.id)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:bg-slate-800/60"
                  >
                    <div className="flex items-center gap-2">
                      {isOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      <span className="font-mono text-[11px] font-semibold text-amber-300">
                        {tc.toolName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-slate-400">
                        {tc.durationMs.toFixed(1)} ms
                      </span>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    </div>
                  </button>
                  <div className="border-t border-slate-800/80 px-3 py-1.5 text-[11px] text-slate-300">
                    {tc.outputSummary}
                  </div>
                  {isOpen ? (
                    <pre className="max-h-40 overflow-y-auto border-t border-slate-800 bg-slate-950 p-2.5 font-mono text-[10px] text-slate-300">
                      {JSON.stringify(tc.input, null, 2)}
                    </pre>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Retrieved & Reranked Chunks (Citations) */}
      <section className="rounded-xl border border-slate-800 bg-[#0D1526] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-cyan-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Retrieved Chunks ({trace.retrieval.chunks.length})
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            {highlightedCitation ? (
              <button
                type="button"
                onClick={() => onSelectCitation?.(null)}
                className="inline-flex items-center gap-1 rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] text-cyan-200 hover:bg-cyan-500/25"
                title="Clear citation focus"
              >
                Focused: {highlightedCitation}
                <X className="h-2.5 w-2.5" />
              </button>
            ) : null}
            <span
              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                trace.retrieval.grounded
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
              }`}
            >
              {trace.retrieval.invoked
                ? `${trace.retrieval.grounded ? 'GROUNDED' : 'UNGROUNDED'} · ${(trace.retrieval.confidence * 100).toFixed(0)}%`
                : 'NOT INVOKED'}
            </span>
          </div>
        </div>

        {trace.retrieval.chunks.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            No knowledge-base chunks retrieved for this request.
          </p>
        ) : (
          <div className="mt-2.5 space-y-2">
            {trace.retrieval.chunks.map((chunk) => {
              const isHighlighted = highlightedCitation === chunk.citation;
              const safeId = `chunk-${chunk.citation.replace(/[^a-zA-Z0-9]/g, '-')}`;
              return (
                <article
                  id={safeId}
                  key={chunk.id}
                  onClick={() => onSelectCitation?.(isHighlighted ? null : chunk.citation)}
                  className={`cursor-pointer rounded-lg border p-3 transition ${
                    isHighlighted
                      ? 'border-cyan-400 bg-cyan-500/10 shadow-md shadow-cyan-500/10'
                      : chunk.cited
                        ? 'border-cyan-500/35 bg-slate-900/70 hover:border-cyan-500/60'
                        : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded border border-cyan-500/35 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-200">
                        {chunk.citation}
                      </span>
                      {chunk.cited ? (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-emerald-300">
                          Cited
                        </span>
                      ) : null}
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] uppercase text-slate-400">
                        {chunk.domain}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-slate-200">
                      Rerank {chunk.rerankScore.toFixed(3)}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs font-medium text-slate-100">{chunk.sectionTitle}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{chunk.content}</p>

                  <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px] text-slate-400">
                    <span className="rounded bg-slate-950 px-1.5 py-0.5">
                      BM25: {chunk.bm25Score.toFixed(2)}
                      {chunk.bm25Rank ? ` (#${chunk.bm25Rank})` : ''}
                    </span>
                    <span className="rounded bg-slate-950 px-1.5 py-0.5">
                      Dense: {chunk.denseScore.toFixed(3)}
                      {chunk.denseRank ? ` (#${chunk.denseRank})` : ''}
                    </span>
                    <span className="rounded bg-slate-950 px-1.5 py-0.5">
                      RRF: {chunk.rrfScore.toFixed(4)}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
