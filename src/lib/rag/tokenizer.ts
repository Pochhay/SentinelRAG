// Domain-aware tokenizer with lightweight stemming and semantic synonym expansion.

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'at', 'by',
  'for', 'with', 'about', 'against', 'between', 'into', 'through', 'during',
  'before', 'after', 'above', 'below', 'to', 'from', 'up', 'down', 'in', 'out',
  'on', 'off', 'over', 'under', 'again', 'further', 'once', 'here', 'there',
  'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more', 'most',
  'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so',
  'than', 'too', 'very', 'can', 'will', 'just', 'should', 'now', 'is', 'are',
  'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does',
  'did', 'what', 'which', 'who', 'whom', 'this', 'that', 'these', 'those', 'of',
  'as', 'it', 'its', 'they', 'them', 'their', 'we', 'our', 'you', 'your', 'me',
  'my', 'tell', 'explain', 'please', 'give', 'show', 'list', 'need', 'want',
  'would', 'could', 'must', 'may', 'might', 'shall', 'per', 'via', 'also',
]);

// Lightweight domain synonym map used to boost dense concept similarity
// without altering exact BM25 lexical matching.
export const DOMAIN_SYNONYMS: Record<string, string[]> = {
  dti: ['debt', 'income', 'leverage', 'ratio', 'obligations'],
  leverage: ['dti', 'debt', 'ratio'],
  fico: ['credit', 'score', 'bureau'],
  score: ['credit', 'bureau', 'tier'],
  subprime: ['640', 'collateral', 'ltv', 'decline'],
  collateral: ['ltv', 'secured', '125'],
  delinquency: ['dpd', 'late', 'missed', 'past', 'due'],
  delinquencies: ['dpd', 'late', 'missed', 'past', 'due'],
  dpd: ['delinquency', 'late', 'past', 'due'],
  utilization: ['revolving', 'balance', '75'],
  rejection: ['decline', 'adverse', 'action', 'denial', 'ecoa'],
  denial: ['decline', 'adverse', 'action', 'ecoa'],
  denied: ['decline', 'adverse', 'action', 'ecoa'],
  explain: ['adverse', 'action', 'ecoa', 'drivers', 'reg'],
  drivers: ['adverse', 'action', 'ecoa', 'explainability'],
  mask: ['redact', 'redaction', 'pii', 'tokenize', 'pci'],
  masking: ['redact', 'redaction', 'pii', 'tokenize', 'pci'],
  redact: ['redaction', 'mask', 'pii', 'pci', 'pan'],
  redacting: ['redaction', 'mask', 'pii', 'pci'],
  privacy: ['pii', 'redaction', 'pci', 'ssn', 'pan'],
  pan: ['card', 'pci', 'pii', 'redaction'],
  ssn: ['social', 'security', 'pii', 'redaction'],
  ollama: ['self-hosted', 'vllm', 'vpc', 'zero-egress', 'residency'],
  vllm: ['self-hosted', 'ollama', 'vpc', 'zero-egress', 'residency'],
  onprem: ['self-hosted', 'ollama', 'vllm', 'vpc', 'residency'],
  sovereignty: ['residency', 'self-hosted', 'vpc', 'zero-egress'],
  local: ['self-hosted', 'ollama', 'vllm', 'zero-egress'],
  sanction: ['ofac', 'sdn', 'watchlist', 'mlro', 'freeze'],
  sanctions: ['ofac', 'sdn', 'watchlist', 'mlro', 'freeze'],
  ofac: ['sanctions', 'mlro', 'freeze', 'pep'],
  pep: ['ofac', 'sanctions', 'mlro', 'watchlist'],
  laundering: ['aml', 'sar', 'ctr', 'edd', 'structuring'],
  aml: ['kyc', 'sar', 'ctr', 'edd', 'structuring'],
  structuring: ['aml', 'sar', 'ctr', '10000'],
  sar: ['suspicious', 'activity', 'aml', '30'],
  ctr: ['currency', 'transaction', '10000', '15'],
  hallucination: ['refusal', 'grounding', 'citation', 'sr', '11-7'],
  refuse: ['refusal', 'unsupported', 'grounding', 'citation'],
  injection: ['jailbreak', 'adversarial', 'override', 'sec-guard-block', 'base64'],
  jailbreak: ['injection', 'adversarial', 'override', 'sec-guard-block'],
  eval: ['evaluation', 'recall', 'gate', 'benchmark', 'accuracy'],
  brute: ['ssh', 'password', 'failed', 'stuffing'],
  bruteforce: ['ssh', 'brute', 'force', 'failed', 'password'],
  stuffing: ['ssh', 'credential', 'failed', 'password'],
  accepted: ['compromise', 'ssh', 'session', 'pkill', 'revoke'],
  forensics: ['forensic', 'evidence', 'auth', 'log', 'lastb', 'sha-256'],
  evidence: ['forensic', 'auth', 'log', 'lastb', 'sha-256', 'vault'],
  exfiltration: ['outbound', '500', '4444', 'c2', 'egress', 'quarantine'],
  exfil: ['exfiltration', 'outbound', '500', '4444', 'c2', 'egress'],
  theft: ['exfiltration', 'outbound', 'egress', 'c2'],
  beacon: ['c2', 'outbound', 'exfiltration', 'sinkhole', 'dns'],
  lateral: ['smb', '445', 'rdp', '3389', 'dmz', 'east-west'],
  sweep: ['port', 'scan', 'syn', '20'],
  quarantine: ['isolation', 'xdr', 'edr', 'egress', 'acl'],
  recover: ['recovery', 'un-quarantine', 'pir', 'rebuild', 'patch'],
  ato: ['account', 'takeover', 'impossible', 'travel', 'mfa', 'fraud'],
  takeover: ['ato', 'account', 'impossible', 'travel', 'fraud', 'wire'],
  retention: ['archive', 'worm', 'years', 'audit'],
  exception: ['approval', 'authority', 'officer', 'committee', 'sla'],
  escalate: ['escalation', 'ciso', 'sla', 'mlro', 'committee'],
  escalation: ['escalate', 'ciso', 'sla', 'mlro', 'committee'],
  breach: ['72', 'ciso', 'regulatory', 'pci', 'gdpr'],
  pd: ['probability', 'default', 'tier', 'scorecard'],
  default: ['pd', 'probability', 'risk', 'tier'],
};

