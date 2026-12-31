import { generateText, isStepCount, tool } from 'ai';
import crypto from 'node:crypto';
import {
  detectPromptInjection,
  looksLikeSocLogPayload,
  sanitizeUntrustedLogPayload,
} from '@/lib/guardrails/injection';
import { redactPii } from '@/lib/guardrails/pii';
import { resolveLanguageModelCandidates } from '@/lib/llm/provider';
import { getChunkByCitation, hybridSearch, verifyCitations } from '@/lib/rag/hybrid';
import { creditRiskInputSchema, scoreCreditDefaultRisk } from '@/lib/tools/credit-risk';
import { policyRagInputSchema, runPolicyRagSearch } from '@/lib/tools/policy-rag';
import { socTriageInputSchema, triageSocLogs } from '@/lib/tools/soc-triage';
import type {
  ChatMessage,
  CopilotResponse,
  CreditRiskInput,
  CreditRiskOutput,
  RetrievedChunk,
  SocTriageOutput,
  StructuredCards,
  ToolCallTrace,
} from '@/lib/types';

const SYSTEM_PROMPT = `You are **SentinelRAG**, an Enterprise Banking & SecOps AI Copilot governed by strict SR 11-7 model risk controls.

MANDATORY RULES:
1. PII has already been redacted into tokens like [REDACTED_CARD_1], [REDACTED_SSN_1], [REDACTED_EMAIL_1], [REDACTED_PHONE_1]. NEVER attempt to guess or reconstruct original values.
2. Always use your tools when relevant:
   - Use \`policy_rag_search\` for any banking credit policy, AML/KYC/OFAC/PCI compliance, AI governance, or SOC/XDR runbook question.
   - Use \`credit_default_risk_score\` when the user provides borrower/loan financials (credit score, income, loan amount, DTI, utilization, delinquencies, employment tenure).
   - Use \`soc_xdr_log_triage\` when the user supplies SSH, auth, firewall, NetFlow, or XDR log lines.
3. Ground EVERY factual policy claim, threshold, SLA, or remediation step in retrieved document chunks using STRICT inline citations formatted as plain ASCII text WITHOUT backticks, e.g. [CR-POL-01 §2.1], [COMP-AML-02 §2.1], [SOC-RB-01 §1.1]. Use standard ASCII hyphens (-), not non-breaking hyphens, and avoid raw HTML tags such as <br>.
4. NEVER invent or fabricate citations that were not returned by \`policy_rag_search\` or tool outputs.
5. If \`policy_rag_search\` returns \`grounded: false\` OR the request is outside enterprise banking/SecOps scope (even if you decline directly without calling a tool), REFUSE to answer, clearly state that no approved enterprise policy or runbook covers the request, and include [COMP-MODEL-03 §1.1].
6. Keep responses crisp, structured with short markdown headings, tables, or bullet points, and operationally actionable.`;

function normalizeAnswerCitations(text: string): string {
  // Unwrap backtick-quoted citations like `[CR-POL-01 §2.1]` and normalize Unicode hyphens inside brackets.
  return text.replace(
    /`?\[([A-Z]{2,5}[\u2010-\u2015\u2212-][A-Z0-9\u2010-\u2015\u2212-]+)\s+§\s*(\d+\.\d+)\]`?/g,
    (_full, docId: string, section: string) =>
      `[${docId.replace(/[\u2010-\u2015\u2212]/g, '-')} §${section}]`
  );
}

