import type { CorpusIndex, IndexedChunk } from '@/lib/types';
import { cosineSimilarity, embedTextBundled } from './embeddings';

export interface DenseCandidate {
  chunk: IndexedChunk;
  score: number;
  rank: number;
}

/**
 * Dense vector cosine-similarity search against L2-normalized 128-dim chunk vectors
 * (or cached neural embedding vectors when EMBEDDING_MODE=neural is enabled).
 */
export function searchDense(
  query: string,
  index: CorpusIndex,
  topK = 12,
  queryVectorOverride?: number[],
  chunkVectorsOverride?: Map<string, number[]>
): DenseCandidate[] {
  const queryVec = queryVectorOverride ?? embedTextBundled(query);
  const scored: Array<{ chunk: IndexedChunk; score: number }> = [];

  for (const chunk of index.chunks) {
    const chunkVec = chunkVectorsOverride?.get(chunk.id) ?? chunk.embedding;
    const score = cosineSimilarity(queryVec, chunkVec);
    scored.push({ chunk, score });
  }

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, topK).map((entry, idx) => ({
    chunk: entry.chunk,
    score: entry.score,
    rank: idx + 1,
  }));
}
