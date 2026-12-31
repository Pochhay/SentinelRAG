'use client';

import React from 'react';

interface MarkdownTextProps {
  text: string;
  onCitationClick?: (citation: string) => void;
  activeCitation?: string | null;
}

const CITATION_INNER =
  '[A-Z]{2,5}[\\u2010-\\u2015\\u2212-][A-Z0-9\\u2010-\\u2015\\u2212-]+\\s+§\\s*\\d+\\.\\d+';
const INLINE_TOKEN_REGEX = new RegExp(
  `(\`?\\[${CITATION_INNER}\\]\`?|\\*\\*[^*]+\\*\\*|\\*[^*\\n]+\\*|\`[^\`]+\`)`,
  'g'
);
const FULL_CITATION_REGEX = new RegExp(`^\`?\\[(${CITATION_INNER})\\]\`?$`);

function normalizeCitation(raw: string): string {
  const cleaned = raw.replace(/^`+|`+$/g, '');
  const m = /^\[([A-Z]{2,5}[\u2010-\u2015\u2212-][A-Z0-9\u2010-\u2015\u2212-]+)\s+§\s*(\d+\.\d+)\]$/.exec(
    cleaned
  );
  if (!m) return cleaned;
  return `[${m[1].replace(/[\u2010-\u2015\u2212]/g, '-')} §${m[2]}]`;
}

function renderInlineSegment(
  segment: string,
  keyPrefix: string,
  onCitationClick?: (citation: string) => void,
  activeCitation?: string | null
): React.ReactNode[] {
  const parts = segment.split(INLINE_TOKEN_REGEX);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (FULL_CITATION_REGEX.test(part)) {
      const normalized = normalizeCitation(part);
      const isActive = activeCitation === normalized;
      return (
        <button
          key={key}
          type="button"
          onClick={() => onCitationClick?.(normalized)}
          className={`mx-0.5 inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium transition ${
            isActive
              ? 'border-cyan-400 bg-cyan-500/25 text-cyan-200 shadow-sm shadow-cyan-500/20'
              : 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300 hover:border-cyan-400/70 hover:bg-cyan-500/20'
          }`}
          title={`Inspect ${normalized} in Live Trace panel`}
        >
          {normalized}
        </button>
      );
    }

    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={key} className="font-semibold text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={key} className="italic text-slate-300">
          {part.slice(1, -1)}
        </em>
      );
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={key}
          className="rounded border border-slate-700/80 bg-slate-900/90 px-1.5 py-0.5 font-mono text-[12px] text-emerald-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function renderInline(
  line: string,
  onCitationClick?: (citation: string) => void,
  activeCitation?: string | null
): React.ReactNode[] {
  // Handle inline `<br>` tags safely as React `<br />` elements (no dangerouslySetInnerHTML).
  const chunks = line.split(/<br\s*\/?>/gi);
  const out: React.ReactNode[] = [];
  chunks.forEach((chunk, ci) => {
    if (ci > 0) out.push(<br key={`br-${ci}`} />);
    out.push(...renderInlineSegment(chunk, `s${ci}`, onCitationClick, activeCitation));
  });
  return out;
}

function isTableRow(line: string): boolean {
  const t = line.trim();
  return t.startsWith('|') && t.endsWith('|') && t.split('|').length >= 3;
}

function isTableSeparator(line: string): boolean {
  const t = line.trim();
  if (!isTableRow(t)) return false;
  return t
    .slice(1, -1)
    .split('|')
    .every((cell) => /^\s*:?-{2,}:?\s*$/.test(cell));
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .slice(1, -1)
    .split('|')
    .map((c) => c.trim());
}

/**
 * Safe, dependency-free Markdown renderer (zero dangerouslySetInnerHTML).
 * Supports headings, blockquotes, lists, GFM tables, inline `<br>`, bold/italic/code,
 * and interactive `[DOC-ID §X.Y]` citation pills linked to the Live Trace panel.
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

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push(<hr key={i} className="my-2 border-slate-800" />);
      i += 1;
      continue;
    }

    // Heading ## / ### / ####
    if (/^#{2,4}\s+/.test(trimmed)) {
      const level = trimmed.match(/^#+/)?.[0].length ?? 3;
      const content = trimmed.replace(/^#{2,4}\s+/, '');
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

    // GFM Table
    if (isTableRow(trimmed) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableCells(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(parseTableCells(lines[i]));
        i += 1;
      }
      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-2.5 overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/50"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-slate-900/90 text-slate-300">
              <tr>
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="border-b border-slate-800 px-3 py-2 font-semibold whitespace-nowrap"
                  >
                    {renderInline(h, onCitationClick, activeCitation)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-300">
              {rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-slate-900/40">
                  {headers.map((_h, ci) => (
                    <td key={ci} className="px-3 py-2 align-top leading-relaxed">
                      {renderInline(row[ci] ?? '', onCitationClick, activeCitation)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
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
