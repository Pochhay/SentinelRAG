import fs from 'node:fs';
import path from 'node:path';
import { CORPUS_CHUNKS, CORPUS_DOCUMENTS } from '../src/data/corpus';
import { EMBEDDING_DIM, embedTextBundled } from '../src/lib/rag/embeddings';
import { tokenize } from '../src/lib/rag/tokenizer';
import type { CorpusIndex, IndexedChunk } from '../src/lib/types';

function buildIndex(): CorpusIndex {
  const docFreq: Record<string, number> = {};
  let totalTokens = 0;

  const chunks: IndexedChunk[] = CORPUS_CHUNKS.map((chunk) => {
    // Include title, docId, section, and curated keywords in lexical index text
    // with mild weighting for sectionTitle & keywords to sharpen precision.
    const indexableText = [
      chunk.docId,
      chunk.sectionTitle,
      chunk.sectionTitle,
      chunk.keywords.join(' '),
      chunk.keywords.join(' '),
      chunk.content,
    ].join(' ');

    const tokens = tokenize(indexableText);
    const termFreq: Record<string, number> = {};

    for (const tok of tokens) {
      termFreq[tok] = (termFreq[tok] ?? 0) + 1;
    }

    for (const uniqueTerm of Object.keys(termFreq)) {
      docFreq[uniqueTerm] = (docFreq[uniqueTerm] ?? 0) + 1;
    }

    totalTokens += tokens.length;

    const embedding = embedTextBundled(
      `${chunk.docId} ${chunk.docTitle} ${chunk.sectionTitle} ${chunk.keywords.join(' ')} ${chunk.content}`
    );

    return {
      ...chunk,
      tokenCount: tokens.length,
      termFreq,
      embedding,
    };
  });

  const avgDocLength = Number((totalTokens / Math.max(1, chunks.length)).toFixed(2));

  return {
    version: '1.0.0',
    embeddingDim: EMBEDDING_DIM,
    totalDocuments: CORPUS_DOCUMENTS.length,
    totalChunks: chunks.length,
    avgDocLength,
    docFreq,
    documents: CORPUS_DOCUMENTS,
    chunks,
  };
}

const index = buildIndex();
const outPath = path.resolve(process.cwd(), 'src/data/corpus-index.json');
fs.writeFileSync(outPath, JSON.stringify(index, null, 2), 'utf8');

console.log(
  `[build-index] Built ${index.totalChunks} chunks across ${index.totalDocuments} docs ` +
    `(${index.embeddingDim}-dim embeddings, avgDocLength=${index.avgDocLength}, vocab=${Object.keys(index.docFreq).length}) -> ${outPath}`
);
