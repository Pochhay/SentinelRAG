import corpusIndexData from '@/data/corpus-index.json';
import type {
  CitationVerification,
  CorpusIndex,
  HybridSearchResult,
  IndexedChunk,
  RetrievedChunk,
} from '@/lib/types';
import { searchBm25 } from './bm25';
import { searchDense } from './dense';
import { rerankCandidates, type FusionCandidate } from './reranker';
import { tokenize } from './tokenizer';

const CORPUS_INDEX = corpusIndexData as unknown as CorpusIndex;

const RRF_K = 60;
const BM25_WEIGHT = 0.52;
const DENSE_WEIGHT = 0.48;

// Grounding thresholds tuned to separate in-corpus banking/SecOps questions
// from out-of-scope queries (weather, recipes, crypto prices, personal trivia).
const MIN_TOP_BM25_FOR_GROUNDING = 1.6;
const MIN_TOP_DENSE_FOR_GROUNDING = 0.28;
const MIN_TOP_RERANK_FOR_GROUNDING = 0.36;
const MIN_LEXICAL_COVERAGE = 0.2;

export function getCorpusIndex(): CorpusIndex {
  return CORPUS_INDEX;
}

export function getAllCitations(): Set<string> {
  return new Set(CORPUS_INDEX.chunks.map((c) => c.citation));
}

/**
 * Full Hybrid RAG pipeline:
 * 1) Okapi BM25 lexical search (top 12)
 * 2) Dense 128-dim cosine vector search (top 12)
 * 3) Reciprocal Rank Fusion (RRF, k=60)
 * 4) Cross-feature Reranker (top k, default 5)
 * 5) Strict Grounding & Refusal gate
 */
export function hybridSearch(query: string, topK = 5, domainFilter?: 'banking' | 'secops'): HybridSearchResult {
  const startedAt = performance.now();
  const trimmed = query.trim();

  if (!trimmed) {
    return {
      query,
      chunks: [],
      grounded: false,
      confidence: 0,
      refusalReason: 'Empty query cannot be grounded in enterprise policy documents.',
      latencyMs: Number((performance.now() - startedAt).toFixed(2)),
      embeddingMode: 'bundled',
    };
  }

  const index: CorpusIndex = domainFilter
    ? {
        ...CORPUS_INDEX,
        chunks: CORPUS_INDEX.chunks.filter((c) => c.domain === domainFilter),
        totalChunks: CORPUS_INDEX.chunks.filter((c) => c.domain === domainFilter).length,
      }
    : CORPUS_INDEX;

  const bm25Results = searchBm25(trimmed, index, 12);
  const denseResults = searchDense(trimmed, index, 12);

  // Reciprocal Rank Fusion (RRF)
  const merged = new Map<string, FusionCandidate>();

  for (const b of bm25Results) {
    merged.set(b.chunk.id, {
      chunk: b.chunk,
      bm25Score: b.score,
      bm25Rank: b.rank,
      denseScore: 0,
      denseRank: null,
      rrfScore: BM25_WEIGHT / (RRF_K + b.rank),
    });
  }

  for (const d of denseResults) {
    const existing = merged.get(d.chunk.id);
    if (existing) {
      existing.denseScore = d.score;
      existing.denseRank = d.rank;
      existing.rrfScore += DENSE_WEIGHT / (RRF_K + d.rank);
    } else {
      merged.set(d.chunk.id, {
        chunk: d.chunk,
        bm25Score: 0,
        bm25Rank: null,
        denseScore: d.score,
        denseRank: d.rank,
        rrfScore: DENSE_WEIGHT / (RRF_K + d.rank),
      });
    }
  }

  const fusionList = Array.from(merged.values());
  const reranked = rerankCandidates(trimmed, fusionList, topK);

  const top = reranked[0];
  const topBm25 = bm25Results[0]?.score ?? 0;
  const topDense = denseResults[0]?.score ?? 0;

  // Compute query token overlap against top 3 retrieved chunks to prevent
  // false grounding on out-of-scope questions that share a single generic word.
  const qTokens = Array.from(new Set(tokenize(trimmed)));
  const topText = reranked
    .slice(0, 3)
    .map((r) => `${r.chunk.docId} ${r.chunk.sectionTitle} ${r.chunk.keywords.join(' ')} ${r.chunk.content}`)
    .join(' ');
  const topTokenSet = new Set(tokenize(topText));
  const matchedQueryTokens = qTokens.filter((t) => topTokenSet.has(t));
  const lexicalCoverage = qTokens.length > 0 ? matchedQueryTokens.length / qTokens.length : 0;

  // Compute grounding confidence signal
  const bm25Norm = Math.min(1, topBm25 / 8);
  const denseNorm = Math.max(0, Math.min(1, topDense));
  const confidence = Number(
    Math.max(
      0,
      Math.min(1, 0.42 * bm25Norm + 0.28 * denseNorm + 0.30 * lexicalCoverage)
    ).toFixed(3)
  );

  // Out-of-scope detection: require meaningful lexical + vector evidence.
  const hasLexicalEvidence = topBm25 >= MIN_TOP_BM25_FOR_GROUNDING && lexicalCoverage >= MIN_LEXICAL_COVERAGE;
  const hasStrongVectorEvidence = topDense >= MIN_TOP_DENSE_FOR_GROUNDING && lexicalCoverage >= 0.25;
  const grounded = Boolean(
    top &&
      top.rerankScore >= MIN_TOP_RERANK_FOR_GROUNDING &&
      (hasLexicalEvidence || hasStrongVectorEvidence)
  );

  const chunks: RetrievedChunk[] = reranked.map((r) => ({
    id: r.chunk.id,
    docId: r.chunk.docId,
    docTitle: r.chunk.docTitle,
    domain: r.chunk.domain,
    section: r.chunk.section,
    sectionTitle: r.chunk.sectionTitle,
    citation: r.chunk.citation,
    content: r.chunk.content,
    bm25Score: Number(r.bm25Score.toFixed(3)),
    bm25Rank: r.bm25Rank,
    denseScore: Number(r.denseScore.toFixed(3)),
    denseRank: r.denseRank,
    rrfScore: Number(r.rrfScore.toFixed(5)),
    rerankScore: r.rerankScore,
    cited: false,
  }));

  const latencyMs = Number((performance.now() - startedAt).toFixed(2));

  if (!grounded) {
    return {
      query: trimmed,
      chunks,
      grounded: false,
      confidence,
      refusalReason: `Insufficient grounding evidence in approved banking policies & SOC runbooks (top BM25=${topBm25.toFixed(2)}, dense=${topDense.toFixed(2)}, coverage=${(lexicalCoverage * 100).toFixed(0)}%).`,
      latencyMs,
      embeddingMode: 'bundled',
    };
  }

  return {
    query: trimmed,
    chunks,
    grounded: true,
    confidence,
    latencyMs,
    embeddingMode: 'bundled',
  };
}

