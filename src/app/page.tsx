import { SentinelApp } from '@/components/SentinelApp';
import { getProviderInfo } from '@/lib/llm/provider';
import { getCorpusIndex } from '@/lib/rag/hybrid';

export default function HomePage() {
  const provider = getProviderInfo();
  const index = getCorpusIndex();

  return (
    <SentinelApp
      initialHealth={{
        provider: provider.provider,
        model: provider.model,
        selfHosted: provider.selfHosted,
        description: provider.description,
        documents: index.totalDocuments,
        chunks: index.totalChunks,
      }}
    />
  );
}
