import type { IndexedChunk } from '@/lib/types';
import { extractBigrams, tokenize } from './tokenizer';

export interface FusionCandidate {
  chunk: IndexedChunk;
  bm25Score: number;
  bm25Rank: number | null;
  denseScore: number;
  denseRank: number | null;
  rrfScore: number;
}

export interface RerankedCandidate extends FusionCandidate {
  rerankScore: number;
}

/**
 * Second-stage Cross-Feature Reranker that combines:
 * - Normalized BM25 lexical relevance
 * - Dense vector cosine similarity
 * - Reciprocal Rank Fusion (RRF) consensus score
 * - Query token coverage ratio
 * - Exact phrase/bigram overlap
 * - Section title, docId, and curated keyword alignment
 */
export function rerankCandidates(
  query: string,
  candidates: FusionCandidate[],
  topK = 5
): RerankedCandidate[] {
  if (candidates.length === 0) return [];

  const queryLower = query.toLowerCase();
  const queryTokens = Array.from(new Set(tokenize(query)));
  const queryBigrams = new Set(extractBigrams(tokenize(query)));

  const maxBm25 = Math.max(...candidates.map((c) => c.bm25Score), 1e-6);
  const maxRrf = Math.max(...candidates.map((c) => c.rrfScore), 1e-6);

  const reranked: RerankedCandidate[] = candidates.map((candidate) => {
    const { chunk } = candidate;
    const normBm25 = candidate.bm25Score > 0 ? candidate.bm25Score / maxBm25 : 0;
    const normDense = Math.max(0, Math.min(1, candidate.denseScore));
    const normRrf = candidate.rrfScore / maxRrf;

    // 1. Token coverage across chunk body + title + keywords
    const chunkText = `${chunk.docId} ${chunk.section} ${chunk.sectionTitle} ${chunk.keywords.join(' ')} ${chunk.content}`;
    const chunkTokens = tokenize(chunkText);
    const chunkTokenSet = new Set(chunkTokens);
    const titleTokenSet = new Set(tokenize(`${chunk.docId} ${chunk.section} ${chunk.sectionTitle}`));
    const keywordTokenSet = new Set(tokenize(chunk.keywords.join(' ')));

    let bodyHits = 0;
    let titleHits = 0;
    let keywordHits = 0;
    for (const qt of queryTokens) {
      if (chunkTokenSet.has(qt)) bodyHits += 1;
      if (titleTokenSet.has(qt)) titleHits += 1;
      if (keywordTokenSet.has(qt)) keywordHits += 1;
    }

    const denom = Math.max(1, queryTokens.length);
    const coverage = bodyHits / denom;
    const titleAlign = titleHits / denom;
    const keywordAlign = keywordHits / denom;

    // 2. Bigram exact overlap
    const chunkBigrams = new Set(extractBigrams(chunkTokens));
    let bigramHits = 0;
    for (const bg of queryBigrams) {
      if (chunkBigrams.has(bg)) bigramHits += 1;
    }
    const bigramScore = queryBigrams.size > 0 ? Math.min(1, bigramHits / Math.min(3, queryBigrams.size)) : 0;

    // 3. Explicit docId or section citation boost (e.g. "CR-POL-01" or "§2.1")
    let docBoost = 0;
    if (queryLower.includes(chunk.docId.toLowerCase())) docBoost += 0.14;
    if (queryLower.includes(chunk.section.replace('§', '').toLowerCase()) && queryLower.includes(chunk.docId.toLowerCase())) {
      docBoost += 0.12;
    }

    const rawScore =
      0.28 * normRrf +
      0.22 * normBm25 +
      0.16 * normDense +
      0.14 * coverage +
      0.08 * bigramScore +
      0.07 * keywordAlign +
      0.05 * titleAlign +
      docBoost;

    const calibrated = Math.max(0, Math.min(1, rawScore));

    return {
      ...candidate,
      rerankScore: Number(calibrated.toFixed(4)),
    };
  });

  reranked.sort((a, b) => b.rerankScore - a.rerankScore);
  return reranked.slice(0, topK);
}
