import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createGroq } from '@ai-sdk/groq';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';
import type { LlmProviderId } from '@/lib/types';

export const OPENROUTER_FREE_MODEL_CHAIN = [
  'nvidia/nemotron-3.5-lightning:free',
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'openrouter/free',
] as const;

export interface ProviderInfo {
  provider: LlmProviderId;
  model: string;
  fallbackModels?: string[];
  configured: boolean;
  selfHosted: boolean;
  baseUrlLabel?: string;
  description: string;
}

export interface LanguageModelCandidate {
  modelId: string;
  model: LanguageModel;
}

const VALID_PROVIDERS = new Set<LlmProviderId>([
  'vercel-gateway',
  'groq',
  'gemini',
  'openrouter',
  'ollama',
  'vllm',
  'local-fallback',
]);

function normalizeProvider(raw?: string): LlmProviderId | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (VALID_PROVIDERS.has(cleaned as LlmProviderId)) {
    return cleaned as LlmProviderId;
  }
  return null;
}

/**
 * Resolves the active LLM provider using a single environment variable switch (`LLM_PROVIDER`).
 * - Cloud live default on Vercel: `vercel-gateway` (uses automatic `VERCEL_OIDC_TOKEN` or `AI_GATEWAY_API_KEY`)
 * - Free cloud API switches: `groq`, `gemini`, `openrouter`
 * - Zero-egress self-hosted switches: `LLM_PROVIDER=ollama` or `LLM_PROVIDER=vllm`
 * - Offline deterministic mode: `LLM_PROVIDER=local-fallback`
 */
export function getProviderInfo(env: Record<string, string | undefined> = process.env): ProviderInfo {
  const explicit = normalizeProvider(env.LLM_PROVIDER);
  const overrideModel = env.LLM_MODEL?.trim() || undefined;

  // Auto-detect when LLM_PROVIDER is unset.
  // Explicit user-supplied API keys ALWAYS take priority over the implicit Vercel runtime default:
  // 1) OPENROUTER_API_KEY
  // 2) GROQ_API_KEY
  // 3) GOOGLE_GENERATIVE_AI_API_KEY / GEMINI_API_KEY
  // 4) AI_GATEWAY_API_KEY
  // 5) OLLAMA_BASE_URL / VLLM_BASE_URL
  // 6) Vercel runtime OIDC (VERCEL=1 or VERCEL_OIDC_TOKEN)
  // 7) Deterministic grounded synthesizer (zero-error live demo)
  let provider: LlmProviderId;
  if (explicit) {
    provider = explicit;
  } else if (env.OPENROUTER_API_KEY) {
    provider = 'openrouter';
  } else if (env.GROQ_API_KEY) {
    provider = 'groq';
  } else if (env.GOOGLE_GENERATIVE_AI_API_KEY || env.GEMINI_API_KEY) {
    provider = 'gemini';
  } else if (env.AI_GATEWAY_API_KEY) {
    provider = 'vercel-gateway';
  } else if (env.OLLAMA_BASE_URL) {
    provider = 'ollama';
  } else if (env.VLLM_BASE_URL) {
    provider = 'vllm';
  } else if (env.VERCEL === '1' || env.VERCEL_OIDC_TOKEN) {
    provider = 'vercel-gateway';
  } else {
    provider = 'local-fallback';
  }

  switch (provider) {
    case 'vercel-gateway': {
      const model = overrideModel ?? 'google/gemini-2.5-flash';
      const configured = Boolean(
        env.VERCEL === '1' || env.VERCEL_OIDC_TOKEN || env.AI_GATEWAY_API_KEY
      );
      return {
        provider,
        model,
        configured,
        selfHosted: false,
        baseUrlLabel: 'https://ai-gateway.vercel.sh/v1',
        description: configured
          ? 'Vercel AI Gateway (OIDC / API Key)'
          : 'Vercel AI Gateway (unconfigured — fallback active)',
      };
    }

    case 'groq': {
      const model = overrideModel ?? 'llama-3.3-70b-versatile';
      const configured = Boolean(env.GROQ_API_KEY);
      return {
        provider,
        model,
        configured,
        selfHosted: false,
        baseUrlLabel: 'https://api.groq.com/openai/v1',
        description: configured ? 'Groq Cloud (Free Tier)' : 'Groq Cloud (GROQ_API_KEY missing)',
      };
    }

    case 'gemini': {
      const model = overrideModel ?? 'gemini-2.5-flash';
      const configured = Boolean(env.GOOGLE_GENERATIVE_AI_API_KEY || env.GEMINI_API_KEY);
      return {
        provider,
        model,
        configured,
        selfHosted: false,
        baseUrlLabel: 'Google Generative AI',
        description: configured ? 'Google Gemini API' : 'Google Gemini (API key missing)',
      };
    }

    case 'openrouter': {
      const requestedModel = overrideModel ?? env.OPENROUTER_MODEL?.trim() ?? OPENROUTER_FREE_MODEL_CHAIN[0];
      const fallbackModels = OPENROUTER_FREE_MODEL_CHAIN.filter((m) => m !== requestedModel);
      const configured = Boolean(env.OPENROUTER_API_KEY);
      return {
        provider,
        model: requestedModel,
        fallbackModels,
        configured,
        selfHosted: false,
        baseUrlLabel: 'https://openrouter.ai/api/v1',
        description: configured
          ? `OpenRouter Free Tier (${fallbackModels.length} failover models)`
          : 'OpenRouter (OPENROUTER_API_KEY missing)',
      };
    }

    case 'ollama': {
      const baseURL = env.OLLAMA_BASE_URL?.trim() || 'http://localhost:11434/v1';
      const model = overrideModel ?? env.OLLAMA_MODEL?.trim() ?? 'qwen2.5:7b';
      return {
        provider,
        model,
        configured: true,
        selfHosted: true,
        baseUrlLabel: baseURL,
        description: 'Self-Hosted Ollama (Zero Egress)',
      };
    }

    case 'vllm': {
      const baseURL = env.VLLM_BASE_URL?.trim() || 'http://localhost:8000/v1';
      const model = overrideModel ?? env.VLLM_MODEL?.trim() ?? 'Qwen/Qwen2.5-7B-Instruct';
      return {
        provider,
        model,
        configured: true,
        selfHosted: true,
        baseUrlLabel: baseURL,
        description: 'Self-Hosted vLLM (Zero Egress)',
      };
    }

    case 'local-fallback':
    default: {
      return {
        provider: 'local-fallback',
        model: 'sentinel-grounded-synthesizer-v1',
        configured: true,
        selfHosted: true,
        description: 'Deterministic Grounded Synthesizer (Zero External Calls)',
      };
    }
  }
}