/**
 * Extracts and verifies every inline `[DOC-ID §X.Y]` citation in a generated answer
 * against the retrieved chunks (plus COMP-MODEL-03 governance citations when refusing/blocking).
 */
export function verifyCitations(
  answerText: string,
  retrievedChunks: RetrievedChunk[],
  allowGovernanceCitations = true
): CitationVerification {
  // Normalize typographic hyphens/dashes (e.g. U+2011) and optional space after §
  const normalizedText = answerText.replace(/[\u2010-\u2015\u2212]/g, '-');
  const citationRegex = /\[([A-Z]{2,5}-[A-Z0-9-]+)\s+§\s*(\d+\.\d+)\]/g;
  const seen = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = citationRegex.exec(normalizedText)) !== null) {
    seen.add(`[${match[1]} §${match[2]}]`);
  }

  const cited = Array.from(seen);
  if (cited.length === 0) {
    return {
      cited: [],
      validCitations: [],
      invalidCitations: [],
      citationAccuracy: 1,
    };
  }

  const allowedSet = new Set(retrievedChunks.map((c) => c.citation));
  if (allowGovernanceCitations) {
    allowedSet.add('[COMP-MODEL-03 §1.1]');
    allowedSet.add('[COMP-MODEL-03 §2.1]');
    allowedSet.add('[COMP-MODEL-03 §3.1]');
  }

  const validCitations: string[] = [];
  const invalidCitations: string[] = [];

  for (const c of cited) {
    if (allowedSet.has(c)) {
      validCitations.push(c);
    } else {
      invalidCitations.push(c);
    }
  }

  // Mark retrieved chunks that were explicitly cited in the final answer.
  const validSet = new Set(validCitations);
  for (const chunk of retrievedChunks) {
    chunk.cited = validSet.has(chunk.citation);
  }

  return {
    cited,
    validCitations,
    invalidCitations,
    citationAccuracy: Number((validCitations.length / cited.length).toFixed(3)),
  };
}

export function getChunkByCitation(citation: string): IndexedChunk | undefined {
  return CORPUS_INDEX.chunks.find((c) => c.citation === citation);
}
