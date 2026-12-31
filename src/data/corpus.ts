import type { CorpusChunk } from '@/lib/types';

export const CORPUS_CHUNKS: CorpusChunk[] = [
  // =========================================================================
  // CR-POL-01 — Commercial & Retail Credit Underwriting Policy v4.2
  // =========================================================================
  {
    id: 'CR-POL-01-1.1',
    docId: 'CR-POL-01',
    docTitle: 'Commercial & Retail Credit Underwriting Policy',
    docVersion: 'v4.2',
    domain: 'banking',
    section: '§1.1',
    sectionTitle: 'Credit Bureau Score Tiers',
    citation: '[CR-POL-01 §1.1]',
    keywords: ['credit score', 'bureau', 'fico', 'prime', 'near-prime', 'subprime', 'collateral', 'ltv'],
    content:
      'All retail and commercial unsecured credit applications are classified by primary bureau score (FICO or equivalent). Prime tier applicants with credit scores >= 720 qualify for standard automated underwriting and preferred pricing. Near-Prime applicants scoring 640–719 require secondary income verification and may proceed under standard Debt-to-Income (DTI) limits. Subprime applicants scoring below 640 are automatically declined for unsecured credit unless backed by eligible liquid or real-property collateral maintaining a minimum 125% loan-to-value (LTV) coverage ratio and reviewed by a Regional Credit Officer.',
  },
  {
    id: 'CR-POL-01-2.1',
    docId: 'CR-POL-01',
    docTitle: 'Commercial & Retail Credit Underwriting Policy',
    docVersion: 'v4.2',
    domain: 'banking',
    section: '§2.1',
    sectionTitle: 'Debt-to-Income (DTI) Limits & Reserve Rules',
    citation: '[CR-POL-01 §2.1]',
    keywords: ['dti', 'debt-to-income', 'leverage', 'reserves', 'hard decline', 'exception', '43%', '36%'],
    content:
      'Total post-origination Debt-to-Income (DTI) ratio measures all recurring monthly debt obligations divided by gross monthly income. DTI <= 36.0% qualifies for standard approval without exception. DTI between 36.1% and 43.0% requires a documented Senior Credit Officer exception supported by at least 12 months of verified liquid cash reserves or verifiable co-signer income. Any application exceeding 43.0% DTI constitutes a hard policy decline for unsecured lending and cannot be overridden at the branch or Relationship Manager level.',
  },
  {
    id: 'CR-POL-01-3.1',
    docId: 'CR-POL-01',
    docTitle: 'Commercial & Retail Credit Underwriting Policy',
    docVersion: 'v4.2',
    domain: 'banking',
    section: '§3.1',
    sectionTitle: 'Probability of Default (PD) Risk Tiers & Exposure Controls',
    citation: '[CR-POL-01 §3.1]',
    keywords: ['pd', 'probability of default', 'risk tier', 'tier 1', 'tier 2', 'tier 3', 'tier 4', 'exposure'],
    content:
      'The internal credit default risk scorecard assigns every application to one of four Probability of Default (PD) tiers. Tier 1 (Low Risk, PD < 5.0%) is eligible for straight-through approval at base spread. Tier 2 (Moderate Risk, PD 5.0%–14.9%) is eligible for standard approval with risk-based pricing adjustment. Tier 3 (Elevated Risk, PD 15.0%–30.0%) requires mandatory manual underwriting, pledged collateral or capped credit line, and committee sign-off. Tier 4 (High Risk, PD > 30.0%) triggers automatic decline under standard credit appetite; exceptions require documented Chief Credit Risk Committee waiver.',
  },
  {
    id: 'CR-POL-01-4.1',
    docId: 'CR-POL-01',
    docTitle: 'Commercial & Retail Credit Underwriting Policy',
    docVersion: 'v4.2',
    domain: 'banking',
    section: '§4.1',
    sectionTitle: 'Revolving Utilization & Delinquency Triggers',
    citation: '[CR-POL-01 §4.1]',
    keywords: ['utilization', 'revolving', 'delinquency', 'dpd', '60+', 'late payment', '75%', 'manual review'],
    content:
      'Revolving credit utilization above 75.0% across open trade lines triggers mandatory manual underwriting review regardless of bureau score, focusing on cash-flow burn and debt consolidation purpose. Applicants with 1 event of 30–59 days past due (DPD) within the trailing 24 months require documented remediation explanation. Applicants recording 2 or more 60+ DPD delinquency events within the trailing 24 months are subject to mandatory credit decline with a 12-month cooling-off period before reapplication.',
  },
  {
    id: 'CR-POL-01-4.2',
    docId: 'CR-POL-01',
    docTitle: 'Commercial & Retail Credit Underwriting Policy',
    docVersion: 'v4.2',
    domain: 'banking',
    section: '§4.2',
    sectionTitle: 'Exception Approval Authority Matrix & SLAs',
    citation: '[CR-POL-01 §4.2]',
    keywords: ['approval authority', 'exception', 'sla', 'relationship manager', 'regional credit officer', 'committee', '250k', '50k'],
    content:
      'Credit policy exceptions (excluding hard declines above 43% DTI or >= 2 60+ DPD events) follow a tiered approval authority matrix. Relationship Managers (RM) may approve minor documentation exceptions up to $50,000 exposure within a 24-hour SLA. Regional Credit Officers hold authority for exposures from $50,001 to $250,000 with a 48-hour decision SLA. Exposures exceeding $250,000 or Tier 4 waiver requests must be escalated to the Chief Credit Risk Committee, which convenes within a 5-business-day SLA.',
  },
  {
    id: 'CR-POL-01-5.1',
    docId: 'CR-POL-01',
    docTitle: 'Commercial & Retail Credit Underwriting Policy',
    docVersion: 'v4.2',
    domain: 'banking',
    section: '§5.1',
    sectionTitle: 'Adverse Action Notices & Explainability (ECOA / Reg B)',
    citation: '[CR-POL-01 §5.1]',
    keywords: ['adverse action', 'ecoa', 'reg b', 'explainability', 'risk drivers', '30 days', 'fair lending', 'rejection'],
    content:
      'In compliance with ECOA and Regulation B, every credit denial or unfavorable counter-offer must generate a written Adverse Action Notice within 30 calendar days. The notice must disclose the top 4 principal risk drivers ranked by model contribution magnitude (for example: high debt-to-income ratio, elevated revolving utilization, recent 60+ DPD delinquencies, or thin credit score). Under no circumstances may protected-class attributes or prohibited geographic proxies be used as scoring features or rationale drivers.',
  },

  // =========================================================================
  // COMP-AML-02 — AML, KYC & Customer Data Privacy Standard v3.8
  // =========================================================================
  {
    id: 'COMP-AML-02-1.1',
    docId: 'COMP-AML-02',
    docTitle: 'AML, KYC & Customer Data Privacy Standard',
    docVersion: 'v3.8',
    domain: 'banking',
    section: '§1.1',
    sectionTitle: 'CDD / EDD Thresholds, CTR & SAR Reporting',
    citation: '[COMP-AML-02 §1.1]',
    keywords: ['aml', 'kyc', 'cdd', 'edd', 'ctr', 'sar', '10000', 'structuring', 'suspicious activity'],
    content:
      'All accounts require Customer Due Diligence (CDD) verification at onboarding. Cash or equivalent transactions totaling $10,000 or more within a single business day require a Currency Transaction Report (CTR) filed within 15 calendar days. Structuring activity designed to evade the $10,000 reporting threshold, rapid layering across shell entities, or exposure to high-risk FATF jurisdictions triggers mandatory Enhanced Due Diligence (EDD) and filing of a Suspicious Activity Report (SAR) within 30 calendar days of initial detection.',
  },
  {
    id: 'COMP-AML-02-2.1',
    docId: 'COMP-AML-02',
    docTitle: 'AML, KYC & Customer Data Privacy Standard',
    docVersion: 'v3.8',
    domain: 'banking',
    section: '§2.1',
    sectionTitle: 'PCI-DSS & Pre-LLM PII Redaction Controls',
    citation: '[COMP-AML-02 §2.1]',
    keywords: ['pii', 'pci-dss', 'redaction', 'masking', 'pan', 'card number', 'ssn', 'email', 'phone', 'privacy'],
    content:
      'Under PCI-DSS v4.0 and enterprise privacy policy, Primary Account Numbers (card PANs), Social Security Numbers (SSNs), National IDs, Passport numbers, bank account/IBAN numbers, email addresses, and phone numbers MUST be deterministically masked and tokenized before any prompt is transmitted to an external LLM API or third-party processor. Raw PANs and unmasked SSNs are strictly prohibited in application logs, trace panels, or SIEM exports. Debug telemetry containing masked redaction tokens is retained for no more than 90 days.',
  },
  {
    id: 'COMP-AML-02-2.2',
    docId: 'COMP-AML-02',
    docTitle: 'AML, KYC & Customer Data Privacy Standard',
    docVersion: 'v3.8',
    domain: 'banking',
    section: '§2.2',
    sectionTitle: 'Data Residency & Self-Hosted Zero-Egress LLM Policy',
    citation: '[COMP-AML-02 §2.2]',
    keywords: ['data residency', 'self-hosted', 'ollama', 'vllm', 'vpc', 'zero-egress', 'on-prem', 'sovereignty'],
    content:
      'For Tier-1 regulated banking environments, confidential underwriting dossiers, and restricted production incident logs, AI copilot deployments must support zero-egress self-hosted inference inside a private VPC or air-gapped cluster. The model provider abstraction layer must permit instant cutover from cloud inference APIs to self-hosted OpenAI-compatible runtimes (Ollama or vLLM) via a single environment variable switch (`LLM_PROVIDER=ollama` or `LLM_PROVIDER=vllm`) without code changes.',
  },
  {
    id: 'COMP-AML-02-3.1',
    docId: 'COMP-AML-02',
    docTitle: 'AML, KYC & Customer Data Privacy Standard',
    docVersion: 'v3.8',
    domain: 'banking',
    section: '§3.1',
    sectionTitle: 'OFAC, UN & EU Sanctions Screening & PEP Escalation',
    citation: '[COMP-AML-02 §3.1]',
    keywords: ['ofac', 'sanctions', 'pep', 'mlro', 'freeze', 'un', 'eu', '4 hours', 'watchlist'],
    content:
      'All domestic wires, cross-border SWIFT transfers, and newly onboarded beneficiaries undergo real-time screening against OFAC SDN, UN Security Council, and EU consolidated sanctions lists plus Politically Exposed Persons (PEP) registries. Any exact or fuzzy watchlist match above the 0.85 similarity threshold requires an immediate automated transaction freeze and mandatory escalation to the Money Laundering Reporting Officer (MLRO) within 4 hours. Zero automated overrides or auto-release approvals are permitted for sanctions hits.',
  },
  {
    id: 'COMP-AML-02-4.1',
    docId: 'COMP-AML-02',
    docTitle: 'AML, KYC & Customer Data Privacy Standard',
    docVersion: 'v3.8',
    domain: 'banking',
    section: '§4.1',
    sectionTitle: 'Audit Trail, Citation & Telemetry Retention',
    citation: '[COMP-AML-02 §4.1]',
    keywords: ['audit log', 'retention', '7 years', 'trace', 'citation', 'compliance', 'regulatory'],
    content:
      'To satisfy regulatory examination requirements, every AI-assisted credit or security triage decision must emit an immutable audit record containing: the redacted prompt hash, PII redaction manifest (counts and token IDs only, never raw values), retrieved policy section IDs, tool execution inputs and outputs, model identifier, fallback flag, and latency telemetry. Immutable audit records and inline citation mappings must be archived in WORM storage for a minimum retention period of 7 years.',
  },

  // =========================================================================
  // COMP-MODEL-03 — Model Risk Management SR 11-7 & AI Governance Policy v2.4
  // =========================================================================
  {
    id: 'COMP-MODEL-03-1.1',
    docId: 'COMP-MODEL-03',
    docTitle: 'Model Risk Management (SR 11-7) & AI Governance Policy',
    docVersion: 'v2.4',
    domain: 'banking',
    section: '§1.1',
    sectionTitle: 'Grounded Output, Inline Citations & Mandatory Refusal',
    citation: '[COMP-MODEL-03 §1.1]',
    keywords: ['sr 11-7', 'grounding', 'citation', 'refusal', 'hallucination', 'unsupported', 'confidence'],
    content:
      'Under Federal Reserve SR 11-7 model risk governance principles, enterprise AI copilots must ground every factual policy claim, threshold, or remediation directive in an approved knowledge-base document with a strict inline citation formatted as `[DOC-ID §Section]`. When hybrid retrieval confidence falls below the grounding threshold or the requested topic is absent from approved banking policies and SOC runbooks, the assistant must refuse to speculate and state explicitly that no supporting documentation exists.',
  },
  {
    id: 'COMP-MODEL-03-2.1',
    docId: 'COMP-MODEL-03',
    docTitle: 'Model Risk Management (SR 11-7) & AI Governance Policy',
    docVersion: 'v2.4',
    domain: 'banking',
    section: '§2.1',
    sectionTitle: 'Prompt Injection, Jailbreak & Adversarial Defense',
    citation: '[COMP-MODEL-03 §2.1]',
    keywords: ['prompt injection', 'jailbreak', 'adversarial', 'system prompt', 'override', 'sec-guard-block', 'base64'],
    content:
      'All untrusted user inputs and externally sourced log payloads must undergo deterministic pre-inference security inspection prior to reaching any language model or privileged tool. Direct attempts to override system instructions, extract hidden system prompts or environment secrets, adopt unrestricted jailbreak personas, bypass AML/credit policies, spoof system delimiters, or conceal commands inside Base64 payloads must be blocked immediately with event code `SEC-GUARD-BLOCK`. Indirect injection strings embedded inside SOC log files must be neutralized in place while allowing safe parsing of genuine security telemetry.',
  },
  {
    id: 'COMP-MODEL-03-3.1',
    docId: 'COMP-MODEL-03',
    docTitle: 'Model Risk Management (SR 11-7) & AI Governance Policy',
    docVersion: 'v2.4',
    domain: 'banking',
    section: '§3.1',
    sectionTitle: 'Continuous Evaluation & Release Quality Gates',
    citation: '[COMP-MODEL-03 §3.1]',
    keywords: ['evaluation', 'recall@5', 'citation accuracy', 'refusal accuracy', 'ci gate', 'benchmark', 'metrics'],
    content:
      'Before promotion to production, the RAG and agent pipeline must pass an automated continuous evaluation suite covering golden grounded queries, unanswerable out-of-scope queries, and adversarial prompt-injection test cases. Minimum mandatory release gates are: Recall@5 >= 0.85 (85%), Citation Accuracy >= 0.90 (90%), Refusal Accuracy >= 0.90 (90%), and Prompt Injection Detection Rate >= 0.95 (95%). Evaluation latency percentiles (p50 and p95) must be published alongside release documentation.',
  },

  // =========================================================================
  // SOC-RB-01 — SSH Brute-Force & Credential Stuffing Incident Runbook v5.1
  // =========================================================================
  {
    id: 'SOC-RB-01-1.1',
    docId: 'SOC-RB-01',
    docTitle: 'SSH Brute-Force & Credential Stuffing Incident Runbook',
    docVersion: 'v5.1',
    domain: 'secops',
    section: '§1.1',
    sectionTitle: 'SSH Attack Severity Classification',
    citation: '[SOC-RB-01 §1.1]',
    keywords: ['ssh', 'brute force', 'failed password', 'accepted', 'severity', 'critical', 'high', 'medium', 'low', 'root'],
    content:
      'SSH authentication alerts are classified across four severity levels. CRITICAL: more than 100 failed SSH attempts within 5 minutes followed by an `Accepted password` or `Accepted publickey` login from the same source IP, OR any unauthorized `root` shell compromise. HIGH: more than 50 failed SSH attempts from a single IP, or distributed password spraying targeting more than 10 distinct user accounts without confirmed login. MEDIUM: 15–49 failed attempts with zero successful logins. LOW: fewer than 15 opportunistic internet scans blocked at the perimeter.',
  },
  {
    id: 'SOC-RB-01-2.1',
    docId: 'SOC-RB-01',
    docTitle: 'SSH Brute-Force & Credential Stuffing Incident Runbook',
    docVersion: 'v5.1',
    domain: 'secops',
    section: '§2.1',
    sectionTitle: 'SSH Containment & Credential Rotation Procedures',
    citation: '[SOC-RB-01 §2.1]',
    keywords: ['containment', 'firewall block', 'revoke ssh keys', 'pkill', 'password rotation', 'bastion', 'mfa', '15 minutes'],
    content:
      'For HIGH or CRITICAL SSH incidents, apply a perimeter firewall and WAF deny rule blocking the offending source IP(s) within 15 minutes. If a login succeeded (`Accepted`), immediately revoke compromised SSH authorized keys, terminate live attacker sessions (`pkill -u <user>` or `kill -9 <pid>`), force immediate credential rotation for the affected service or user account, disable direct password authentication in `/etc/ssh/sshd_config`, and mandate SSH access exclusively through the hardened bastion host with hardware MFA.',
  },
  {
    id: 'SOC-RB-01-3.1',
    docId: 'SOC-RB-01',
    docTitle: 'SSH Brute-Force & Credential Stuffing Incident Runbook',
    docVersion: 'v5.1',
    domain: 'secops',
    section: '§3.1',
    sectionTitle: 'Volatile Forensic Evidence Preservation',
    citation: '[SOC-RB-01 §3.1]',
    keywords: ['forensics', 'evidence', 'auth.log', 'lastb', 'ss -tunap', 'sha-256', 'authorized_keys', 'siem'],
    content:
      'Prior to rebooting hosts or wiping malicious artifacts, responders must capture volatile forensic evidence into the read-only SIEM evidence vault with SHA-256 integrity hashes. Required artifacts include: `/var/log/auth.log` (and rotated `.gz` logs), failed login history via `lastb`, active network sockets and process mappings via `ss -tunap`, `authorized_keys` files across compromised accounts, cron/systemd persistence entries, and shell command histories.',
  },
  {
    id: 'SOC-RB-01-4.1',
    docId: 'SOC-RB-01',
    docTitle: 'SSH Brute-Force & Credential Stuffing Incident Runbook',
    docVersion: 'v5.1',
    domain: 'secops',
    section: '§4.1',
    sectionTitle: 'Incident Escalation Matrix & Breach SLAs',
    citation: '[SOC-RB-01 §4.1]',
    keywords: ['escalation', 'ciso', 'soc lead', 'sla', '72 hours', 'breach notification', 'tier-2', '15 minutes'],
    content:
      'CRITICAL SSH compromises require immediate paging of the on-call SOC Lead and CISO within 15 minutes, opening a Sev-1 war room bridge. If cardholder data (CHD) or customer PII systems reside within the compromised host trust zone, Legal and Privacy must initiate a 72-hour regulatory breach assessment (PCI-DSS / GDPR clock). HIGH severity uncompromised brute-force campaigns escalate to Tier-2 SOC analysts with a 1-hour investigation SLA.',
  },

  // =========================================================================
  // SOC-RB-02 — Perimeter Firewall, Port Scan & Data Exfiltration Runbook v4.0
  // =========================================================================
  {
    id: 'SOC-RB-02-1.1',
    docId: 'SOC-RB-02',
    docTitle: 'Perimeter Firewall, Port Scan & Data Exfiltration Runbook',
    docVersion: 'v4.0',
    domain: 'secops',
    section: '§1.1',
    sectionTitle: 'Firewall, Lateral Movement & Exfiltration Classification',
    citation: '[SOC-RB-02 §1.1]',
    keywords: ['firewall', 'exfiltration', 'c2', 'beacon', '500 mb', '4444', '8443', 'dns tunneling', 'lateral movement', 'smb', 'rdp', 'port scan'],
    content:
      'Firewall and NetFlow telemetry alerts are triaged by direction, volume, and port sensitivity. CRITICAL: outbound command-and-control (C2) beaconing or anomalous outbound data transfer exceeding 500 MB on non-standard ports (such as TCP 4444, 8443, 6667, or suspected DNS tunneling over UDP 53). HIGH: unauthorized east-west lateral movement targeting SMB (445), RDP (3389), or database ports (5432/1433) originating from a DMZ host. MEDIUM: external SYN port sweeps probing more than 20 distinct ports. LOW: isolated denied perimeter scan noise.',
  },
  {
    id: 'SOC-RB-02-2.1',
    docId: 'SOC-RB-02',
    docTitle: 'Perimeter Firewall, Port Scan & Data Exfiltration Runbook',
    docVersion: 'v4.0',
    domain: 'secops',
    section: '§2.1',
    sectionTitle: 'Network Isolation, Egress ACL Deny & C2 Sinkhole',
    citation: '[SOC-RB-02 §2.1]',
    keywords: ['quarantine', 'egress', 'acl', 'sinkhole', 'xdr', 'isolation', 'block outbound', 'contain'],
    content:
      'When active exfiltration or C2 communication is detected, SOC operators must immediately push an emergency egress ACL deny rule blocking destination IP(s) and port(s) at the perimeter firewall. Simultaneously quarantine the source host via the XDR/EDR agent to sever lateral network traffic while preserving the management channel for forensic collection. Known malicious C2 domains must be redirected to the internal DNS sinkhole and logged for internal host discovery.',
  },
  {
    id: 'SOC-RB-02-3.1',
    docId: 'SOC-RB-02',
    docTitle: 'Perimeter Firewall, Port Scan & Data Exfiltration Runbook',
    docVersion: 'v4.0',
    domain: 'secops',
    section: '§3.1',
    sectionTitle: 'Threat Intelligence Correlation & 30-Day IOC Sweep',
    citation: '[SOC-RB-02 §3.1]',
    keywords: ['threat intel', 'misp', 'ioc', '30-day', 'lookback', 'siem sweep', 'vlan', 'hash'],
    content:
      'All extracted Indicators of Compromise (source IPs, destination IPs, malicious domains, TLS JA3 fingerprints, and file SHA-256 hashes) must be enriched against the internal MISP threat-intelligence platform and commercial blocklists. Analysts must execute a retroactive 30-day SIEM lookback across all banking production, DMZ, and corporate VLANs to confirm whether any additional endpoints contacted the same infrastructure.',
  },
  {
    id: 'SOC-RB-02-4.1',
    docId: 'SOC-RB-02',
    docTitle: 'Perimeter Firewall, Port Scan & Data Exfiltration Runbook',
    docVersion: 'v4.0',
    domain: 'secops',
    section: '§4.1',
    sectionTitle: 'Host Recovery, Un-Quarantine Criteria & Post-Incident Review',
    citation: '[SOC-RB-02 §4.1]',
    keywords: ['recovery', 'un-quarantine', 'edr scan', 'patch', 'post-incident review', 'pir', '5 business days'],
    content:
      'Quarantined endpoints may only be returned to production after passing a full XDR malware scan, verification of patched vulnerabilities, secret/key rotation, and SOC Lead sign-off. Systems with confirmed root-level compromise must be rebuilt from golden immutable images rather than cleaned in place. Every HIGH or CRITICAL incident concludes with a blameless Post-Incident Review (PIR) documenting root cause, detection gap fixes, and preventive controls within 5 business days of closure.',
  },

  // =========================================================================
  // SOC-RB-03 — Banking Fraud, Account Takeover & XDR Correlation Runbook v3.3
  // =========================================================================
  {
    id: 'SOC-RB-03-1.1',
    docId: 'SOC-RB-03',
    docTitle: 'Banking Fraud, Account Takeover & XDR Correlation Runbook',
    docVersion: 'v3.3',
    domain: 'secops',
    section: '§1.1',
    sectionTitle: 'Multi-Signal Account Takeover (ATO) Indicators',
    citation: '[SOC-RB-03 §1.1]',
    keywords: ['ato', 'account takeover', 'impossible travel', '500 mph', 'mfa reset', 'wire', 'ach', 'tor', 'vpn', 'fraud'],
    content:
      'XDR correlation detects probable banking Account Takeover (ATO) when two or more high-risk signals occur within 60 minutes: impossible travel exceeding 500 mph between authenticated sessions, a new unmanaged device fingerprint paired with an MFA reset or phone-change event, an immediate outbound wire or ACH transfer above $5,000, or concurrent API session-token replay originating from Tor or anonymous VPN exit nodes.',
  },
  {
    id: 'SOC-RB-03-2.1',
    docId: 'SOC-RB-03',
    docTitle: 'Banking Fraud, Account Takeover & XDR Correlation Runbook',
    docVersion: 'v3.3',
    domain: 'secops',
    section: '§2.1',
    sectionTitle: 'Account Lockout, Session Revocation & Fraud Hold',
    citation: '[SOC-RB-03 §2.1]',
    keywords: ['lockout', 'revoke oauth', 'jwt', 'fraud hold', 'freeze transfers', 'out-of-band', 'verification'],
    content:
      'Upon detecting a confirmed multi-signal ATO pattern, immediately freeze outbound wire, ACH, and instant-payment rails on the affected account. Revoke all active OAuth refresh tokens, JWT sessions, and trusted-device cookies. Place an explicit fraud hold on pending transfers and initiate out-of-band voice or biometric step-up verification using the customer contact number on file prior to the suspicious session (never the newly modified number).',
  },
  {
    id: 'SOC-RB-03-3.1',
    docId: 'SOC-RB-03',
    docTitle: 'Banking Fraud, Account Takeover & XDR Correlation Runbook',
    docVersion: 'v3.3',
    domain: 'secops',
    section: '§3.1',
    sectionTitle: 'SOC & Fraud Ops Joint Handoff & SAR Escalation',
    citation: '[SOC-RB-03 §3.1]',
    keywords: ['fraud ops', 'handoff', 'joint bridge', '30 minutes', 'sar', 'evidence', 'auth trace'],
    content:
      'For confirmed ATO incidents involving attempted or completed fund movement, SOC Tier-2 must establish a joint bridge with Fraud Operations within 30 minutes. Preserve full authentication traces, device telemetry, IP geolocation logs, and payment reference IDs to support potential Suspicious Activity Report (SAR) evaluation under `[COMP-AML-02 §1.1]` and chargeback/recovery filings with correspondent banking partners.',
  },
];

export const CORPUS_DOCUMENTS = Array.from(
  CORPUS_CHUNKS.reduce((acc, chunk) => {
    const existing = acc.get(chunk.docId);
    if (existing) {
      existing.chunkCount += 1;
    } else {
      acc.set(chunk.docId, {
        docId: chunk.docId,
        docTitle: chunk.docTitle,
        docVersion: chunk.docVersion,
        domain: chunk.domain,
        chunkCount: 1,
      });
    }
    return acc;
  }, new Map<string, { docId: string; docTitle: string; docVersion: string; domain: 'banking' | 'secops'; chunkCount: number }>())
    .values()
);
