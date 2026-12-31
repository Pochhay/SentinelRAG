'use client';

import React from 'react';

interface MarkdownTextProps {
  text: string;
  onCitationClick?: (citation: string) => void;
  activeCitation?: string | null;
}

const INLINE_TOKEN_REGEX =
  /(\[[A-Z]{2,5}-[A-Z0-9-]+ §\d+\.\d+\]|\*\*[^*]+\*\*|`[^`]+`)/g;

function renderInline(
  line: string,
  onCitationClick?: (citation: string) => void,
  activeCitation?: string | null
): React.ReactNode[] {
  const parts = line.split(INLINE_TOKEN_REGEX);
  return parts.map((part, idx) => {
    if (/^\[[A-Z]{2,5}-[A-Z0-9-]+ §\d+\.\d+\]$/.test(part)) {
      const isActive = activeCitation === part;
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onCitationClick?.(part)}
          className={`mx-0.5 inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium transition ${
            isActive
              ? 'border-cyan-400 bg-cyan-500/25 text-cyan-200 shadow-sm shadow-cyan-500/20'
              : 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300 hover:border-cyan-400/70 hover:bg-cyan-500/20'
          }`}
          title={`Inspect ${part} in Live Trace panel`}
        >
          {part}
        </button>
      );
    }

    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded border border-slate-700/80 bg-slate-900/90 px-1.5 py-0.5 font-mono text-[12px] text-emerald-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

/**
 * Safe, dependency-free Markdown renderer (zero dangerouslySetInnerHTML).
 * Turns `[DOC-ID §X.Y]` citations into interactive buttons linked to the Trace panel.
 */
export function MarkdownText({ text, onCitationClick, activeCitation }: MarkdownTextProps) {
  const lines = text.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Heading ### / ##
    if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
      const level = trimmed.startsWith('### ') ? 3 : 2;
      const content = trimmed.replace(/^#{2,3}\s+/, '');
      blocks.push(
        <h4
          key={i}
          className={`font-semibold tracking-tight text-slate-100 ${
            level === 2 ? 'mt-4 text-base' : 'mt-3 text-sm text-cyan-200'
          }`}
        >
          {renderInline(content, onCitationClick, activeCitation)}
        </h4>
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <div
          key={`q-${i}`}
          className="my-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs leading-relaxed text-emerald-100"
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi}>{renderInline(ql, onCitationClick, activeCitation)}</p>
          ))}
        </div>
      );
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-1.5 space-y-1.5 pl-4 text-sm leading-relaxed text-slate-300">
          {items.map((item, idx) => (
            <li key={idx} className="list-disc marker:text-cyan-500/70">
              {renderInline(item, onCitationClick, activeCitation)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-1.5 space-y-1.5 pl-5 text-sm leading-relaxed text-slate-300">
          {items.map((item, idx) => (
            <li key={idx} className="list-decimal marker:font-mono marker:text-xs marker:text-cyan-400">
              {renderInline(item, onCitationClick, activeCitation)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph
    blocks.push(
      <p key={i} className="text-sm leading-relaxed text-slate-200">
        {renderInline(trimmed, onCitationClick, activeCitation)}
      </p>
    );
    i += 1;
  }

  return <div className="space-y-1.5">{blocks}</div>;
}