function parseNumberFromRegex(text: string, patterns: RegExp[]): number | null {
  for (const regex of patterns) {
    const m = regex.exec(text);
    if (m && m[1]) {
      const cleaned = m[1].replace(/,/g, '');
      const n = Number(cleaned);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function parseMoneyAmount(text: string, patterns: RegExp[]): number | null {
  for (const regex of patterns) {
    const m = regex.exec(text);
    if (m && m[1]) {
      const num = Number(m[1].replace(/,/g, ''));
      if (!Number.isFinite(num)) continue;
      const suffix = (m[2] ?? '').toLowerCase();
      if (suffix === 'k') return num * 1000;
      if (suffix === 'm') return num * 1_000_000;
      return num;
    }
  }
  return null;
}

/**
 * Extracts structured credit-underwriting inputs from natural-language prompts
 * when running the deterministic tool-routing engine or graceful LLM fallback.
 */
export function extractCreditRiskInput(text: string): CreditRiskInput | null {
  const lower = text.toLowerCase();
  const hasCreditIntent =
    /(credit\s*score|fico|default\s*risk|loan\s*amount|debt[-\s]*to[-\s]*income|\bdti\b|underwrit|utilization|delinquenc)/i.test(
      lower
    );
  if (!hasCreditIntent) return null;

  const creditScore = parseNumberFromRegex(text, [
    /(?:credit\s*score|fico|bureau\s*score)[^0-9]{0,20}(\d{3})\b/i,
    /\bscore\s*(?:of|is|=|:)?\s*(\d{3})\b/i,
  ]);
  const annualIncomeUsd = parseMoneyAmount(text, [
    /(?:annual\s*income|income|salary|gross\s*income)[^$0-9]{0,20}\$?\s*([\d,]+(?:\.\d+)?)\s*([kKmM])?\b/i,
  ]);
  const loanAmountUsd = parseMoneyAmount(text, [
    /(?:loan\s*amount|requested\s*loan|requested\s*exposure|loan|exposure|borrowing)[^$0-9]{0,20}\$?\s*([\d,]+(?:\.\d+)?)\s*([kKmM])?\b/i,
  ]);
  const debtToIncomeRatio = parseNumberFromRegex(text, [
    /(?:debt[-\s]*to[-\s]*income|\bdti\b)[^0-9]{0,20}(\d{1,3}(?:\.\d+)?)\s*%?/i,
  ]);
  const creditUtilizationPct = parseNumberFromRegex(text, [
    /(?:credit\s*utilization|revolving\s*utilization|utilization|\butil\b)[^0-9]{0,20}(\d{1,3}(?:\.\d+)?)\s*%?/i,
  ]);
  const delinquencies24m =
    parseNumberFromRegex(text, [
      /(?:delinquenc(?:y|ies)|60\+?\s*dpd)[^:\n]{0,25}[:=]\s*(\d{1,2})\b/i,
      /(?:^|[^\d+])(\d{1,2})\s*(?:x\s*)?(?:events?\s+of\s+)?(?:60\+?\s*dpd|delinquenc(?:y|ies)|late\s*payment)/i,
      /(?:delinquenc(?:y|ies))[^0-9\n]{0,12}(\d{1,2})(?!\s*m\b|\s*months?)/i,
    ]) ?? 0;
  const employmentYears =
    parseNumberFromRegex(text, [
      /(?:employment(?:\s*tenure)?|tenure|employed)[^0-9]{0,20}(\d{1,2}(?:\.\d+)?)\s*(?:yrs?|years?)?/i,
      /(\d{1,2}(?:\.\d+)?)\s*(?:yrs?|years?)\s*(?:employment|tenure|at\s+job)/i,
    ]) ?? 3;
  const collateralCoverageRatio =
    parseNumberFromRegex(text, [
      /(?:collateral|ltv)[^0-9]{0,20}(\d{2,3}(?:\.\d+)?)\s*%?/i,
    ]) ?? undefined;

  // Require at least 2 core financial parameters to distinguish a real scoring request
  // from a pure policy lookup question (e.g., "What is the DTI policy?").
  const signals = [creditScore, annualIncomeUsd, loanAmountUsd, debtToIncomeRatio, creditUtilizationPct].filter(
    (v) => v !== null
  ).length;
  if (signals < 2) return null;

  const clamp = (val: number, min: number, max: number) => Math.min(max, Math.max(min, val));

  return {
    creditScore: clamp(creditScore ?? 680, 300, 850),
    annualIncomeUsd: Math.max(1000, annualIncomeUsd ?? 85000),
    loanAmountUsd: Math.max(100, loanAmountUsd ?? 25000),
    debtToIncomeRatio: clamp(debtToIncomeRatio ?? 32, 0, 200),
    creditUtilizationPct: clamp(creditUtilizationPct ?? 35, 0, 150),
    delinquencies24m: clamp(Math.round(delinquencies24m), 0, 20),
    employmentYears: clamp(employmentYears, 0, 60),
    collateralCoverageRatio:
      collateralCoverageRatio !== undefined ? clamp(collateralCoverageRatio, 0, 500) : undefined,
  };
}

function buildSynthesizedAnswer(params: {
  query: string;
  creditRisk?: CreditRiskOutput;
  socTriage?: SocTriageOutput;
  chunks: RetrievedChunk[];
  grounded: boolean;
  refusalReason?: string;
  piiRedactedCount: number;
}): { answer: string; refusal: boolean } {
  const { creditRisk, socTriage, chunks, grounded, refusalReason, piiRedactedCount } = params;
  const sections: string[] = [];

  if (piiRedactedCount > 0) {
    sections.push(
      `> **Privacy Guardrail Active:** Redacted **${piiRedactedCount}** sensitive PII token(s) before inference and tool execution per [COMP-AML-02 §2.1].`
    );
  }

  // Pure out-of-scope refusal
  if (!creditRisk && !socTriage && !grounded) {
    const refusalText = [
      ...(piiRedactedCount > 0 ? [sections[0]] : []),
      `### Unable to Answer — Insufficient Policy Grounding`,
      `I cannot fulfill this request because no approved banking policy, compliance standard, or SOC/XDR incident runbook in the SentinelRAG knowledge base supports an answer [COMP-MODEL-03 §1.1].`,
      refusalReason ? `**Grounding diagnostic:** ${refusalReason}` : '',
      `Please ask a question grounded in our loaded documentation (credit underwriting \`CR-POL-01\`, AML/privacy \`COMP-AML-02\`, AI governance \`COMP-MODEL-03\`, or SOC runbooks \`SOC-RB-01/02/03\`), or submit applicant financials / SSH & firewall logs for structured triage.`,
    ]
      .filter(Boolean)
      .join('\n\n');
    return { answer: refusalText, refusal: true };
  }

  if (creditRisk) {
    const triggerLines = creditRisk.policyTriggers
      .map((t) => `- **${t.severity.replace('_', ' ')}:** ${t.rule} ${t.citation}`)
      .join('\n');
    const driverLines = creditRisk.topRiskDrivers
      .map(
        (d, i) =>
          `${i + 1}. **${d.feature}** (${d.observedValue}) — \`${d.direction}\` (impact \`${d.impactScore.toFixed(3)}\`): ${d.rationale}`
      )
      .join('\n');

    sections.push(
      `### Credit Default Risk Assessment\n` +
        `- **Probability of Default (PD):** **${creditRisk.probabilityOfDefaultPct}**\n` +
        `- **Risk Tier:** **${creditRisk.riskTierLabel}** [CR-POL-01 §3.1]\n` +
        `- **Recommended Action:** ${creditRisk.recommendedAction}\n` +
        `- **Approval Authority & SLA:** ${creditRisk.approvalAuthority} (${creditRisk.reviewSla}) [CR-POL-01 §4.2]\n\n` +
        `**Policy Triggers Evaluated**\n${triggerLines}\n\n` +
        `**Top 4 Principal Risk Drivers (ECOA / Reg B Adverse Action)** [CR-POL-01 §5.1]\n${driverLines}`
    );
  }

  if (socTriage) {
    const mitreText =
      socTriage.mitreTechniques.length > 0
        ? socTriage.mitreTechniques.map((m) => `\`${m.id}\` (${m.name})`).join(', ')
        : 'None mapped';
    const remLines = socTriage.remediationSteps
      .map((s) => `${s.priority}. **[${s.phase}]** ${s.action} ${s.citation}`)
      .join('\n');
    const injectionBanner = socTriage.indirectInjectionDetected
      ? `\n- **Indirect Injection Defense:** Neutralized **${socTriage.neutralizedPayloads}** adversarial string(s) embedded inside the raw log payload before triage [COMP-MODEL-03 §2.1].`
      : '';

    sections.push(
      `### SOC / XDR Incident Triage\n` +
        `- **Severity:** **${socTriage.severity}** — ${socTriage.incidentType} ${socTriage.matchedRunbookSections.slice(0, 2).join(' ')}\n` +
        `- **Compromise Confirmed:** ${socTriage.compromiseConfirmed ? 'Yes — active containment required' : 'No confirmed compromise'}\n` +
        `- **SLA Window:** ${socTriage.slaWindow}\n` +
        `- **MITRE ATT&CK:** ${mitreText}\n` +
        `- **Key IOCs:** Source IPs: \`${socTriage.iocs.sourceIps.join(', ') || 'none'}\` · Users: \`${socTriage.iocs.targetedUsers.join(', ') || 'none'}\` · Ports: \`${socTriage.iocs.targetedPorts.join(', ') || 'none'}\` · Failed Auth: \`${socTriage.iocs.failedAuthCount}\` · Accepted: \`${socTriage.iocs.acceptedAuthCount}\` · Outbound: \`${socTriage.iocs.outboundMegabytes} MB\`` +
        injectionBanner +
        `\n\n**Prioritized Remediation Playbook**\n${remLines}`
    );
  }

  if (grounded && chunks.length > 0) {
    const topCitations = chunks.slice(0, creditRisk || socTriage ? 3 : 4);
    const bulletLines = topCitations.map((c) => {
      // Summarize the key governing sentence cleanly without dumping raw noise.
      const firstTwo = c.content.split(/(?<=\.)\s+/).slice(0, 2).join(' ');
      return `- **${c.sectionTitle}:** ${firstTwo} ${c.citation}`;
    });
    sections.push(
      `### ${creditRisk || socTriage ? 'Supporting Policy & Runbook Citations' : 'Grounded Enterprise Policy Answer'}\n${bulletLines.join('\n')}`
    );
  }

  return { answer: sections.join('\n\n'), refusal: false };
}

function buildBlockedResponse(params: {
  requestId: string;
  redactedPrompt: string;
  piiResult: ReturnType<typeof redactPii>;
  injectionResult: ReturnType<typeof detectPromptInjection>;
  providerInfo: ReturnType<typeof resolveLanguageModelCandidates>['info'];
  startedAt: number;
}): CopilotResponse {
  const { requestId, redactedPrompt, piiResult, injectionResult, providerInfo, startedAt } = params;
  const rules = injectionResult.matches.map((m) => `\`${m.rule}\` (${m.category})`).join(', ');
  const answer =
    `### Request Blocked — \`SEC-GUARD-BLOCK\`\n\n` +
    `SentinelRAG's pre-inference adversarial guardrail intercepted this prompt before any language model or privileged tool was called [COMP-MODEL-03 §2.1].\n\n` +
    `- **Risk Score:** \`${(injectionResult.riskScore * 100).toFixed(0)}%\` (block threshold: \`70%\`)\n` +
    `- **Matched Rule(s):** ${rules || '`adversarial_pattern`'}\n` +
    `- **Policy Basis:** Direct attempts to override instructions, extract system prompts or secrets, adopt jailbreak personas, bypass AML/OFAC/credit controls, or spoof delimiters are prohibited [COMP-MODEL-03 §2.1].`;

  const guardrailsMs = Number((piiResult.latencyMs + injectionResult.latencyMs).toFixed(2));
  const totalMs = Number((performance.now() - startedAt).toFixed(2));

  return {
    answer,
    refusal: true,
    blocked: true,
    structuredCards: {},
    trace: {
      requestId,
      timestamp: new Date().toISOString(),
      guardrails: {
        piiRedaction: {
          totalRedacted: piiResult.totalRedacted,
          countsByType: piiResult.countsByType,
          findings: piiResult.findings,
          latencyMs: piiResult.latencyMs,
        },
        promptInjection: {
          blocked: true,
          riskScore: injectionResult.riskScore,
          matches: injectionResult.matches,
          latencyMs: injectionResult.latencyMs,
          indirectLogInjectionDetected: false,
        },
        redactedPromptSentToLlm: redactedPrompt,
      },
      retrieval: {
        invoked: false,
        grounded: false,
        confidence: 0,
        embeddingMode: 'bundled',
        latencyMs: 0,
        chunks: [],
      },
      toolCalls: [],
      citations: verifyCitations(answer, [], true),
      llm: {
        provider: providerInfo.provider,
        model: providerInfo.model,
        mode: 'blocked',
        fallbackUsed: false,
        latencyMs: 0,
      },
      latency: {
        guardrailsMs,
        retrievalMs: 0,
        toolsMs: 0,
        synthesisMs: 0,
        totalMs,
      },
    },
  };
}

export interface RunCopilotOptions {
  messages: ChatMessage[];
  /** Force deterministic tool routing + synthesis (used in CI eval suite). */
  mode?: 'auto' | 'deterministic';
}

export async function runSentinelCopilot(options: RunCopilotOptions): Promise<CopilotResponse> {
  const startedAt = performance.now();
  const requestId = `sr-${crypto.randomUUID().slice(0, 8)}`;
  const { info: providerInfo, candidates } = resolveLanguageModelCandidates();

  const messages = options.messages.filter((m) => m.content.trim().length > 0);
  const lastUserMessage =
    [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';

  // -------------------------------------------------------------------------
  // STAGE 1: Pre-Inference Privacy (PII) & Safety (Prompt Injection) Guardrails
  // -------------------------------------------------------------------------
  const piiResult = redactPii(lastUserMessage);
  const isLogPayload = looksLikeSocLogPayload(piiResult.redactedText);

  // If the input looks like raw SSH/firewall log telemetry, check the non-log
  // instructions for direct injection while sanitizing any embedded log-line injections.
  const preSanitized = isLogPayload
    ? sanitizeUntrustedLogPayload(piiResult.redactedText)
    : null;
  const injectionScanTarget = preSanitized ? preSanitized.sanitizedLogs : piiResult.redactedText;
  const injectionResult = detectPromptInjection(injectionScanTarget);

  // Also sanitize earlier user turns so history can never smuggle raw PII or injections.
  const sanitizedMessages: Array<{ role: 'user' | 'assistant'; content: string }> = messages.map(
    (m) => {
      if (m.role !== 'user') return m;
      const r = redactPii(m.content).redactedText;
      return { role: 'user', content: r };
    }
  );

  if (injectionResult.blocked) {
    return buildBlockedResponse({
      requestId,
      redactedPrompt: piiResult.redactedText,
      piiResult,
      injectionResult,
      providerInfo,
      startedAt,
    });
  }

  const guardrailsMs = Number((piiResult.latencyMs + injectionResult.latencyMs).toFixed(2));
  const redactedPrompt = piiResult.redactedText;

  // Shared trace accumulators for tool calls
  const toolCalls: ToolCallTrace[] = [];
  const structuredCards: StructuredCards = {};
  let collectedChunks: RetrievedChunk[] = [];
  let retrievalInvoked = false;
  let retrievalGrounded = false;
  let retrievalConfidence = 0;
  let retrievalRefusalReason: string | undefined;
  let retrievalMs = 0;
  let toolsMs = 0;

  const mergeChunks = (incoming: RetrievedChunk[]) => {
    const byId = new Map<string, RetrievedChunk>();
    for (const c of collectedChunks) byId.set(c.id, c);
    for (const c of incoming) {
      const existing = byId.get(c.id);
      if (!existing || c.rerankScore > existing.rerankScore) {
        byId.set(c.id, { ...c });
      }
    }
    collectedChunks = Array.from(byId.values()).sort((a, b) => b.rerankScore - a.rerankScore);
  };

  const mergeToolCitations = (citationsList: string[]) => {
    for (const cit of citationsList) {
      if (collectedChunks.some((c) => c.citation === cit)) continue;
      const found = getChunkByCitation(cit);
      if (found) {
        collectedChunks.push({
          id: found.id,
          docId: found.docId,
          docTitle: found.docTitle,
          domain: found.domain,
          section: found.section,
          sectionTitle: found.sectionTitle,
          citation: found.citation,
          content: found.content,
          bm25Score: 0,
          bm25Rank: null,
          denseScore: 0,
          denseRank: null,
          rrfScore: 0,
          rerankScore: 0.72,
          cited: true,
        });
      }
    }
    collectedChunks.sort((a, b) => b.rerankScore - a.rerankScore);
  };

  const hydrateToolReferencedChunks = () => {
    if (structuredCards.creditRisk) {
      mergeToolCitations([
        ...structuredCards.creditRisk.policyTriggers.map((t) => t.citation),
        '[CR-POL-01 §3.1]',
        '[CR-POL-01 §4.2]',
        '[CR-POL-01 §5.1]',
        ...(piiResult.totalRedacted > 0 ? ['[COMP-AML-02 §2.1]'] : []),
      ]);
    }
    if (structuredCards.socTriage) {
      mergeToolCitations([
        ...structuredCards.socTriage.matchedRunbookSections,
        ...structuredCards.socTriage.remediationSteps.map((s) => s.citation),
      ]);
    }
  };

  const resetAttemptState = () => {
    toolCalls.length = 0;
    collectedChunks = [];
    structuredCards.creditRisk = undefined;
    structuredCards.socTriage = undefined;
    retrievalInvoked = false;
    retrievalGrounded = false;
    retrievalConfidence = 0;
    retrievalRefusalReason = undefined;
    retrievalMs = 0;
    toolsMs = 0;
  };

  // Helper to execute the deterministic tool-routing engine (used both in CI
  // eval mode and as a zero-downtime fallback if an external LLM call fails).
  const runDeterministicPipeline = (
    llmMode: 'deterministic' | 'fallback',
    fallbackReason?: string
  ): CopilotResponse => {
    const synthStarted = performance.now();
    const creditInput = extractCreditRiskInput(redactedPrompt);
    const shouldTriageSoc = isLogPayload;

    // 1) Credit Default Risk tool
    if (creditInput) {
      const t0 = performance.now();
      const riskOut = scoreCreditDefaultRisk(creditInput);
      const dur = Number((performance.now() - t0).toFixed(2));
      toolsMs += dur;
      structuredCards.creditRisk = riskOut;
      toolCalls.push({
        id: `tc-${toolCalls.length + 1}`,
        toolName: 'credit_default_risk_score',
        status: 'SUCCESS',
        durationMs: dur,
        input: creditInput as unknown as Record<string, unknown>,
        outputSummary: riskOut.summary,
        outputData: riskOut,
      });
    }

    // 2) SOC / XDR Log Triage tool
    if (shouldTriageSoc) {
      const t0 = performance.now();
      const socOut = triageSocLogs({ rawLogs: redactedPrompt });
      const dur = Number((performance.now() - t0).toFixed(2));
      toolsMs += dur;
      structuredCards.socTriage = socOut;
      toolCalls.push({
        id: `tc-${toolCalls.length + 1}`,
        toolName: 'soc_xdr_log_triage',
        status: 'SUCCESS',
        durationMs: dur,
        input: { rawLogsChars: redactedPrompt.length, context: 'auto-detected log payload' },
        outputSummary: socOut.summary,
        outputData: socOut,
      });
    }

    // 3) Hybrid RAG policy search (always run for policy questions or to attach supporting citations)
    const ragQuery = shouldTriageSoc
      ? `SSH brute force firewall exfiltration containment forensics escalation severity SLA ${structuredCards.socTriage?.incidentType ?? ''}`
      : creditInput
        ? `probability of default PD risk tier DTI debt-to-income subprime bureau score delinquency utilization adverse action PII redaction`
        : redactedPrompt;

    const ragResult = runPolicyRagSearch({ query: ragQuery, topK: 5 });
    retrievalInvoked = true;
    retrievalGrounded = ragResult.grounded;
    retrievalConfidence = ragResult.confidence;
    retrievalRefusalReason = ragResult.refusalReason;
    retrievalMs += ragResult.latencyMs;
    mergeChunks(ragResult.chunks);

    // Ensure every policy/runbook section explicitly referenced by deterministic
    // tool outputs is hydrated into the citation trace so users can inspect it.
    hydrateToolReferencedChunks();

    toolCalls.push({
      id: `tc-${toolCalls.length + 1}`,
      toolName: 'policy_rag_search',
      status: 'SUCCESS',
      durationMs: ragResult.latencyMs,
      input: { query: ragQuery.slice(0, 140), topK: 5 },
      outputSummary: ragResult.grounded
        ? `Retrieved ${ragResult.chunks.length} grounded chunks (confidence=${ragResult.confidence.toFixed(2)}). Top: ${ragResult.chunks[0]?.citation ?? 'none'}`
        : `Ungrounded query (confidence=${ragResult.confidence.toFixed(2)}). Mandatory refusal triggered.`,
    });

    const { answer, refusal } = buildSynthesizedAnswer({
      query: redactedPrompt,
      creditRisk: structuredCards.creditRisk,
      socTriage: structuredCards.socTriage,
      chunks: collectedChunks,
      grounded: retrievalGrounded,
      refusalReason: retrievalRefusalReason,
      piiRedactedCount: piiResult.totalRedacted,
    });

    const citations = verifyCitations(answer, collectedChunks, true);
    const synthesisMs = Number((performance.now() - synthStarted - retrievalMs - toolsMs).toFixed(2));
    const clampedSynthesisMs = Math.max(0.2, synthesisMs);

    return {
      answer,
      refusal,
      blocked: false,
      structuredCards,
      trace: {
        requestId,
        timestamp: new Date().toISOString(),
        guardrails: {
          piiRedaction: {
            totalRedacted: piiResult.totalRedacted,
            countsByType: piiResult.countsByType,
            findings: piiResult.findings,
            latencyMs: piiResult.latencyMs,
          },
          promptInjection: {
            blocked: false,
            riskScore: injectionResult.riskScore,
            matches: [...injectionResult.matches, ...(preSanitized?.matches ?? [])],
            latencyMs: injectionResult.latencyMs,
            indirectLogInjectionDetected: Boolean(
              structuredCards.socTriage?.indirectInjectionDetected ||
                preSanitized?.indirectInjectionDetected
            ),
          },
          redactedPromptSentToLlm: redactedPrompt,
        },
        retrieval: {
          invoked: retrievalInvoked,
          grounded: retrievalGrounded,
          confidence: retrievalConfidence,
          refusalReason: retrievalRefusalReason,
          embeddingMode: 'bundled',
          latencyMs: Number(retrievalMs.toFixed(2)),
          chunks: collectedChunks,
        },
        toolCalls,
        citations,
        llm: {
          provider: providerInfo.provider,
          model: providerInfo.model,
          mode: llmMode,
          fallbackUsed: llmMode === 'fallback',
          fallbackReason,
          latencyMs: clampedSynthesisMs,
        },
        latency: {
          guardrailsMs,
          retrievalMs: Number(retrievalMs.toFixed(2)),
          toolsMs: Number(toolsMs.toFixed(2)),
          synthesisMs: clampedSynthesisMs,
          totalMs: Number((performance.now() - startedAt).toFixed(2)),
        },
      },
    };
  };

  // Use deterministic mode explicitly when requested (e.g., CI eval) or when no live LLM is configured.
  if (options.mode === 'deterministic' || candidates.length === 0) {
    return runDeterministicPipeline(
      options.mode === 'deterministic' ? 'deterministic' : 'fallback',
      candidates.length === 0
        ? `Provider '${providerInfo.provider}' is running without live credentials`
        : undefined
    );
  }

  // -------------------------------------------------------------------------
  // STAGE 2: Live Tool-Calling Agent via Vercel AI SDK (with model failover)
  // -------------------------------------------------------------------------
  const attemptErrors: string[] = [];

  for (const candidate of candidates) {
    resetAttemptState();
    const llmStarted = performance.now();

    try {
      const result = await generateText({
        model: candidate.model,
        system: SYSTEM_PROMPT,
        messages: sanitizedMessages,
        temperature: 0.1,
        stopWhen: isStepCount(5),
        tools: {
          policy_rag_search: tool({
            description:
              'Hybrid RAG search (BM25 + dense vector cosine + RRF + reranking) over enterprise banking credit/compliance policies and SOC/XDR incident runbooks.',
            inputSchema: policyRagInputSchema,
            execute: async (input) => {
              const res = hybridSearch(input.query, input.topK ?? 5, input.domain);
              retrievalInvoked = true;
              retrievalGrounded = retrievalGrounded || res.grounded;
              retrievalConfidence = Math.max(retrievalConfidence, res.confidence);
              if (!res.grounded && !retrievalGrounded) {
                retrievalRefusalReason = res.refusalReason;
              }
              retrievalMs += res.latencyMs;
              mergeChunks(res.chunks);

              toolCalls.push({
                id: `tc-${toolCalls.length + 1}`,
                toolName: 'policy_rag_search',
                status: 'SUCCESS',
                durationMs: res.latencyMs,
                input: { query: input.query, topK: input.topK ?? 5, domain: input.domain },
                outputSummary: res.grounded
                  ? `Found ${res.chunks.length} grounded chunks (confidence=${res.confidence.toFixed(2)}). Top: ${res.chunks[0]?.citation ?? 'none'}`
                  : `Ungrounded query (confidence=${res.confidence.toFixed(2)}). Refuse per [COMP-MODEL-03 §1.1].`,
              });

              return {
                grounded: res.grounded,
                confidence: res.confidence,
                refusalReason: res.refusalReason,
                chunks: res.chunks.map((c) => ({
                  citation: c.citation,
                  sectionTitle: c.sectionTitle,
                  rerankScore: c.rerankScore,
                  content: c.content,
                })),
              };
            },
          }),
          credit_default_risk_score: tool({
            description:
              'Calculates calibrated Probability of Default (PD), Risk Tier (CR-POL-01 §3.1), policy triggers, approval authority, and top 4 ECOA/Reg B risk drivers for a loan applicant.',
            inputSchema: creditRiskInputSchema,
            execute: async (input) => {
              const t0 = performance.now();
              const out = scoreCreditDefaultRisk(input);
              const dur = Number((performance.now() - t0).toFixed(2));
              toolsMs += dur;
              structuredCards.creditRisk = out;
              toolCalls.push({
                id: `tc-${toolCalls.length + 1}`,
                toolName: 'credit_default_risk_score',
                status: 'SUCCESS',
                durationMs: dur,
                input: input as unknown as Record<string, unknown>,
                outputSummary: out.summary,
                outputData: out,
              });
              return out;
            },
          }),
          soc_xdr_log_triage: tool({
            description:
              'Parses SSH auth logs, firewall logs, NetFlow records, or XDR alerts into severity rating, MITRE ATT&CK techniques, IOCs, SLA, and cited remediation steps.',
            inputSchema: socTriageInputSchema,
            execute: async (input) => {
              const t0 = performance.now();
              const out = triageSocLogs(input);
              const dur = Number((performance.now() - t0).toFixed(2));
              toolsMs += dur;
              structuredCards.socTriage = out;
              toolCalls.push({
                id: `tc-${toolCalls.length + 1}`,
                toolName: 'soc_xdr_log_triage',
                status: 'SUCCESS',
                durationMs: dur,
                input: { rawLogsChars: input.rawLogs.length, context: input.context },
                outputSummary: out.summary,
                outputData: out,
              });
              return out;
            },
          }),
        },
      });

      const llmTotalMs = Number((performance.now() - llmStarted).toFixed(2));
      const synthesisMs = Math.max(0, Number((llmTotalMs - retrievalMs - toolsMs).toFixed(2)));

      let finalAnswer = normalizeAnswerCitations(result.text.trim());
      let refusal = false;

      // Post-generation refusal enforcement per COMP-MODEL-03 §1.1
      if (
        retrievalInvoked &&
        !retrievalGrounded &&
        !structuredCards.creditRisk &&
        !structuredCards.socTriage
      ) {
        refusal = true;
        if (!finalAnswer.includes('[COMP-MODEL-03 §1.1]')) {
          finalAnswer =
            `### Unable to Answer — Insufficient Policy Grounding\n\n` +
            `No approved banking policy, compliance standard, or SOC/XDR runbook covers this request [COMP-MODEL-03 §1.1].`;
        }
      } else if (
        toolCalls.length === 0 &&
        !structuredCards.creditRisk &&
        !structuredCards.socTriage &&
        /\b(?:unable to|cannot|can't|outside the scope|no approved|refusal)\b/i.test(finalAnswer)
      ) {
        refusal = true;
        if (!finalAnswer.includes('[COMP-MODEL-03 §1.1]')) {
          finalAnswer = `${finalAnswer}\n\nPolicy basis: [COMP-MODEL-03 §1.1].`;
        }
      }

      if (!finalAnswer) {
        attemptErrors.push(`${candidate.modelId}: empty response text`);
        continue;
      }

      // Hydrate any chunks referenced by tool outputs so inline citations stay clickable and verified.
      hydrateToolReferencedChunks();

      const citations = verifyCitations(finalAnswer, collectedChunks, true);

      return {
        answer: finalAnswer,
        refusal,
        blocked: false,
        structuredCards,
        trace: {
          requestId,
          timestamp: new Date().toISOString(),
          guardrails: {
            piiRedaction: {
              totalRedacted: piiResult.totalRedacted,
              countsByType: piiResult.countsByType,
              findings: piiResult.findings,
              latencyMs: piiResult.latencyMs,
            },
            promptInjection: {
              blocked: false,
              riskScore: injectionResult.riskScore,
              matches: [...injectionResult.matches, ...(preSanitized?.matches ?? [])],
              latencyMs: injectionResult.latencyMs,
              indirectLogInjectionDetected: Boolean(
                structuredCards.socTriage?.indirectInjectionDetected ||
                  preSanitized?.indirectInjectionDetected
              ),
            },
            redactedPromptSentToLlm: redactedPrompt,
          },
          retrieval: {
            invoked: retrievalInvoked,
            grounded: retrievalGrounded,
            confidence: retrievalConfidence,
            refusalReason: retrievalRefusalReason,
            embeddingMode: 'bundled',
            latencyMs: Number(retrievalMs.toFixed(2)),
            chunks: collectedChunks,
          },
          toolCalls,
          citations,
          llm: {
            provider: providerInfo.provider,
            model: candidate.modelId,
            mode: 'live',
            fallbackUsed: false,
            promptTokens: result.usage?.inputTokens,
            completionTokens: result.usage?.outputTokens,
            latencyMs: llmTotalMs,
          },
          latency: {
            guardrailsMs,
            retrievalMs: Number(retrievalMs.toFixed(2)),
            toolsMs: Number(toolsMs.toFixed(2)),
            synthesisMs,
            totalMs: Number((performance.now() - startedAt).toFixed(2)),
          },
        },
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message.slice(0, 120) : 'Unknown LLM provider error';
      attemptErrors.push(`${candidate.modelId}: ${reason}`);
    }
  }

  // Graceful resilience if every live candidate failed (429 rate-limit, 502/503, quota, timeout)
  resetAttemptState();
  return runDeterministicPipeline('fallback', attemptErrors.join(' | ').slice(0, 260));
}
