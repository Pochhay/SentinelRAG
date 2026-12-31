import type { CorpusIndex, IndexedChunk } from '@/lib/types';
import { tokenize } from './tokenizer';

export interface Bm25Candidate {
  chunk: IndexedChunk;
  score: number;
  rank: number;
}

const K1 = 1.5;
const B = 0.75;

/**
 * Okapi BM25 lexical retrieval over the pre-built corpus index.
 */
export function searchBm25(query: string, index: CorpusIndex, topK = 12): Bm25Candidate[] {
  const queryTokens = Array.from(new Set(tokenize(query)));
  if (queryTokens.length === 0) return [];

  const N = index.totalChunks;
  const avgdl = index.avgDocLength || 1;
  const scored: Array<{ chunk: IndexedChunk; score: number }> = [];

  for (const chunk of index.chunks) {
    let score = 0;
    const dl = chunk.tokenCount || 1;

    for (const term of queryTokens) {
      const tf = chunk.termFreq[term] ?? 0;
      if (tf === 0) continue;

      const df = index.docFreq[term] ?? 0;
      // BM25+ style smoothed IDF keeps positive scores for common domain terms
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const numerator = tf * (K1 + 1);
      const denominator = tf + K1 * (1 - B + B * (dl / avgdl));
      score += idf * (numerator / denominator);
    }

    if (score > 0) {
      scored.push({ chunk, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, topK).map((entry, idx) => ({
    chunk: entry.chunk,
    score: entry.score,
    rank: idx + 1,
  }));
}
