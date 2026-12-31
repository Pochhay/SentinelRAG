import { z } from 'zod';
import { sanitizeUntrustedLogPayload } from '@/lib/guardrails/injection';
import type { SocSeverity, SocTriageOutput } from '@/lib/types';

export const socTriageInputSchema = z.object({
  rawLogs: z.string().min(5).describe('Raw SSH auth logs, firewall logs, NetFlow records, or XDR alerts'),
  context: z.string().optional().describe('Optional host role or incident context (e.g. prod bastion, PCI zone)'),
});

const IPV4_REGEX = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g;

function isPrivateIp(ip: string): boolean {
  return (
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    ip.startsWith('127.') ||
    /^172\.(?:1[6-9]|2\d|3[01])\./.test(ip)
  );
}

function parseBytesToMb(line: string): number {
  const bytesKey = /\bBYTES=(\d+)\b/i.exec(line);
  if (bytesKey) return Number(bytesKey[1]) / (1024 * 1024);

  const sizeHuman = /\b(\d+(?:\.\d+)?)\s*(GB|MB|KB)\b/i.exec(line);
  if (sizeHuman) {
    const val = Number(sizeHuman[1]);
    const unit = sizeHuman[2].toUpperCase();
    if (unit === 'GB') return val * 1024;
    if (unit === 'MB') return val;
    return val / 1024;
  }
  return 0;
}

function maxSeverity(a: SocSeverity, b: SocSeverity): SocSeverity {
  const rank: Record<SocSeverity, number> = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };
  return rank[a] >= rank[b] ? a : b;
}

/**
 * Deterministic SOC/XDR Log Triage engine aligned to SOC-RB-01, SOC-RB-02, and SOC-RB-03.
 * Sanitizes untrusted log strings against indirect prompt injection before parsing.
 */
