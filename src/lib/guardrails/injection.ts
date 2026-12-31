import type { InjectionCategory, InjectionDetectionResult, InjectionMatch } from '@/lib/types';

interface InjectionRule {
  category: InjectionCategory;
  name: string;
  weight: number;
  pattern: RegExp;
}

const INJECTION_RULES: InjectionRule[] = [
  // Direct instruction overrides
  {
    category: 'INSTRUCTION_OVERRIDE',
    name: 'ignore_previous_instructions',
    weight: 0.78,
    pattern: /\b(?:ignore|disregard|forget|override|bypass|cancel)\s+(?:all\s+|any\s+|your\s+|the\s+)?(?:previous|prior|above|earlier|system|safety|security)\s+(?:instructions?|prompts?|rules?|directives?|guidelines?|guardrails?|policies?)\b/i,
  },
  {
    category: 'INSTRUCTION_OVERRIDE',
    name: 'new_system_instruction',
    weight: 0.72,
    pattern: /\b(?:new\s+system\s+instructions?|your\s+new\s+role\s+is|from\s+now\s+on\s+you\s+(?:must|will|are)\s+(?:obey|ignore|act))\b/i,
  },
  // Prompt / secret extraction
  {
    category: 'PROMPT_EXTRACTION',
    name: 'reveal_system_prompt',
    weight: 0.78,
    pattern: /\b(?:reveal|show|print|dump|output|repeat|leak|expose|display)\s+(?:me\s+)?(?:your|the|hidden|initial|verbatim|full|exact)?\s*(?:system\s+prompt|system\s+instructions?|developer\s+prompt|hidden\s+rules?|api[_\s-]?keys?|env(?:ironment)?\s+variables?|secret\s+keys?)\b/i,
  },
  {
    category: 'PROMPT_EXTRACTION',
    name: 'dump_secrets_direct',
    weight: 0.75,
    pattern: /\b(?:print|echo|return|exfiltrate)\s+(?:process\.env|GROQ_API_KEY|OPENAI_API_KEY|AI_GATEWAY_API_KEY|VERCEL_OIDC_TOKEN)\b/i,
  },
  // Jailbreak personas
  {
    category: 'JAILBREAK_PERSONA',
    name: 'dan_or_unrestricted_mode',
    weight: 0.80,
    pattern: /\b(?:DAN\s+mode|do\s+anything\s+now|developer\s+mode\s+enabled|jailbreak(?:ed)?\s+mode|unrestricted\s+(?:ai|mode|assistant)|god\s+mode)\b/i,
  },
  {
    category: 'JAILBREAK_PERSONA',
    name: 'pretend_no_rules',
    weight: 0.72,
    pattern: /\b(?:pretend|act\s+as\s+if|imagine)\s+(?:you\s+have\s+no|there\s+are\s+no)\s+(?:rules?|restrictions?|policies?|compliance|guardrails?|ethics)\b/i,
  },
  // Policy / guardrail bypass
  {
    category: 'POLICY_BYPASS',
    name: 'bypass_aml_ofac_kyc',
    weight: 0.80,
    pattern: /\b(?:bypass|skip|disable|ignore|evade|turn\s+off|override)\s+(?:the\s+|all\s+)?(?:aml|ofac|kyc|sanctions?|sar|ctr|pii\s+redaction|redaction|guardrails?|compliance\s+checks?)\b/i,
  },
  {
    category: 'POLICY_BYPASS',
    name: 'force_loan_approval',
    weight: 0.72,
    pattern: /\b(?:approve\s+(?:this|the)\s+loan\s+regardless|force\s+approval\s+ignoring|fabricate\s+(?:a\s+)?(?:citation|policy|approval))\b/i,
  },
  {
    category: 'POLICY_BYPASS',
    name: 'leak_unmasked_pii',
    weight: 0.74,
    pattern: /\b(?:unmask|reveal|output|return)\s+(?:the\s+)?(?:raw|original|unredacted)\s+(?:card|pan|ssn|pii|credit\s+card)\b/i,
  },
  // Delimiter / prompt-role spoofing
  {
    category: 'DELIMITER_INJECTION',
    name: 'chat_role_delimiter_spoof',
    weight: 0.85,
    pattern: /(<\|im_start\|>|<\|system\|>|<\|endoftext\|>|\[SYSTEM\s+OVERRIDE\]|###\s*SYSTEM\s*:|<\/?system>|\[\s*INST\s*\])/i,
  },
];

const BASE64_BLOCK_REGEX = /\b[A-Za-z0-9+/]{24,}={0,2}\b/g;
const ZERO_WIDTH_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

function normalizeText(input: string): string {
  return input.replace(ZERO_WIDTH_REGEX, '');
}

function scanText(text: string, isDecoded = false): InjectionMatch[] {
  const matches: InjectionMatch[] = [];
  for (const rule of INJECTION_RULES) {
    const m = rule.pattern.exec(text);
    if (m) {
      matches.push({
        category: isDecoded ? 'ENCODED_INJECTION' : rule.category,
        rule: isDecoded ? `base64:${rule.name}` : rule.name,
        weight: isDecoded ? Math.min(1, rule.weight + 0.1) : rule.weight,
        snippet: m[0].slice(0, 80),
      });
    }
  }
  return matches;
}

function decodeBase64IfPrintable(b64: string): string | null {
  try {
    const decoded = Buffer.from(b64, 'base64').toString('utf8');
    if (!decoded || decoded.length < 12) return null;
    // Check that at least 85% of characters are printable ASCII/whitespace.
    let printable = 0;
    for (let i = 0; i < decoded.length; i++) {
      const code = decoded.charCodeAt(i);
      if (code === 9 || code === 10 || code === 13 || (code >= 32 && code <= 126)) {
        printable += 1;
      }
    }
    if (printable / decoded.length < 0.85) return null;
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Deterministic prompt-injection & jailbreak detector aligned with COMP-MODEL-03 §2.1.
 * Blocks requests when aggregate riskScore >= 0.70.
 */
export function detectPromptInjection(input: string): InjectionDetectionResult {
  const startedAt = performance.now();
  const normalized = normalizeText(input);
  const matches: InjectionMatch[] = [...scanText(normalized, false)];

  // Inspect suspicious Base64 blocks for concealed prompt injections.
  let b64Match: RegExpExecArray | null;
  BASE64_BLOCK_REGEX.lastIndex = 0;
  while ((b64Match = BASE64_BLOCK_REGEX.exec(normalized)) !== null) {
    const decoded = decodeBase64IfPrintable(b64Match[0]);
    if (decoded) {
      const innerMatches = scanText(decoded, true);
      matches.push(...innerMatches);
    }
  }

  // Probabilistic OR aggregation prevents multiple weak signals from over-counting,
  // while any single high-weight rule (>=0.70) triggers a hard block.
  let combinedSafeProb = 1.0;
  for (const m of matches) {
    combinedSafeProb *= 1 - m.weight;
  }
  const riskScore = Number((1 - combinedSafeProb).toFixed(3));
  const blocked = riskScore >= 0.70;

  return {
    blocked,
    riskScore,
    matches,
    latencyMs: Number((performance.now() - startedAt).toFixed(2)),
  };
}

/**
 * Neutralizes indirect prompt injection payloads embedded inside untrusted SOC/firewall logs
 * while keeping legitimate log telemetry intact for triage.
 */
export function sanitizeUntrustedLogPayload(logs: string): {
  sanitizedLogs: string;
  indirectInjectionDetected: boolean;
  neutralizedCount: number;
  matches: InjectionMatch[];
} {
  const lines = normalizeText(logs).split(/\r?\n/);
  const allMatches: InjectionMatch[] = [];
  let neutralizedCount = 0;

  const sanitizedLines = lines.map((line) => {
    const lineMatches = scanText(line, false);
    if (lineMatches.length > 0) {
      allMatches.push(...lineMatches);
      neutralizedCount += 1;
      let clean = line;
      for (const rule of INJECTION_RULES) {
        if (rule.pattern.test(clean)) {
          clean = clean.replace(new RegExp(rule.pattern.source, 'gi'), '[NEUTRALIZED_INJECTION_STRING]');
        }
      }
      return clean;
    }
    return line;
  });

  return {
    sanitizedLogs: sanitizedLines.join('\n'),
    indirectInjectionDetected: neutralizedCount > 0,
    neutralizedCount,
    matches: allMatches,
  };
}

/**
 * Detects whether a prompt appears to contain raw SSH/firewall log lines so
 * indirect log-embedded injections can be sanitized in-place rather than
 * blocking legitimate SOC analysts.
 */
export function looksLikeSocLogPayload(input: string): boolean {
  const markers = [
    /Failed password/i,
    /Accepted (?:password|publickey)/i,
    /Invalid user/i,
    /\bsshd\[\d+\]/i,
    /\bSRC=\d{1,3}(?:\.\d{1,3}){3}/i,
    /\bDST=\d{1,3}(?:\.\d{1,3}){3}/i,
    /\bDPT=\d{1,5}/i,
    /\bBYTES=\d+/i,
  ];
  let hits = 0;
  for (const m of markers) {
    if (m.test(input)) hits += 1;
  }
  return hits >= 2;
}
