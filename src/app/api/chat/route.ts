import { metric } from '@vercel/functions';
import { z } from 'zod';
import { runSentinelCopilot } from '@/lib/agent/copilot';

const requestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(12000),
      })
    )
    .min(1)
    .max(30),
  mode: z.enum(['auto', 'deterministic']).optional(),
});

export async function POST(request: Request) {
  const startedAt = performance.now();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: 'Validation failed.',
        details: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
      { status: 400 }
    );
  }

  try {
    const result = await runSentinelCopilot({
      messages: parsed.data.messages,
      mode: parsed.data.mode ?? 'auto',
    });

    const outcome = result.blocked
      ? 'blocked'
      : result.refusal
        ? 'refusal'
        : result.trace.llm.fallbackUsed
          ? 'fallback'
          : 'success';

    // Vercel Custom Metrics (synchronous, safe no-op outside Vercel runtime)
    metric('sentinel.chat.requests', 1, {
      outcome,
      provider: result.trace.llm.provider,
      blocked: String(result.blocked),
    });
    metric('sentinel.chat.duration_ms', performance.now() - startedAt, {
      provider: result.trace.llm.provider,
    });
    metric('sentinel.guardrails.pii_redacted', result.trace.guardrails.piiRedaction.totalRedacted, {
      has_pii: String(result.trace.guardrails.piiRedaction.totalRedacted > 0),
    });
    metric('sentinel.rag.retrieved', result.trace.retrieval.chunks.length, {
      grounded: String(result.trace.retrieval.grounded),
    });

    return Response.json(result, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const message =
      error instanceof z.ZodError
        ? `Invalid input parameters: ${error.issues.map((i) => `${i.path.join('.') || 'field'} (${i.message})`).join('; ')}`
        : error instanceof Error
          ? error.message
          : 'Unexpected server error.';
    metric('sentinel.chat.requests', 1, { outcome: 'error', provider: 'unknown', blocked: 'false' });
    return Response.json({ error: message }, { status: 500 });
  }
}