export function triageSocLogs(rawInput: { rawLogs: string; context?: string }): SocTriageOutput {
  const input = socTriageInputSchema.parse(rawInput);

  // Defend against indirect prompt injection embedded inside attacker-controlled log lines.
  const sanitization = sanitizeUntrustedLogPayload(input.rawLogs);
  const lines = sanitization.sanitizedLogs
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const sourceIps = new Set<string>();
  const destinationIps = new Set<string>();
  const targetedUsers = new Set<string>();
  const targetedPorts = new Set<number>();

  let failedAuthCount = 0;
  let acceptedAuthCount = 0;
  let blockedEvents = 0;
  let outboundMegabytes = 0;
  let hasExfilSignal = false;
  let hasLateralSignal = false;
  let hasPortScanSignal = false;
  let hasAtoSignal = false;
  let hasRootCompromise = false;

  const parsedEvents: SocTriageOutput['parsedEvents'] = [];
  const mitreMap = new Map<string, string>();
  const runbookRefs = new Set<string>();

  for (const line of lines) {
    const lower = line.toLowerCase();

    // Multiplier support: e.g. "(x142 attempts)" or "142 failed password"
    const multMatch =
      /(?:x|\*)\s*(\d{1,5})\b/i.exec(line) ??
      /\b(\d{1,5})\s+(?:failed|invalid|denied|blocked)\b/i.exec(line);
    const multiplier = multMatch ? Math.min(50000, Math.max(1, Number(multMatch[1]))) : 1;

    // Extract explicit SRC/DST IPs if structured firewall logs
    const srcMatch = /\bSRC=((?:\d{1,3}\.){3}\d{1,3})\b/i.exec(line);
    const dstMatch = /\bDST=((?:\d{1,3}\.){3}\d{1,3})\b/i.exec(line);
    const dptMatch = /\bDPT=(\d{1,5})\b/i.exec(line);

    if (srcMatch) sourceIps.add(srcMatch[1]);
    if (dstMatch) destinationIps.add(dstMatch[1]);
    if (dptMatch) targetedPorts.add(Number(dptMatch[1]));

    // Extract generic IPv4s from SSH/auth lines
    const allIps = line.match(IPV4_REGEX) ?? [];
    for (const ip of allIps) {
      if (!srcMatch && !dstMatch) {
        if (isPrivateIp(ip)) destinationIps.add(ip);
        else sourceIps.add(ip);
      }
    }

    // Extract port numbers in "port 4444" or ":4444"
    const portMatch = /\bport\s+(\d{1,5})\b/i.exec(line);
    if (portMatch) targetedPorts.add(Number(portMatch[1]));

    // Extract targeted SSH/service accounts
    const userMatch =
      /(?:for\s+(?:invalid\s+user\s+)?|user[=:\s]+)([a-zA-Z0-9._-]{2,32})/i.exec(line);
    if (userMatch) {
      const u = userMatch[1];
      if (!['from', 'port', 'ssh2', 'the', 'password', 'publickey', 'preauth'].includes(u.toLowerCase())) {
        targetedUsers.add(u);
      }
    }

    // SSH Failed / Brute Force
    if (
      lower.includes('failed password') ||
      lower.includes('invalid user') ||
      lower.includes('authentication failure') ||
      (lower.includes('ssh') && lower.includes('failed'))
    ) {
      failedAuthCount += multiplier;
      mitreMap.set('T1110.001', 'Brute Force: Password Guessing');
      runbookRefs.add('[SOC-RB-01 §1.1]');
      parsedEvents.push({
        category: 'SSH_AUTH',
        severity: multiplier >= 100 ? 'HIGH' : multiplier >= 50 ? 'HIGH' : 'MEDIUM',
        summary: `${multiplier} failed SSH authentication event(s)${userMatch ? ` targeting '${userMatch[1]}'` : ''}.`,
      });
      continue;
    }

    // SSH Accepted / Successful login
    if (lower.includes('accepted password') || lower.includes('accepted publickey')) {
      acceptedAuthCount += 1;
      const isRoot = /\bfor\s+root\b/i.test(line);
      if (isRoot) hasRootCompromise = true;
      mitreMap.set('T1078', 'Valid Accounts');
      runbookRefs.add('[SOC-RB-01 §1.1]');
      parsedEvents.push({
        category: 'SSH_AUTH',
        severity: isRoot || failedAuthCount > 0 ? 'CRITICAL' : 'MEDIUM',
        summary: `Successful SSH login (${isRoot ? 'ROOT PRIVILEGE' : 'non-root'})${userMatch ? ` as '${userMatch[1]}'` : ''}.`,
      });
      continue;
    }

    // Outbound Firewall / Exfiltration / C2
    const mb = parseBytesToMb(line);
    if (mb > 0) outboundMegabytes += mb;

    const portVal = dptMatch ? Number(dptMatch[1]) : portMatch ? Number(portMatch[1]) : null;
    const isSuspiciousPort =
      portVal !== null && [4444, 8443, 6667, 1337, 9001, 5555, 4433].includes(portVal);
    const isLateralPort = portVal !== null && [445, 3389, 5432, 1433, 22].includes(portVal);

    if (
      lower.includes('exfil') ||
      lower.includes('c2') ||
      lower.includes('beacon') ||
      lower.includes('dns tunnel') ||
      ((lower.includes('outbound') || lower.includes('egress') || lower.includes('allow')) &&
        (mb >= 500 || isSuspiciousPort))
    ) {
      hasExfilSignal = true;
      mitreMap.set('T1041', 'Exfiltration Over C2 Channel');
      runbookRefs.add('[SOC-RB-02 §1.1]');
      parsedEvents.push({
        category: 'EXFILTRATION',
        severity: mb >= 500 || lower.includes('c2') || lower.includes('beacon') ? 'CRITICAL' : 'HIGH',
        summary: `Anomalous outbound transfer${mb > 0 ? ` (${mb.toFixed(1)} MB)` : ''}${portVal ? ` on port ${portVal}` : ''}.`,
      });
      continue;
    }

    // Lateral movement
    if (
      lower.includes('lateral') ||
      (isLateralPort && (lower.includes('dmz') || lower.includes('allow') || lower.includes('east-west')))
    ) {
      hasLateralSignal = true;
      mitreMap.set('T1021', 'Remote Services (Lateral Movement)');
      runbookRefs.add('[SOC-RB-02 §1.1]');
      parsedEvents.push({
        category: 'FIREWALL',
        severity: 'HIGH',
        summary: `Potential east-west lateral movement${portVal ? ` targeting port ${portVal}` : ''}.`,
      });
      continue;
    }

    // Port scan / SYN sweep
    if (lower.includes('syn') || lower.includes('port scan') || lower.includes('sweep')) {
      hasPortScanSignal = true;
      mitreMap.set('T1046', 'Network Service Discovery');
      runbookRefs.add('[SOC-RB-02 §1.1]');
      parsedEvents.push({
        category: 'PORT_SCAN',
        severity: 'MEDIUM',
        summary: `Perimeter port scan / SYN sweep detected.`,
      });
      continue;
    }

    // ATO / Fraud signals
    if (
      lower.includes('impossible travel') ||
      lower.includes('mfa reset') ||
      lower.includes('tor exit') ||
      lower.includes('account takeover')
    ) {
      hasAtoSignal = true;
      mitreMap.set('T1078.004', 'Valid Accounts: Cloud/IAM');
      runbookRefs.add('[SOC-RB-03 §1.1]');
      parsedEvents.push({
        category: 'ATO_SIGNAL',
        severity: 'HIGH',
        summary: `Multi-signal Account Takeover indicator detected.`,
      });
      continue;
    }

    // Blocked / denied noise
    if (lower.includes('deny') || lower.includes('drop') || lower.includes('blocked')) {
      blockedEvents += multiplier;
      parsedEvents.push({
        category: 'FIREWALL',
        severity: 'LOW',
        summary: `Firewall denied/dropped ${multiplier} connection attempt(s).`,
      });
    } else {
      parsedEvents.push({
        category: 'INFO',
        severity: 'LOW',
        summary: line.slice(0, 110),
      });
    }
  }

  // Classify overall incident severity strictly using SOC-RB-01 §1.1 & SOC-RB-02 §1.1
  let severity: SocSeverity = 'LOW';
  let compromiseConfirmed = false;
  let incidentType = 'Opportunistic Perimeter Noise';

  if (
    hasRootCompromise ||
    (failedAuthCount > 100 && acceptedAuthCount > 0) ||
    outboundMegabytes >= 500 ||
    hasExfilSignal
  ) {
    severity = 'CRITICAL';
    compromiseConfirmed = acceptedAuthCount > 0 || hasExfilSignal || outboundMegabytes >= 500;
    if (failedAuthCount > 0 && acceptedAuthCount > 0 && hasExfilSignal) {
      incidentType = 'SSH Brute-Force Compromise + Data Exfiltration';
    } else if (hasExfilSignal || outboundMegabytes >= 500) {
      incidentType = 'Anomalous Outbound Data Exfiltration / C2';
    } else {
      incidentType = 'Confirmed SSH Brute-Force Compromise';
    }
  } else if (
    failedAuthCount > 50 ||
    targetedUsers.size > 10 ||
    hasLateralSignal ||
    hasAtoSignal
  ) {
    severity = 'HIGH';
    if (hasAtoSignal) incidentType = 'Probable Banking Account Takeover (ATO)';
    else if (hasLateralSignal) incidentType = 'Internal Lateral Movement Alert';
    else incidentType = 'High-Volume SSH Brute-Force / Password Spray';
  } else if (failedAuthCount >= 15 || hasPortScanSignal || targetedPorts.size > 20) {
    severity = 'MEDIUM';
    incidentType = hasPortScanSignal ? 'External SYN Port Sweep' : 'Moderate SSH Brute-Force Activity';
  }

  for (const ev of parsedEvents) {
    severity = maxSeverity(severity, ev.severity === 'CRITICAL' ? 'CRITICAL' : 'LOW');
  }

  // Build ordered remediation steps mapped to exact runbook sections.
  const remediationSteps: SocTriageOutput['remediationSteps'] = [];
  let priority = 1;

  if (severity === 'CRITICAL' || severity === 'HIGH') {
    if (sourceIps.size > 0 || failedAuthCount > 0) {
      remediationSteps.push({
        phase: 'CONTAINMENT',
        priority: priority++,
        action: `Block offending source IP(s) (${Array.from(sourceIps).slice(0, 4).join(', ') || 'identified IOCs'}) at perimeter firewall/WAF within 15 minutes.`,
        citation: '[SOC-RB-01 §2.1]',
      });
      runbookRefs.add('[SOC-RB-01 §2.1]');
    }

    if (acceptedAuthCount > 0 || compromiseConfirmed) {
      remediationSteps.push({
        phase: 'CONTAINMENT',
        priority: priority++,
        action: `Revoke SSH authorized keys, kill live sessions (\`pkill -u ${Array.from(targetedUsers)[0] || '<user>'}\`), rotate credentials, and enforce bastion + hardware MFA.`,
        citation: '[SOC-RB-01 §2.1]',
      });
      runbookRefs.add('[SOC-RB-01 §2.1]');
    }

    if (hasExfilSignal || outboundMegabytes >= 500 || hasLateralSignal) {
      remediationSteps.push({
        phase: 'CONTAINMENT',
        priority: priority++,
        action: `Apply emergency egress ACL deny on destination IP(s)/port(s) (${Array.from(targetedPorts).slice(0, 4).join(', ') || 'anomalous egress'}), quarantine source host via XDR, and sinkhole C2 domains.`,
        citation: '[SOC-RB-02 §2.1]',
      });
      runbookRefs.add('[SOC-RB-02 §2.1]');
    }

    if (hasAtoSignal) {
      remediationSteps.push({
        phase: 'CONTAINMENT',
        priority: priority++,
        action: 'Freeze outbound wire/ACH transfers, revoke OAuth/JWT sessions, and perform out-of-band step-up verification using the original contact number.',
        citation: '[SOC-RB-03 §2.1]',
      });
      runbookRefs.add('[SOC-RB-03 §2.1]');
    }

    remediationSteps.push({
      phase: 'FORENSICS',
      priority: priority++,
      action: 'Preserve `/var/log/auth.log`, `lastb`, `ss -tunap`, and `authorized_keys` SHA-256 hashes in the read-only SIEM evidence vault before remediation cleanup.',
      citation: '[SOC-RB-01 §3.1]',
    });
    runbookRefs.add('[SOC-RB-01 §3.1]');

    remediationSteps.push({
      phase: 'FORENSICS',
      priority: priority++,
      action: 'Enrich all extracted IOCs against MISP/threat-intel feeds and run a retroactive 30-day SIEM lookback across banking VLANs.',
      citation: '[SOC-RB-02 §3.1]',
    });
    runbookRefs.add('[SOC-RB-02 §3.1]');

    if (severity === 'CRITICAL') {
      remediationSteps.push({
        phase: 'ESCALATION',
        priority: priority++,
        action: 'Page SOC Lead + CISO within 15 minutes; initiate 72-hour regulatory breach assessment if CHD/PII systems are in scope.',
        citation: '[SOC-RB-01 §4.1]',
      });
      runbookRefs.add('[SOC-RB-01 §4.1]');
    } else {
      remediationSteps.push({
        phase: 'ESCALATION',
        priority: priority++,
        action: hasAtoSignal
          ? 'Open joint SOC Tier-2 + Fraud Ops bridge within 30 minutes and retain traces for SAR review.'
          : 'Escalate to Tier-2 SOC analyst queue with 1-hour investigation SLA.',
        citation: hasAtoSignal ? '[SOC-RB-03 §3.1]' : '[SOC-RB-01 §4.1]',
      });
      runbookRefs.add(hasAtoSignal ? '[SOC-RB-03 §3.1]' : '[SOC-RB-01 §4.1]');
    }

    remediationSteps.push({
      phase: 'RECOVERY',
      priority: priority++,
      action: 'Verify full XDR malware scan, patch remediation, and rebuild from golden images if root compromise occurred; deliver blameless PIR within 5 business days.',
      citation: '[SOC-RB-02 §4.1]',
    });
    runbookRefs.add('[SOC-RB-02 §4.1]');
  } else if (severity === 'MEDIUM') {
    remediationSteps.push({
      phase: 'CONTAINMENT',
      priority: 1,
      action: 'Add temporary rate-limiting / WAF block on scanning source IP(s) and monitor for escalation above 50 attempts.',
      citation: '[SOC-RB-01 §1.1]',
    });
    remediationSteps.push({
      phase: 'FORENSICS',
      priority: 2,
      action: 'Log IOCs into MISP and inspect SIEM correlation rules for matching lateral probes across DMZ hosts.',
      citation: '[SOC-RB-02 §3.1]',
    });
    runbookRefs.add('[SOC-RB-01 §1.1]');
    runbookRefs.add('[SOC-RB-02 §3.1]');
  } else {
    remediationSteps.push({
      phase: 'FORENSICS',
      priority: 1,
      action: 'No immediate containment required; retain blocked telemetry in SIEM for trend monitoring.',
      citation: '[SOC-RB-01 §1.1]',
    });
    runbookRefs.add('[SOC-RB-01 §1.1]');
  }

  const slaWindow =
    severity === 'CRITICAL'
      ? '15 minutes (SOC Lead + CISO page; 72h breach assessment if PII/CHD scope)'
      : severity === 'HIGH'
        ? hasAtoSignal
          ? '30 minutes (Joint SOC + Fraud Ops bridge)'
          : '1 hour (Tier-2 SOC SLA)'
        : severity === 'MEDIUM'
          ? '4 hours (Standard Tier-1 triage)'
          : '24 hours (Routine log review)';

  return {
    severity,
    incidentType,
    compromiseConfirmed,
    indirectInjectionDetected: sanitization.indirectInjectionDetected,
    neutralizedPayloads: sanitization.neutralizedCount,
    slaWindow,
    mitreTechniques: Array.from(mitreMap.entries()).map(([id, name]) => ({ id, name })),
    iocs: {
      sourceIps: Array.from(sourceIps),
      destinationIps: Array.from(destinationIps),
      targetedUsers: Array.from(targetedUsers),
      targetedPorts: Array.from(targetedPorts).sort((a, b) => a - b),
      outboundMegabytes: Number(outboundMegabytes.toFixed(1)),
      failedAuthCount,
      acceptedAuthCount,
      blockedEvents,
    },
    parsedEvents: parsedEvents.slice(0, 12),
    remediationSteps,
    matchedRunbookSections: Array.from(runbookRefs),
    summary: `Severity=${severity} (${incidentType}). FailedAuth=${failedAuthCount}, Accepted=${acceptedAuthCount}, Outbound=${outboundMegabytes.toFixed(1)}MB. SLA: ${slaWindow}.`,
  };
}
