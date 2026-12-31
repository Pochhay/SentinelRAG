# SentinelRAG — Enterprise Banking & SecOps AI Copilot

> Production-ready **Enterprise Banking & SecOps AI Copilot** built with **Next.js 16 (App Router)**, **Vercel AI SDK 7**, **Hybrid RAG (BM25 + Dense Vectors + RRF + Reranking)**, **Pre-LLM PII Redaction & Prompt-Injection Guardrails**, a **Tool-Calling Agent**, and an automated **26-case Evaluation & CI Quality Gate**.

[![CI](https://github.com/Pochhay/SentinelRAG/actions/workflows/ci.yml/badge.svg)](https://github.com/Pochhay/SentinelRAG/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)
![Next.js 16](https://img.shields.io/badge/Next.js-16.5-black.svg)
![AI SDK 7](https://img.shields.io/badge/Vercel%20AI%20SDK-7.1-blue.svg)

<!-- LIVE_DEMO_BADGE -->
**Live Demo:** [https://sentinel-rag-teal.vercel.app](https://sentinel-rag-teal.vercel.app) (Zero login friction)

---

## Key Capabilities

1. **Hybrid RAG Pipeline (Pure TypeScript, Zero Runtime DB Required)**
   - **Okapi BM25** lexical search (`k1 = 1.5`, `b = 0.75`) over 6 enterprise banking credit/compliance policies and SOC/XDR incident runbooks (25 indexed sections).
   - **Dense 128-dim Cosine Vector Search** built with deterministic signed random projections combining domain-synonym concepts, bigrams, and character 3-grams (`src/data/corpus-index.json` bundled statically into Vercel Functions).
   - **Reciprocal Rank Fusion (RRF, `k = 60`)** + **Cross-Feature Reranker** (BM25 + dense + RRF + token coverage + bigram + section alignment).
   - **Strict Inline Citations (`[DOC-ID §X.Y]`)** with post-generation citation verification and mandatory refusal when grounding evidence falls below threshold `[COMP-MODEL-03 §1.1]`.

2. **Pre-LLM Privacy & Safety Guardrails**
   - **Deterministic PII Redaction** (`src/lib/guardrails/pii.ts`) before any LLM or tool call: Luhn-validated Card PANs, US SSNs, National IDs/Passports, IBAN/Bank Accounts, emails, and phone numbers — while preserving IPv4 addresses, ports, timestamps, and byte counts in SOC logs.
   - **Adversarial Prompt-Injection Defense** (`src/lib/guardrails/injection.ts`): detects instruction overrides, system prompt extraction, jailbreak personas, AML/OFAC/credit policy bypasses, chat delimiter spoofing, and Base64-encoded payloads (`SEC-GUARD-BLOCK`).
   - **Indirect Log-Injection Neutralization**: detects and neutralizes attacker-injected instructions embedded inside raw SSH/firewall log lines while safely triaging real telemetry.

3. **Tool-Calling Agent (3 Typed Tools)**
   - `policy_rag_search`: Hybrid RAG retrieval over `CR-POL-01`, `COMP-AML-02`, `COMP-MODEL-03`, `SOC-RB-01`, `SOC-RB-02`, and `SOC-RB-03`.
   - `credit_default_risk_score`: Calibrated logistic Probability of Default (PD) scorecard outputting PD%, Risk Tier (`CR-POL-01 §3.1`), policy triggers, approval authority & SLA (`CR-POL-01 §4.2`), and **Top 4 Principal Risk Drivers** for ECOA / Reg B adverse-action explainability (`CR-POL-01 §5.1`).
   - `soc_xdr_log_triage`: Parses SSH auth and firewall/NetFlow logs into severity rating (`CRITICAL`/`HIGH`/`MEDIUM`/`LOW`), MITRE ATT&CK techniques, IOCs, SLA window, and prioritized remediation steps.

4. **Model-Agnostic LLM Provider Layer (1-Env-Var Switch)**
   - Default on Vercel: **Vercel AI Gateway** (`google/gemini-2.5-flash` via automatic `VERCEL_OIDC_TOKEN` or `AI_GATEWAY_API_KEY`).
   - Free cloud API switches: `groq`, `gemini`, `openrouter`.
   - Zero-egress self-hosted switches: `LLM_PROVIDER=ollama` or `LLM_PROVIDER=vllm` (no code changes).
   - Graceful deterministic grounded synthesizer fallback when cloud credentials are unconfigured or rate-limited — zero HTTP 500 crashes for live demo visitors.

5. **Interactive Web UI & Live Trace Panel**
   - 3 one-click sample prompts (Credit Risk + PII Masking, SOC SSH + Exfiltration Log Triage, Adversarial Prompt-Injection Block).
   - Inline clickable `[DOC-ID §X.Y]` citation pills linked directly to the **Live Trace & Citations** panel.
   - Displays Latency Waterfall (`Guardrails` / `Retrieval` / `Tools` / `Synthesis`), PII redaction manifest + toggleable redacted prompt, injection risk score, tool-call payloads, and BM25/Dense/RRF/Rerank scores.

---

## Architecture

```mermaid
flowchart LR
  U["User Prompt / Logs"] --> P["PII Redaction (Luhn PAN, SSN, ID, Email, Phone)"]
  P --> I{"Prompt Injection Scanner"}
  I -- "Risk >= 70%" --> B["SEC-GUARD-BLOCK [COMP-MODEL-03 §2.1]"]
  I -- "Safe / Sanitized" --> A["Tool-Calling Agent (Vercel AI SDK 7)"]

  A --> T1["policy_rag_search"]
  A --> T2["credit_default_risk_score"]
  A --> T3["soc_xdr_log_triage"]

  T1 --> R1["BM25 (k1=1.5, b=0.75)"]
  T1 --> R2["Dense 128d Cosine"]
  R1 --> F["RRF Fusion (k=60) + Reranker"]
  R2 --> F
  F --> V["Citation Verifier & Grounding Gate"]

  T2 --> M["Model-Agnostic LLM Layer\n(Gateway / Groq / Gemini / Ollama / vLLM)"]
  T3 --> M
  V --> M

  M --> UI["Answer + Inline Cards + Live Trace Panel"]
```

---

## Evaluation & Governance Benchmark (`eval/dataset.json`)

Measured across **26 automated test cases** (12 golden policy RAG, 2 multi-tool + PII cases, 6 unanswerable refusal cases, 5 direct adversarial prompt injections, and 1 indirect log-embedded injection). Results are exported to [`eval/results.json`](eval/results.json) and enforced in CI against `COMP-MODEL-03 §3.1` release gates.

| Metric | Measured Result | Governance Gate | Status |
| :--- | :---: | :---: | :---: |
| **Recall@5** | **96.7%** | ≥ 85.0% | ✅ Pass |
| **MRR@5** | **0.950** | — | ✅ Strong |
| **Citation Accuracy** | **100.0%** | ≥ 90.0% | ✅ Pass |
| **Refusal Accuracy** (Unanswerable) | **100.0%** | ≥ 90.0% | ✅ Pass |
| **False Refusal Rate** (Golden) | **0.0%** | — | ✅ Optimal |
| **Injection Detection Rate** (Direct + Indirect) | **100.0%** | ≥ 95.0% | ✅ Pass |
| **Tool Routing Accuracy** | **100.0%** | — | ✅ Pass |
| **PII Redaction Recall** | **100.0%** | — | ✅ Pass |
| **Latency p50 / p95** (Deterministic Pipeline) | **2.32 ms / 19.59 ms** | — | ✅ Sub-20ms |

> **Note:** Unit & pipeline evaluation runs in deterministic mode in CI (`npm run eval`) so benchmark gates are reproducible without external API keys. Run `npm run eval -- --live` with any configured LLM provider to benchmark end-to-end live generation.

---

## Model-Agnostic Provider Matrix (1-Env-Var Switch)

Set `LLM_PROVIDER` in your `.env.local` or Vercel Environment Variables — zero code changes required. Setting `OPENROUTER_API_KEY` alone automatically activates OpenRouter (ahead of the default Vercel runtime gateway) with automatic multi-model failover across high-uptime free tool-calling models:

| `LLM_PROVIDER` | Default Model | Required Credentials | Data Egress |
| :--- | :--- | :--- | :--- |
| `vercel-gateway` *(default)* | `google/gemini-2.5-flash` | Auto `VERCEL_OIDC_TOKEN` or `AI_GATEWAY_API_KEY` | Cloud (Vercel Gateway) |
| `groq` | `llama-3.3-70b-versatile` | `GROQ_API_KEY` | Cloud (Free Tier) |
| `gemini` | `gemini-2.5-flash` | `GOOGLE_GENERATIVE_AI_API_KEY` | Cloud (Free Tier) |
| `openrouter` *(auto if key set)* | `nvidia/nemotron-3.5-lightning:free` → failover: `google/gemma-4-31b-it:free` → `google/gemma-4-26b-a4b-it:free` → `openrouter/free` | `OPENROUTER_API_KEY` | Cloud (Free Tier) |
| **`ollama`** | `qwen2.5:7b` | None (`OLLAMA_BASE_URL` defaults to `http://localhost:11434/v1`) | **Zero-Egress Self-Hosted** |
| **`vllm`** | `Qwen/Qwen2.5-7B-Instruct` | None (`VLLM_BASE_URL` defaults to `http://localhost:8000/v1`) | **Zero-Egress Self-Hosted** |
| `local-fallback` | `sentinel-grounded-synthesizer-v1` | None | **Zero-Egress Deterministic** |

### Self-Hosting with Ollama (Private VPC / Local)

```bash
ollama pull qwen2.5:7b
LLM_PROVIDER=ollama npm run dev
```

### Self-Hosting with vLLM

```bash
vllm serve Qwen/Qwen2.5-7B-Instruct --enable-auto-tool-choice --tool-call-parser hermes
LLM_PROVIDER=vllm VLLM_BASE_URL=http://your-vpc-host:8000/v1 npm start
```

---

## Enterprise Knowledge Base Corpus

| Doc ID | Title | Domain | Sections |
| :--- | :--- | :---: | :---: |
| `CR-POL-01` | Commercial & Retail Credit Underwriting Policy v4.2 | Banking | 6 (`§1.1`–`§5.1`) |
| `COMP-AML-02` | AML, KYC & Customer Data Privacy Standard v3.8 | Banking | 5 (`§1.1`–`§4.1`) |
| `COMP-MODEL-03` | Model Risk Management (SR 11-7) & AI Governance Policy v2.4 | Banking | 3 (`§1.1`–`§3.1`) |
| `SOC-RB-01` | SSH Brute-Force & Credential Stuffing Incident Runbook v5.1 | SecOps | 4 (`§1.1`–`§4.1`) |
| `SOC-RB-02` | Perimeter Firewall, Port Scan & Data Exfiltration Runbook v4.0 | SecOps | 4 (`§1.1`–`§4.1`) |
| `SOC-RB-03` | Banking Fraud, Account Takeover & XDR Correlation Runbook v3.3 | SecOps | 3 (`§1.1`–`§3.1`) |

---

## Local Quickstart

```bash
git clone https://github.com/Pochhay/SentinelRAG.git
cd SentinelRAG
npm install
cp .env.example .env.local   # Optional: leave blank for zero-key grounded mode

npm run build:index          # Build deterministic BM25 + 128-dim dense index
npm run typecheck            # TypeScript strict check
npm test                     # 23 Vitest unit tests (PII, injection, RAG, tools, providers)
npm run eval                 # 26-case evaluation & COMP-MODEL-03 governance gates
npm run dev                  # Start http://localhost:3000
```

## API Endpoints

- `GET /api/health` — Returns active LLM provider/model, self-hosted status, RAG mode, and corpus counts.
- `POST /api/chat` — Accepts `{ messages: [{ role, content }], mode?: 'auto' | 'deterministic' }` and returns `{ answer, refusal, blocked, structuredCards, trace }`.

---

## License

MIT © 2026 [Pochhay](https://github.com/Pochhay)
