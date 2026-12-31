import { z } from 'zod';
import { hybridSearch } from '@/lib/rag/hybrid';
import type { HybridSearchResult } from '@/lib/types';

export const policyRagInputSchema = z.object({
  query: z.string().min(2).describe('Search query for banking credit/compliance policies or SOC/XDR incident runbooks'),
  topK: z.number().int().min(1).max(8).optional().describe('Number of reranked policy chunks to return (default 5)'),
  domain: z
    .enum(['banking', 'secops'])
    .optional()
    .describe('Optional domain filter: banking or secops'),
});

export function runPolicyRagSearch(input: {
  query: string;
  topK?: number;
  domain?: 'banking' | 'secops';
}): HybridSearchResult {
  const parsed = policyRagInputSchema.parse(input);
  return hybridSearch(parsed.query, parsed.topK ?? 5, parsed.domain);
}
