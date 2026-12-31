import { getProviderInfo } from '@/lib/llm/provider';
import { getCorpusIndex } from '@/lib/rag/hybrid';

export async function GET() {
  const provider = getProviderInfo();
  const index = getCorpusIndex();

  return Response.json(
    {
      status: 'ok',
      app: 'SentinelRAG',
      version: '1.0.0',
      llm: {
        provider: provider.provider,
        model: provider.model,
        configured: provider.configured,
        selfHosted: provider.selfHosted,
        description: provider.description,
      },
      rag: {
        mode: 'hybrid-bm25-dense-rrf-rerank',
        embeddingDim: index.embeddingDim,
        embeddingMode: process.env.EMBEDDING_MODE === 'neural' ? 'neural' : 'bundled',
      },
      corpus: {
        documents: index.totalDocuments,
        chunks: index.totalChunks,
        docIds: index.documents.map((d) => d.docId),
      },
      selfHostedReady: true,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
