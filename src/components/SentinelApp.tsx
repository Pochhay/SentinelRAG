'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ExternalLink,
  Loader2,
  Lock,
  MessageSquare,
  RotateCcw,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { MarkdownText } from '@/components/MarkdownText';
import { CreditRiskCard, SocTriageCard } from '@/components/StructuredToolCards';
import { TracePanel } from '@/components/TracePanel';
import { SAMPLE_PROMPTS } from '@/lib/sample-prompts';
import type { CopilotResponse, SentinelTrace } from '@/lib/types';

interface InitialHealth {
  provider: string;
  model: string;
  selfHosted: boolean;
  description: string;
  documents: number;
  chunks: number;
}

interface Turn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  response?: CopilotResponse;
}

export function SentinelApp({ initialHealth }: { initialHealth: InitialHealth }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);
  const [highlightedCitation, setHighlightedCitation] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'chat' | 'trace'>('chat');
  const [health, setHealth] = useState<InitialHealth>(initialHealth);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.llm && data?.corpus) {
          setHealth({
            provider: data.llm.provider,
            model: data.llm.model,
            selfHosted: Boolean(data.llm.selfHosted),
            description: data.llm.description,
            documents: data.corpus.documents,
            chunks: data.corpus.chunks,
          });
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns.length, loading]);

  const activeTrace: SentinelTrace | null =
    turns.find((t) => t.id === selectedTraceId)?.response?.trace ??
    [...turns].reverse().find((t) => t.response?.trace)?.response?.trace ??
    null;

  async function sendPrompt(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setError(null);
    setHighlightedCitation(null);
    const userTurnId = `u-${Date.now()}`;
    const userTurn: Turn = { id: userTurnId, role: 'user', content: trimmed };

    const history = [
      ...turns.map((t) => ({ role: t.role, content: t.content })),
      { role: 'user' as const, content: trimmed },
    ];

    setTurns((prev) => [...prev, userTurn]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history }),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error || `Request failed with HTTP ${res.status}`);
      }

      const data = payload as CopilotResponse;
      const assistantTurnId = `a-${Date.now()}`;
      setTurns((prev) => [
        ...prev,
        {
          id: assistantTurnId,
          role: 'assistant',
          content: data.answer,
          response: data,
        },
      ]);
      setSelectedTraceId(assistantTurnId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach SentinelRAG API.');
    } finally {
      setLoading(false);
    }
  }

  function handleCitationClick(citation: string, turnId?: string) {
    if (turnId) setSelectedTraceId(turnId);
    setHighlightedCitation(citation);
    setMobileView('trace');
  }

  function handleReset() {
    setTurns([]);
    setInput('');
    setError(null);
    setSelectedTraceId(null);
    setHighlightedCitation(null);
  }

  return (
    <div className="sentinel-grid flex min-h-screen flex-col">
      {/* Top Enterprise Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#070B14]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/40 bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 shadow-inner">
              <Shield className="h-5 w-5 text-cyan-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">SentinelRAG</h1>
                <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-300 sm:inline-flex">
                  Zero-Auth Live Demo
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Enterprise Banking &amp; SecOps AI Copilot · Hybrid RAG + Guardrails + Tool Agent
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0D1526] px-2.5 py-1.5 font-mono text-[11px] text-slate-300 md:flex">
              <span
                className={`h-2 w-2 rounded-full ${health.selfHosted ? 'bg-amber-400' : 'bg-emerald-400'}`}
              />
              <span>{health.provider}</span>
              <span className="text-slate-600">/</span>
              <span className="max-w-[240px] truncate text-slate-400">{health.model}</span>
            </div>

            <span className="hidden rounded-lg border border-slate-800 bg-[#0D1526] px-2.5 py-1.5 font-mono text-[11px] text-slate-400 sm:inline-flex">
              {health.documents} Docs · {health.chunks} Chunks
            </span>

            {turns.length > 0 ? (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-slate-500 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            ) : null}

            <a
              href="https://github.com/Pochhay/SentinelRAG"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 transition hover:border-cyan-500/50 hover:text-cyan-200"
            >
              GitHub
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Mobile View Switcher */}
        <div className="flex border-t border-slate-800/80 px-4 py-2 lg:hidden">
          <div className="grid w-full grid-cols-2 gap-1 rounded-lg bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setMobileView('chat')}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
                mobileView === 'chat' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Copilot Chat
            </button>
            <button
              type="button"
              onClick={() => setMobileView('trace')}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
                mobileView === 'trace' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              Live Trace {activeTrace ? `(${activeTrace.latency.totalMs.toFixed(0)}ms)` : ''}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split-Pane Workspace */}
      <main className="mx-auto grid w-full max-w-[1600px] flex-1 gap-4 p-4 lg:grid-cols-12 lg:p-6">
        {/* Left Pane: Copilot Chat & 3 Sample Prompts */}
        <section
          className={`flex min-h-[calc(100vh-140px)] flex-col rounded-2xl border border-slate-800/90 bg-[#0B1221]/90 lg:col-span-7 ${
            mobileView === 'trace' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Message Stream */}
          <div className="flex-1 overflow-y-auto p-4 lg:p-5">
            {turns.length === 0 ? (
              <div className="flex h-full flex-col justify-center py-6">
                <div className="mb-6">
                  <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 font-mono text-[11px] text-cyan-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    SR 11-7 Grounded · Pre-LLM PII Redaction · Ollama / vLLM Ready
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    Ask a policy question, score credit risk, or triage SOC logs.
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
                    Every prompt passes deterministic PII masking and prompt-injection scanning
                    before routing across Hybrid RAG (BM25 + dense vectors + reranking), a
                    calibrated Credit Default PD scorer, and a SOC/XDR Log Triage engine.
                  </p>
                </div>

                {/* 3 One-Click Sample Prompts */}
                <div className="grid gap-3 md:grid-cols-3">
                  {SAMPLE_PROMPTS.map((sample) => {
                    const accentClass =
                      sample.accent === 'emerald'
                        ? 'border-emerald-500/30 hover:border-emerald-400/70 hover:bg-emerald-500/5'
                        : sample.accent === 'amber'
                          ? 'border-amber-500/30 hover:border-amber-400/70 hover:bg-amber-500/5'
                          : 'border-rose-500/30 hover:border-rose-400/70 hover:bg-rose-500/5';
                    const badgeClass =
                      sample.accent === 'emerald'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : sample.accent === 'amber'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-rose-500/15 text-rose-300';

                    return (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => sendPrompt(sample.prompt)}
                        className={`group flex flex-col items-start rounded-xl border bg-[#0D1526] p-4 text-left transition ${accentClass}`}
                      >
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${badgeClass}`}
                        >
                          {sample.badge}
                        </span>
                        <h3 className="mt-2.5 text-sm font-semibold text-slate-100 group-hover:text-white">
                          {sample.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {sample.subtitle}
                        </p>
                        <span className="mt-3 font-mono text-[11px] text-cyan-400 group-hover:underline">
                          Run sample →
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {turns.map((turn) => {
                  const isUser = turn.role === 'user';
                  const isSelected = turn.id === selectedTraceId;
                  const resp = turn.response;

                  return (
                    <div
                      key={turn.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      {isUser ? (
                        <div className="max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-tr-sm border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-sm leading-relaxed text-slate-100">
                          {turn.content}
                        </div>
                      ) : (
                        <div
                          onClick={() => {
                            if (resp) setSelectedTraceId(turn.id);
                          }}
                          className={`w-full rounded-2xl rounded-tl-sm border p-4 transition ${
                            resp?.blocked
                              ? 'border-rose-500/45 bg-rose-950/20'
                              : isSelected
                                ? 'border-cyan-500/45 bg-[#0F182B]'
                                : 'border-slate-800 bg-[#0D1526] hover:border-slate-700'
                          }`}
                        >
                          {/* Assistant Meta Strip */}
                          {resp ? (
                            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                                  SentinelRAG
                                </span>
                                {resp.trace.guardrails.piiRedaction.totalRedacted > 0 ? (
                                  <span className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                                    <Lock className="h-2.5 w-2.5" />
                                    {resp.trace.guardrails.piiRedaction.totalRedacted} PII Masked
                                  </span>
                                ) : null}
                                {resp.blocked ? (
                                  <span className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-300">
                                    <ShieldAlert className="h-2.5 w-2.5" />
                                    SEC-GUARD-BLOCK
                                  </span>
                                ) : null}
                                {resp.trace.toolCalls.map((tc) => (
                                  <span
                                    key={tc.id}
                                    className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200"
                                  >
                                    {tc.toolName}
                                  </span>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedTraceId(turn.id);
                                  setMobileView('trace');
                                }}
                                className="font-mono text-[10px] text-slate-400 hover:text-cyan-300"
                              >
                                {resp.trace.latency.totalMs.toFixed(1)} ms · Inspect trace
                              </button>
                            </div>
                          ) : null}

                          <MarkdownText
                            text={turn.content}
                            activeCitation={highlightedCitation}
                            onCitationClick={(cit) => handleCitationClick(cit, turn.id)}
                          />

                          {resp?.structuredCards.creditRisk ? (
                            <CreditRiskCard
                              data={resp.structuredCards.creditRisk}
                              onCitationClick={(cit) => handleCitationClick(cit, turn.id)}
                            />
                          ) : null}

                          {resp?.structuredCards.socTriage ? (
                            <SocTriageCard
                              data={resp.structuredCards.socTriage}
                              onCitationClick={(cit) => handleCitationClick(cit, turn.id)}
                            />
                          ) : null}
                        </div>
                      )}
                    </div>
                  );
                })}

                {loading ? (
                  <div className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-[#0D1526] px-4 py-3 text-xs text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                    Running PII redaction, injection scan, Hybrid RAG retrieval &amp; tool agent…
                  </div>
                ) : null}

                {error ? (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                    {error}
                  </div>
                ) : null}

                <div ref={bottomRef} />
              </div>
            )}
          </div>

          {/* Quick Sample Bar when chat already started */}
          {turns.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 px-4 py-2">
              <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-slate-500">
                Samples:
              </span>
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  disabled={loading}
                  onClick={() => sendPrompt(sample.prompt)}
                  className="rounded-md border border-slate-700/80 bg-slate-900/70 px-2 py-1 text-[11px] text-slate-300 transition hover:border-cyan-500/50 hover:text-cyan-200 disabled:opacity-50"
                >
                  {sample.badge}
                </button>
              ))}
            </div>
          ) : null}

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt(input);
            }}
            className="border-t border-slate-800/90 p-3 lg:p-4"
          >
            <div className="flex items-end gap-2 rounded-xl border border-slate-700/90 bg-[#070D19] p-2 focus-within:border-cyan-500/70">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendPrompt(input);
                  }
                }}
                placeholder="Ask a banking/SOC policy question, paste applicant financials with PII, or paste SSH/firewall logs…"
                className="max-h-40 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Send
              </button>
            </div>
            <p className="mt-1.5 px-1 text-[10px] text-slate-500">
              Zero login required · Sample PII is redacted deterministically before any LLM call ·
              Press <kbd className="font-mono text-slate-400">Enter</kbd> to send
            </p>
          </form>
        </section>

        {/* Right Pane: Always-visible Live Trace & Citations Panel */}
        <aside
          className={`lg:col-span-5 lg:max-h-[calc(100vh-110px)] lg:sticky lg:top-[84px] ${
            mobileView === 'chat' ? 'hidden lg:block' : 'block'
          }`}
        >
          <TracePanel
            trace={activeTrace}
            highlightedCitation={highlightedCitation}
            onSelectCitation={setHighlightedCitation}
          />
        </aside>
      </main>
    </div>
  );
}
