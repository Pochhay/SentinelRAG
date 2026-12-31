import { describe, expect, it } from 'vitest';
import { getProviderInfo, resolveLanguageModel } from '@/lib/llm/provider';

describe('Model-Agnostic LLM Provider Layer', () => {
  it('switches to self-hosted Ollama with a single env var', () => {
    const info = getProviderInfo({ LLM_PROVIDER: 'ollama' });
    expect(info.provider).toBe('ollama');
    expect(info.selfHosted).toBe(true);
    expect(info.configured).toBe(true);
    expect(info.baseUrlLabel).toContain('11434');
    const resolved = resolveLanguageModel({ LLM_PROVIDER: 'ollama' });
    expect(resolved.model).not.toBeNull();
  });

  it('switches to self-hosted vLLM with a single env var', () => {
    const info = getProviderInfo({ LLM_PROVIDER: 'vllm' });
    expect(info.provider).toBe('vllm');
    expect(info.selfHosted).toBe(true);
    expect(info.configured).toBe(true);
    expect(info.baseUrlLabel).toContain('8000');
  });

  it('supports Groq, Gemini, OpenRouter, and Vercel AI Gateway switches', () => {
    expect(getProviderInfo({ LLM_PROVIDER: 'groq', GROQ_API_KEY: 'test' }).configured).toBe(true);
    expect(getProviderInfo({ LLM_PROVIDER: 'groq' }).configured).toBe(false);
    expect(
      getProviderInfo({ LLM_PROVIDER: 'gemini', GOOGLE_GENERATIVE_AI_API_KEY: 'test' }).configured
    ).toBe(true);
    expect(
      getProviderInfo({ LLM_PROVIDER: 'openrouter', OPENROUTER_API_KEY: 'test' }).configured
    ).toBe(true);
    expect(
      getProviderInfo({ LLM_PROVIDER: 'vercel-gateway', VERCEL_OIDC_TOKEN: 'oidc' }).configured
    ).toBe(true);
  });

  it('detects Vercel runtime (VERCEL=1) as vercel-gateway configured', () => {
    const info = getProviderInfo({ VERCEL: '1' });
    expect(info.provider).toBe('vercel-gateway');
    expect(info.configured).toBe(true);
    expect(info.selfHosted).toBe(false);
  });

  it('falls back safely to deterministic synthesizer when no keys are present', () => {
    const resolved = resolveLanguageModel({});
    expect(resolved.info.provider).toBe('local-fallback');
    expect(resolved.model).toBeNull();
  });
});
