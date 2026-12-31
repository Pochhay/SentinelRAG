import { expandSemanticTokens, extractBigrams, tokenize } from './tokenizer';

export const EMBEDDING_DIM = 128;

/**
 * Deterministic 32-bit FNV-1a hash used for stable signed random projections
 * across Node.js builds, CI runs, and Vercel Fluid Compute workers.
 */
function fnv1a(input: string, seed = 0x811c9dc5): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function addFeature(vector: Float64Array, feature: string, weight: number): void {
  // Multi-hash signed random projection (CountSketch-style dense embedding)
  // reduces collision variance and produces smooth cosine similarities.
  for (let h = 0; h < 3; h++) {
    const seed = h === 0 ? 0x811c9dc5 : h === 1 ? 0x9e3779b1 : 0x85ebca6b;
    const digest = fnv1a(feature, seed);
    const bucket = digest % EMBEDDING_DIM;
    const sign = (digest & 0x80000000) !== 0 ? 1 : -1;
    vector[bucket] += sign * weight;
  }
}

function l2Normalize(vector: Float64Array): number[] {
  let normSq = 0;
  for (let i = 0; i < vector.length; i++) {
    normSq += vector[i] * vector[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm === 0) {
    return Array.from(vector, () => 0);
  }
  const out = new Array<number>(vector.length);
  for (let i = 0; i < vector.length; i++) {
    out[i] = Number((vector[i] / norm).toFixed(6));
  }
  return out;
}

/**
 * Computes a deterministic 128-dimensional L2-normalized dense embedding combining:
 * 1) Domain-synonym-expanded lexical concepts
 * 2) Token bigrams for phrase alignment
 * 3) Character 3-grams for morphological/subword robustness (typos, acronyms, codes)
 */
export function embedTextBundled(text: string): number[] {
  const vector = new Float64Array(EMBEDDING_DIM);
  const tokens = tokenize(text);
  if (tokens.length === 0) return l2Normalize(vector);

  // Term frequency sublinear scaling: 1 + ln(tf)
  const tf = new Map<string, number>();
  for (const tok of tokens) {
    tf.set(tok, (tf.get(tok) ?? 0) + 1);
  }

  for (const [tok, count] of tf.entries()) {
    const tfWeight = 1 + Math.log(count);
    addFeature(vector, `t:${tok}`, tfWeight * 1.4);

    // Character trigrams capture policy codes, abbreviations, and word roots
    if (tok.length >= 3 && tok.length <= 16) {
      const padded = `<${tok}>`;
      for (let i = 0; i <= padded.length - 3; i++) {
        addFeature(vector, `g3:${padded.slice(i, i + 3)}`, tfWeight * 0.22);
      }
    }
  }

  // Domain concept expansions for cross-phrasing semantic recall
  const expanded = expandSemanticTokens(tokens);
  const conceptSeen = new Map<string, number>();
  for (const item of expanded) {
    if (item.weight < 1.0) {
      conceptSeen.set(item.token, Math.min(1.1, (conceptSeen.get(item.token) ?? 0) + item.weight));
    }
  }
  for (const [concept, w] of conceptSeen.entries()) {
    addFeature(vector, `c:${concept}`, w * 0.95);
  }

  // Bigrams
  const bigrams = extractBigrams(tokens);
  for (const bg of bigrams) {
    addFeature(vector, `b:${bg}`, 0.75);
  }

  return l2Normalize(vector);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