function lightStem(token: string): string {
  if (token.length <= 4) return token;
  if (/^[a-z]+-[a-z0-9-]+$/.test(token)) return token;
  if (/\d/.test(token)) return token;
  if (token.endsWith('ies') && token.length > 5) return token.slice(0, -3) + 'y';
  if (token.endsWith('ing') && token.length > 6) return token.slice(0, -3);
  if (token.endsWith('tions') && token.length > 7) return token.slice(0, -1);
  if (token.endsWith('ed') && token.length > 5) return token.slice(0, -2);
  if (token.endsWith('es') && token.length > 5 && !token.endsWith('ss')) return token.slice(0, -2);
  if (token.endsWith('s') && token.length > 4 && !token.endsWith('ss')) return token.slice(0, -1);
  return token;
}

export function extractRawTokens(text: string): string[] {
  const lower = text.toLowerCase();
  // Preserve policy IDs (cr-pol-01), hyphenated terms (pci-dss, zero-egress),
  // decimal numbers/thresholds (43.0, 11-7), and section markers.
  const matches = lower.match(/[a-z0-9][a-z0-9._-]*/g) ?? [];
  const cleaned: string[] = [];
  for (const raw of matches) {
    const token = raw.replace(/^[._-]+|[._-]+$/g, '');
    if (!token) continue;
    if (token.length === 1 && !/\d/.test(token)) continue;
    cleaned.push(token);
  }
  return cleaned;
}

export function tokenize(text: string): string[] {
  const raw = extractRawTokens(text);
  const out: string[] = [];
  for (const token of raw) {
    if (STOP_WORDS.has(token)) continue;
    // Strip trailing punctuation variants from numbers like "43.0%"
    const normalized = token.replace(/\.$/, '');
    if (!normalized || STOP_WORDS.has(normalized)) continue;
    const stemmed = lightStem(normalized);
    out.push(stemmed);
    // Split compound IDs/hyphenated terms into sub-tokens so both "cr-pol-01" and "pol" match.
    if (normalized.includes('-')) {
      for (const part of normalized.split('-')) {
        if (part.length > 1 && !STOP_WORDS.has(part)) {
          out.push(lightStem(part));
        }
      }
    }
  }
  return out;
}

export function extractBigrams(tokens: string[]): string[] {
  const bigrams: string[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    bigrams.push(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return bigrams;
}

export function expandSemanticTokens(tokens: string[]): Array<{ token: string; weight: number }> {
  const weighted: Array<{ token: string; weight: number }> = [];
  for (const token of tokens) {
    weighted.push({ token, weight: 1.0 });
    const synonyms = DOMAIN_SYNONYMS[token];
    if (synonyms) {
      for (const syn of synonyms) {
        weighted.push({ token: lightStem(syn), weight: 0.55 });
      }
    }
  }
  return weighted;
}
