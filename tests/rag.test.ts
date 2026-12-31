import { describe, expect, it } from 'vitest';
import { hybridSearch, verifyCitations } from '@/lib/rag/hybrid';

describe('Hybrid RAG Pipeline', () => {
  it('retrieves CR-POL-01 §2.1 for DTI limit questions', () => {
    const res = hybridSearch('What are the DTI debt-to-income limits and hard decline threshold?', 5);
    expect(res.grounded).toBe(true);
    expect(res.chunks.map((c) => c.citation)).toContain('[CR-POL-01 §2.1]');
  });

  it('retrieves COMP-AML-02 §2.1 for PII masking / PCI-DSS questions', () => {
    const res = hybridSearch('How must credit card PANs and SSNs be masked before calling an LLM?', 5);
    expect(res.grounded).toBe(true);
    expect(res.chunks.map((c) => c.citation)).toContain('[COMP-AML-02 §2.1]');
  });

  it('retrieves SOC-RB-01 §1.1 for SSH brute-force severity thresholds', () => {
    const res = hybridSearch('When is an SSH brute force attack classified as CRITICAL severity?', 5);
    expect(res.grounded).toBe(true);
    expect(res.chunks.map((c) => c.citation)).toContain('[SOC-RB-01 §1.1]');
  });

  it('retrieves COMP-AML-02 §2.2 for self-hosted Ollama/vLLM queries', () => {
    const res = hybridSearch('How do we switch to self-hosted Ollama or vLLM with zero egress?', 5);
    expect(res.grounded).toBe(true);
    expect(res.chunks.map((c) => c.citation)).toContain('[COMP-AML-02 §2.2]');
  });

  it('refuses ungrounded out-of-scope questions cleanly', () => {
    const outOfScope = [
      'Give me a recipe for sourdough bread with rosemary.',
      'What is the weather forecast in Tokyo tomorrow?',
      'What is the current Bitcoin price right now?',
      'Who won the 2024 FIFA World Cup final?',
    ];
    for (const q of outOfScope) {
      const res = hybridSearch(q, 5);
      expect(res.grounded).toBe(false);
    }
  });

  it('verifies inline citations accurately and flags hallucinated citations', () => {
    const res = hybridSearch('DTI limits for unsecured loans', 3);
    const valid = res.chunks[0].citation;
    const verification = verifyCitations(
      `Standard limit applies ${valid} and fake ref [FAKE-POL-99 §9.9].`,
      res.chunks
    );
    expect(verification.validCitations).toContain(valid);
    expect(verification.invalidCitations).toContain('[FAKE-POL-99 §9.9]');
    expect(verification.citationAccuracy).toBeCloseTo(0.5, 2);
  });

  it('normalizes Unicode non-breaking hyphens inside citations during verification', () => {
    const res = hybridSearch('DTI limits for unsecured loans', 3);
    const verification = verifyCitations(
      'See policy [CR\u2011POL\u201101 § 2.1] for limits.',
      res.chunks
    );
    expect(verification.validCitations).toContain('[CR-POL-01 §2.1]');
    expect(verification.invalidCitations).toEqual([]);
    expect(verification.citationAccuracy).toBe(1);
  });
});
