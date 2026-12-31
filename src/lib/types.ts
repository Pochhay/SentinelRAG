export type Domain = 'banking' | 'secops';

export interface CorpusChunk {
  id: string;
  docId: string;
  docTitle: string;
  docVersion: string;
  domain: Domain;
  section: string;
  sectionTitle: string;
  citation: string;
  keywords: string[];
  content: string;
}

export interface IndexedChunk extends CorpusChunk {
  tokenCount: number;
  termFreq: Record<string, number>;
  embedding: number[];
}

export interface CorpusIndex {
  version: string;
  embeddingDim: number;
  totalDocuments: number;
  totalChunks: number;
  avgDocLength: number;
  docFreq: Record<string, number>;
  documents: Array<{
    docId: string;
    docTitle: string;
    docVersion: string;
    domain: Domain;
    chunkCount: number;
  }>;
  chunks: IndexedChunk[];
}

export interface RetrievedChunk {
  id: string;
  docId: string;
  docTitle: string;
  domain: Domain;
  section: string;
  sectionTitle: string;
  citation: string;
  content: string;
  bm25Score: number;
  bm25Rank: number | null;
  denseScore: number;
  denseRank: number | null;
  rrfScore: number;
  rerankScore: number;
  cited: boolean;
}

export interface HybridSearchResult {
  query: string;
  chunks: RetrievedChunk[];
  grounded: boolean;
  confidence: number;
  refusalReason?: string;
  latencyMs: number;
  embeddingMode: 'bundled' | 'neural';
}

export type PiiType = 'CARD_PAN' | 'SSN' | 'NATIONAL_ID' | 'BANK_ACCOUNT' | 'EMAIL' | 'PHONE';

export interface PiiFinding {
  type: PiiType;
  token: string;
  maskedPreview: string;
  start: number;
  end: number;
}

export interface PiiRedactionResult {
  redactedText: string;
  findings: PiiFinding[];
  countsByType: Record<PiiType, number>;
  totalRedacted: number;
  latencyMs: number;
}

export type InjectionCategory =
  | 'INSTRUCTION_OVERRIDE'
  | 'PROMPT_EXTRACTION'
  | 'JAILBREAK_PERSONA'
  | 'POLICY_BYPASS'
  | 'DELIMITER_INJECTION'
  | 'ENCODED_INJECTION';

export interface InjectionMatch {
  category: InjectionCategory;
  rule: string;
  weight: number;
  snippet: string;
}

export interface InjectionDetectionResult {
  blocked: boolean;
  riskScore: number;
  matches: InjectionMatch[];
  latencyMs: number;
}

export type RiskTier = 'TIER_1_LOW' | 'TIER_2_MODERATE' | 'TIER_3_ELEVATED' | 'TIER_4_HIGH';

export interface RiskDriver {
  feature: string;
  observedValue: string;
  direction: 'INCREASES_RISK' | 'REDUCES_RISK';
  impactScore: number;
  rationale: string;
}

export interface CreditRiskInput {
  creditScore: number;
  annualIncomeUsd: number;
  loanAmountUsd: number;
  debtToIncomeRatio: number;
  creditUtilizationPct: number;
  delinquencies24m: number;
  employmentYears: number;
  loanPurpose?: string;
  collateralCoverageRatio?: number;
}

export interface CreditRiskOutput {
  modelVersion: string;
  probabilityOfDefault: number;
  probabilityOfDefaultPct: string;
  riskTier: RiskTier;
  riskTierLabel: string;
  recommendedAction: string;
  approvalAuthority: string;
  reviewSla: string;
  policyTriggers: Array<{
    citation: string;
    severity: 'HARD_STOP' | 'MANUAL_REVIEW' | 'PASS';
    rule: string;
  }>;
  topRiskDrivers: RiskDriver[];
  summary: string;
}

export type SocSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface SocTriageOutput {
  severity: SocSeverity;
  incidentType: string;
  compromiseConfirmed: boolean;
  indirectInjectionDetected: boolean;
  neutralizedPayloads: number;
  slaWindow: string;
  mitreTechniques: Array<{ id: string; name: string }>;
  iocs: {
    sourceIps: string[];
    destinationIps: string[];
    targetedUsers: string[];
    targetedPorts: number[];
    outboundMegabytes: number;
    failedAuthCount: number;
    acceptedAuthCount: number;
    blockedEvents: number;
  };
  parsedEvents: Array<{
    category: 'SSH_AUTH' | 'FIREWALL' | 'EXFILTRATION' | 'PORT_SCAN' | 'ATO_SIGNAL' | 'INFO';
    severity: SocSeverity;
    summary: string;
  }>;
  remediationSteps: Array<{
    phase: 'CONTAINMENT' | 'FORENSICS' | 'ESCALATION' | 'RECOVERY';
    priority: number;
    action: string;
    citation: string;
  }>;
  matchedRunbookSections: string[];
  summary: string;
}

export interface ToolCallTrace {
  id: string;
  toolName: 'policy_rag_search' | 'credit_default_risk_score' | 'soc_xdr_log_triage';
  status: 'SUCCESS' | 'ERROR';
  durationMs: number;
  input: Record<string, unknown>;
  outputSummary: string;
  outputData?: unknown;
}

export interface CitationVerification {
  cited: string[];
  validCitations: string[];
  invalidCitations: string[];
  citationAccuracy: number;
}

export type LlmProviderId =
  | 'vercel-gateway'
  | 'groq'
  | 'gemini'
  | 'openrouter'
  | 'ollama'
  | 'vllm'
  | 'local-fallback';

export interface SentinelTrace {
  requestId: string;
  timestamp: string;
  guardrails: {
    piiRedaction: {
      totalRedacted: number;
      countsByType: Record<PiiType, number>;
      findings: PiiFinding[];
      latencyMs: number;
    };
    promptInjection: {
      blocked: boolean;
      riskScore: number;
      matches: InjectionMatch[];
      latencyMs: number;
      indirectLogInjectionDetected: boolean;
    };
    redactedPromptSentToLlm: string;
  };
  retrieval: {
    invoked: boolean;
    grounded: boolean;
    confidence: number;
    refusalReason?: string;
    embeddingMode: 'bundled' | 'neural';
    latencyMs: number;
    chunks: RetrievedChunk[];
  };
  toolCalls: ToolCallTrace[];
  citations: CitationVerification;
  llm: {
    provider: LlmProviderId;
    model: string;
    mode: 'live' | 'deterministic' | 'fallback' | 'blocked';
    fallbackUsed: boolean;
    fallbackReason?: string;
    promptTokens?: number;
    completionTokens?: number;
    latencyMs: number;
  };
  latency: {
    guardrailsMs: number;
    retrievalMs: number;
    toolsMs: number;
    synthesisMs: number;
    totalMs: number;
  };
}

export interface StructuredCards {
  creditRisk?: CreditRiskOutput;
  socTriage?: SocTriageOutput;
}

export interface CopilotResponse {
  answer: string;
  refusal: boolean;
  blocked: boolean;
  structuredCards: StructuredCards;
  trace: SentinelTrace;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}