/**
 * Returns the ordered list of live LanguageModel candidates for the resolved provider.
 * For OpenRouter, this yields the primary high-uptime free model followed by the
 * deduplicated failover chain ending with `openrouter/free`.
 */
export function resolveLanguageModelCandidates(
  env: Record<string, string | undefined> = process.env
): { info: ProviderInfo; candidates: LanguageModelCandidate[] } {
  const info = getProviderInfo(env);

  if (!info.configured || info.provider === 'local-fallback') {
    return { info, candidates: [] };
  }

  switch (info.provider) {
    case 'vercel-gateway': {
      // Plain "provider/model" strings route automatically through Vercel AI Gateway
      // with OIDC auth (on Vercel) or AI_GATEWAY_API_KEY (locally/CI).
      return {
        info,
        candidates: [{ modelId: info.model, model: info.model as unknown as LanguageModel }],
      };
    }

    case 'groq': {
      const groq = createGroq({ apiKey: env.GROQ_API_KEY });
      return {
        info,
        candidates: [{ modelId: info.model, model: groq(info.model) }],
      };
    }

    case 'gemini': {
      const apiKey = env.GOOGLE_GENERATIVE_AI_API_KEY || env.GEMINI_API_KEY;
      const google = createGoogleGenerativeAI({ apiKey });
      return {
        info,
        candidates: [{ modelId: info.model, model: google(info.model) }],
      };
    }

    case 'openrouter': {
      const openrouter = createOpenAICompatible({
        name: 'openrouter',
        baseURL: 'https://openrouter.ai/api/v1',
        apiKey: env.OPENROUTER_API_KEY,
        headers: {
          'HTTP-Referer': 'https://sentinel-rag-teal.vercel.app',
          'X-Title': 'SentinelRAG',
        },
      });
      const chain = [info.model, ...(info.fallbackModels ?? [])];
      return {
        info,
        candidates: chain.map((modelId) => ({
          modelId,
          model: openrouter.chatModel(modelId),
        })),
      };
    }

    case 'ollama': {
      const baseURL = env.OLLAMA_BASE_URL?.trim() || 'http://localhost:11434/v1';
      const ollama = createOpenAICompatible({
        name: 'ollama',
        baseURL,
        apiKey: env.OLLAMA_API_KEY || 'ollama',
      });
      return {
        info,
        candidates: [{ modelId: info.model, model: ollama.chatModel(info.model) }],
      };
    }

    case 'vllm': {
      const baseURL = env.VLLM_BASE_URL?.trim() || 'http://localhost:8000/v1';
      const vllm = createOpenAICompatible({
        name: 'vllm',
        baseURL,
        apiKey: env.VLLM_API_KEY || 'EMPTY',
      });
      return {
        info,
        candidates: [{ modelId: info.model, model: vllm.chatModel(info.model) }],
      };
    }
  }
}

/**
 * Instantiates the primary AI SDK LanguageModel for the resolved provider.
 * Returns `null` for `local-fallback` or when required cloud credentials are absent.
 */
export function resolveLanguageModel(
  env: Record<string, string | undefined> = process.env
): { info: ProviderInfo; model: LanguageModel | null } {
  const { info, candidates } = resolveLanguageModelCandidates(env);
  return { info, model: candidates[0]?.model ?? null };
}
