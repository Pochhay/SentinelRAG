'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { CORPUS_CHUNKS, CORPUS_DOCUMENTS } from '@/data/corpus';

interface CorpusDrawerProps {
  open: boolean;
  onClose: () => void;
  onAskQuestion: (prompt: string) => void;
}

type DomainFilter = 'all' | 'banking' | 'secops';

export function CorpusDrawer({ open, onClose, onAskQuestion }: CorpusDrawerProps) {
  const [domain, setDomain] = useState<DomainFilter>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const counts = useMemo(() => {
    const banking = CORPUS_CHUNKS.filter((c) => c.domain === 'banking').length;
    const secops = CORPUS_CHUNKS.filter((c) => c.domain === 'secops').length;
    return { all: CORPUS_CHUNKS.length, banking, secops };
  }, []);

  const filteredChunks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CORPUS_CHUNKS.filter((chunk) => {
      if (domain !== 'all' && chunk.domain !== domain) return false;
      if (!q) return true;
      return (
        chunk.docId.toLowerCase().includes(q) ||
        chunk.docTitle.toLowerCase().includes(q) ||
        chunk.section.toLowerCase().includes(q) ||
        chunk.sectionTitle.toLowerCase().includes(q) ||
        chunk.citation.toLowerCase().includes(q) ||
        chunk.keywords.some((k) => k.toLowerCase().includes(q)) ||
        chunk.content.toLowerCase().includes(q)
      );
    });
  }, [domain, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Enterprise Knowledge Base Explorer"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-[#0A101D] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-500/35 bg-cyan-500/10">
              <BookOpen className="h-4.5 w-4.5 text-cyan-300" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight text-white">
                Knowledge Base Explorer
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {CORPUS_DOCUMENTS.length} approved documents · {CORPUS_CHUNKS.length} indexed sections
                (BM25 + 128-dim dense vectors)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Knowledge Base Explorer"
            className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-600 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filters & Search */}
        <div className="space-y-3 border-b border-slate-800/80 bg-[#0D1526]/60 px-5 py-3.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', `All (${counts.all})`],
                ['banking', `Banking (${counts.banking})`],
                ['secops', `SecOps (${counts.secops})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDomain(key)}
                className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                  domain === key
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by policy ID, keyword, port, SLA, or section text…"
              className="w-full rounded-lg border border-slate-700/90 bg-[#070D19] py-2 pr-8 pl-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/70 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Chunks List */}
        <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          {filteredChunks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 py-10 text-center text-xs text-slate-500">
              No policy or runbook sections match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filteredChunks.map((chunk) => (
              <article
                key={chunk.id}
                className="rounded-xl border border-slate-800/90 bg-[#0D1526] p-3.5 transition hover:border-slate-700"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded border border-cyan-500/35 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-200">
                      {chunk.citation}
                    </span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] uppercase text-slate-300">
                      {chunk.domain}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {chunk.docVersion}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onAskQuestion(
                        `Summarize ${chunk.docId} ${chunk.section} (${chunk.sectionTitle}) and cite the exact requirements.`
                      );
                      onClose();
                    }}
                    className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-cyan-300 transition hover:border-cyan-400 hover:bg-cyan-500/20"
                  >
                    Ask copilot →
                  </button>
                </div>

                <h3 className="mt-2 text-xs font-semibold text-slate-100">
                  {chunk.sectionTitle}
                </h3>
                <p className="mt-0.5 text-[10px] text-slate-500">{chunk.docTitle}</p>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
                  {chunk.content}
                </p>

                <div className="mt-2.5 flex flex-wrap gap-1">
                  {chunk.keywords.slice(0, 6).map((kw) => (
                    <span
                      key={kw}
                      className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[9px] text-slate-400"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
