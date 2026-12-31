'use client';

import React, { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { SentinelTrace } from '@/lib/types';

interface TracePanelProps {
  trace: SentinelTrace | null;
  highlightedCitation: string | null;
  onSelectCitation?: (citation: string | null) => void;
}

export function TracePanel({ trace, highlightedCitation, onSelectCitation }: TracePanelProps) {
  const [showRedactedPrompt, setShowRedactedPrompt] = useState(false);
  const [expandedTool, setExpandedTool] = useState<string | null>(null);

  useEffect(() => {
    if (!highlightedCitation || !trace) return;
    const el = document.getElementById(`chunk-${highlightedCitation.replace(/[^a-zA-Z0-9]/g, '-')}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedCitation, trace]);

  if (!trace) {
    return (
      <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-[#0B1221]/60 p-8 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10">
          <Activity className="h-6 w-6 text-cyan-400" />
        </div>
        <h3 className="text-sm font-semibold text-slate-200">Live Trace &amp; Citations Panel</h3>
        <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-400">
          Run any of the 3 sample prompts or ask a policy question to inspect masked PII tokens,
          injection scan scores, tool-call payloads, BM25/Dense/Rerank chunk scores, and latency.
        </p>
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
          <span className="font-mono text-xs font-bold text-cyan-300">
            {trace.latency.totalMs.toFixed(1)} ms
          </span>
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
          <div className="flex items-center gap-1.5 text-slate-300">
            <Cpu className="h-3.5 w-3.5 text-indigo-400" />
            <span className="font-mono">{trace.llm.provider}</span>
            <span className="text-slate-600">/</span>
            <span className="truncate font-mono text-slate-400">{trace.llm.model}</span>
          </div>
          <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${modeBadge}`}>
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
            <span>Input tokens: {trace.llm.promptTokens}</span>
            <span>Output tokens: {trace.llm.completionTokens ?? 0}</span>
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
            No tools executed (request was intercepted before agent dispatch).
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
