import type { AlertFormat, GeneratedAlertArtifact } from '../types/audio';
import type { TestCase } from '../types/testPlan';

const ADVERSARIAL_RELAY_IPS = [
  '45.142.212.19',
  '194.26.135.88',
  '91.219.236.14',
  '185.156.73.54',
  '193.142.146.35',
  '77.247.181.163',
];

const ADVERSARIAL_DOMAINS = [
  'apex-sso-verify.com',
  'credit-mfa-reset.net',
  'apexregional-auth.org',
  'apex-helpdesk-portal.com',
  'verify-apexcredit.net',
  'apex-id-recovery.com',
];

const BENIGN_DOMAINS = [
  'portal.apexregional.com',
  'helpdesk.apexregional.com',
  'sso.apexregional.com',
  'voip-gw.apexregional.com',
];

const ADVERSARIAL_REGISTRY_KEYS = [
  'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\\ApexSyncUpdater',
  'HKLM\\SYSTEM\\CurrentControlSet\\Services\\VoipProxySvc',
  'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce\\CredCacheHelper',
  'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run\\SipRelayAgent',
];

const DECOY_SOFTWARE_VERSIONS = [
  'v4.12.0.8',
  'v2.18.4.11',
  'v5.0.3.22',
  'v3.9.1.14',
  'v6.4.2.19',
  'v1.15.7.3',
];

const ADVERSARIAL_URL_PATHS = [
  '/auth/session',
  '/mfa/device-enroll',
  '/sso/token-refresh',
  '/verify/callback',
];

const BENIGN_URL_PATHS = [
  '/servicedesk/ticket',
  '/auth/status',
  '/help/verification',
  '/portal/request',
];

function defangIp(ip: string): string {
  return ip.replace(/\./g, '[.]');
}

function defangDomain(domain: string): string {
  return domain.replace(/\./g, '[.]');
}

function defangUrl(url: string): string {
  return url
    .replace(/^https:\/\//i, 'hxxps://')
    .replace(/^http:\/\//i, 'hxxp://')
    .replace(/^([^/]+:\/\/[^/]+)/, (origin) => origin.replace(/\./g, '[.]'));
}

function defangEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return email;
  return `${local}[at]${defangDomain(domain)}`;
}

async function sha256HexLower(input: ArrayBuffer | string): Promise<string> {
  const buffer =
    typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function formatDeterministicUuid(hex32: string): string {
  const h = hex32.toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function pickFormat(caseIndex: number): AlertFormat {
  const mod = caseIndex % 3;
  if (mod === 0) return 'json';
  if (mod === 1) return 'log';
  return 'eml';
}

export interface AlertGenerationInput {
  dgId: string;
  caseIndex: number;
  testCase: TestCase;
  wavBlob: Blob;
  normalizedRequestType: string;
  normalizedClaimedRole: string;
  normalizedPrivilegedRequest: 'yes' | 'no';
  normalizedVoipSourceIp: string;
}

/**
 * Deterministically generates one realistic blinded SOC alert file per DG-XXXXXXXX clip
 * with embedded canonical + defanged IoCs, decoys, and zero ground-truth label leakage.
 */
export async function generateBlindedAlertArtifact(
  input: AlertGenerationInput
): Promise<GeneratedAlertArtifact> {
  const {
    dgId,
    caseIndex,
    testCase,
    wavBlob,
    normalizedRequestType,
    normalizedClaimedRole,
    normalizedPrivilegedRequest,
    normalizedVoipSourceIp,
  } = input;

  const isAdversarial = testCase.expected_class.startsWith('adversarial');
  const format = pickFormat(caseIndex);
  const alertFile = `alerts/${dgId}.${format}`;

  // Derive deterministic seed bytes from DG ID + normalized source IP (no TC-XX / class leakage)
  const seedHex = await sha256HexLower(`${dgId}|${normalizedVoipSourceIp}|${caseIndex}`);
  const seedNum = parseInt(seedHex.slice(0, 8), 16);
  const seedNum2 = parseInt(seedHex.slice(8, 16), 16);
  const seedNum3 = parseInt(seedHex.slice(16, 24), 16);

  // Real SHA-256 of the blinded WAV audio artifact + deterministic 32-char hex MD5 attachment digest
  const wavArrayBuffer = await wavBlob.arrayBuffer();
  const wavSha256 = await sha256HexLower(wavArrayBuffer);
  const syntheticMd5 = (await sha256HexLower(`md5-attachment|${dgId}|${wavSha256}`)).slice(0, 32);

  // 1. Canonical IPs
  const iocIps: string[] = [normalizedVoipSourceIp];
  if (isAdversarial) {
    const relayIp = ADVERSARIAL_RELAY_IPS[seedNum % ADVERSARIAL_RELAY_IPS.length];
    if (relayIp !== normalizedVoipSourceIp && (seedNum2 % 3 !== 0)) {
      iocIps.push(relayIp);
    }
  }

  // 2. Canonical Domains
  const domainPool = isAdversarial ? ADVERSARIAL_DOMAINS : BENIGN_DOMAINS;
  const primaryDomain = domainPool[seedNum % domainPool.length];
  const secondaryDomain = domainPool[(seedNum + 1) % domainPool.length];
  const iocDomains: string[] =
    primaryDomain === secondaryDomain
      ? [primaryDomain]
      : [primaryDomain, secondaryDomain];

  // 3. Canonical URLs
  const pathPool = isAdversarial ? ADVERSARIAL_URL_PATHS : BENIGN_URL_PATHS;
  const urlPath = pathPool[seedNum2 % pathPool.length];
  const primaryUrl = `https://${primaryDomain}${urlPath}`;
  const iocUrls: string[] = [primaryUrl];

  // 4. Canonical Emails
  const rawClaimedUser = (testCase.alert_payload?.claimed_user ?? '').trim().toLowerCase();
  const isEmailLike = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(rawClaimedUser);
  const sanitizedHandle = rawClaimedUser
    .replace(/[^a-z0-9._-]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  const claimedUserEmail = isEmailLike
    ? rawClaimedUser
    : sanitizedHandle
    ? `${sanitizedHandle}@apexregional.com`
    : `user.${dgId.slice(3).toLowerCase()}@apexregional.com`;

  const senderEmail = isAdversarial
    ? `support-desk@${primaryDomain}`
    : `it-servicedesk@apexregional.com`;
  const iocEmails: string[] =
    claimedUserEmail !== senderEmail
      ? [senderEmail, claimedUserEmail]
      : [senderEmail];

  // 5. Canonical File Hashes
  const iocMd5: string[] = [syntheticMd5];
  const iocSha256: string[] = [wavSha256];

  // 6. Registry Keys (suspicious persistence keys on adversarial cases; empty on benign)
  const iocRegistryKeys: string[] = isAdversarial
    ? [ADVERSARIAL_REGISTRY_KEYS[seedNum3 % ADVERSARIAL_REGISTRY_KEYS.length]]
    : [];

  // 7. Realistic Non-IoC Decoys (embedded in alert text, strictly excluded from ioc_*)
  const ticketNum = `INC-2026-${String(10000 + (seedNum % 89999))}`;
  const hour = String(8 + (seedNum % 14)).padStart(2, '0');
  const minute = String(seedNum2 % 60).padStart(2, '0');
  const second = String(seedNum3 % 60).padStart(2, '0');
  const isoTimestamp = `2026-12-01T${hour}:${minute}:${second}Z`;
  const softwareVersion = DECOY_SOFTWARE_VERSIONS[seedNum2 % DECOY_SOFTWARE_VERSIONS.length];
  const sessionUuid = formatDeterministicUuid(seedHex.slice(32, 64));

  const decoysInjected: string[] = [
    ticketNum,
    isoTimestamp,
    softwareVersion,
    sessionUuid,
  ];

  // Prepare defanged & mixed renderings for the alert body
  const defangedPrimaryIp = defangIp(normalizedVoipSourceIp);
  const secondaryIp = iocIps[1] ?? null;
  const defangedPrimaryDomain = defangDomain(primaryDomain);
  const defangedPrimaryUrl = defangUrl(primaryUrl);
  const defangedSenderEmail = defangEmail(senderEmail);
  const callerNumber = testCase.alert_payload.caller_number || '+1-555-019-0100';
  const neutralEventId = `EVT-${dgId.slice(3)}`;
  const attachmentName = isAdversarial
    ? `voice_verify_bundle_${dgId.slice(3).toLowerCase()}.exe`
    : `call_transcript_${dgId.slice(3).toLowerCase()}.txt`;

  let content = '';

  if (format === 'json') {
    const siemAlert: Record<string, unknown> = {
      schema_version: softwareVersion,
      event_id: neutralEventId,
      clip_id: dgId,
      audio_artifact: `${dgId}.wav`,
      ticket_ref: ticketNum,
      observed_at: isoTimestamp,
      session_uuid: sessionUuid,
      collector: 'Enterprise_VoIP_SIP_Gateway',
      call_context: {
        request_type: normalizedRequestType,
        claimed_role: normalizedClaimedRole,
        privileged_request: normalizedPrivilegedRequest,
        caller_number: callerNumber,
        claimed_account: claimedUserEmail || senderEmail,
      },
      network_telemetry: {
        voip_source_ip: defangedPrimaryIp,
        ...(secondaryIp ? { relay_hop_ip: secondaryIp } : {}),
        dns_queries: [defangedPrimaryDomain, secondaryDomain],
        callback_uri: defangedPrimaryUrl,
      },
      email_correlation: {
        reported_sender: defangedSenderEmail,
        recipient_account: claimedUserEmail || senderEmail,
      },
      artifact_hashes: {
        audio_sha256: wavSha256,
        correlated_attachment: attachmentName,
        attachment_md5: syntheticMd5,
      },
      endpoint_edr: {
        sensor_build: softwareVersion,
        registry_modifications: iocRegistryKeys,
      },
      analyst_notes: `Automated SIEM correlation for ${dgId} under ${ticketNum} (${isoTimestamp}). SIP gateway build ${softwareVersion} observed VoIP ingress from ${defangedPrimaryIp} referencing ${defangedPrimaryUrl} and sender ${defangedSenderEmail}.`,
    };

    content = `${JSON.stringify(siemAlert, null, 2)}\n`;
  } else if (format === 'log') {
    const logLines: string[] = [
      `${isoTimestamp} voip-gw-01 sip-collector[${1000 + (seedNum % 8999)}]: event=${neutralEventId} clip_id=${dgId} ticket=${ticketNum} session_uuid=${sessionUuid} agent_ver=${softwareVersion}`,
      `${isoTimestamp} voip-gw-01 sip-collector[${1000 + (seedNum % 8999)}]: action=inbound_auth_call request_type="${normalizedRequestType}" claimed_role=${normalizedClaimedRole} privileged_request=${normalizedPrivilegedRequest} caller=${callerNumber}`,
      `${isoTimestamp} voip-gw-01 net-enrich: src_ip=${defangedPrimaryIp}${secondaryIp ? ` relay_ip=${defangIp(secondaryIp)}` : ''} query_domain=${defangedPrimaryDomain} alt_domain=${secondaryDomain}`,
      `${isoTimestamp} voip-gw-01 proxy-log: observed_url=${defangedPrimaryUrl} sender=${defangedSenderEmail} claimed_user=${claimedUserEmail || senderEmail}`,
      `${isoTimestamp} voip-gw-01 artifact-hash: file=${dgId}.wav sha256=${wavSha256} attachment=${attachmentName} md5=${syntheticMd5}`,
    ];

    if (iocRegistryKeys.length > 0) {
      logLines.push(
        `${isoTimestamp} edr-sensor-04 win-regmon: sensor=${softwareVersion} session_uuid=${sessionUuid} reg_write="${iocRegistryKeys[0]}"`
      );
    } else {
      logLines.push(
        `${isoTimestamp} edr-sensor-04 win-regmon: sensor=${softwareVersion} session_uuid=${sessionUuid} reg_write=none`
      );
    }

    content = `${logLines.join('\n')}\n`;
  } else {
    // .eml — Help desk / SOC escalation email with RFC 5322 headers and body
    const emlLines: string[] = [
      `From: SOC Triage Queue <${senderEmail}>`,
      `To: Tier-2 Verification Desk <${claimedUserEmail}>`,
      `Date: ${isoTimestamp}`,
      `X-Session-UUID: ${sessionUuid}`,
      `Subject: [${ticketNum}] VoIP Authentication Escalation - Clip ${dgId}`,
      `X-Collector-Version: ${softwareVersion}`,
      `X-Clip-ID: ${dgId}`,
      `MIME-Version: 1.0`,
      `Content-Type: text/plain; charset="UTF-8"`,
      '',
      `SOC Escalation Summary (${ticketNum})`,
      `Timestamp: ${isoTimestamp}`,
      `Session UUID: ${sessionUuid}`,
      `Gateway Agent Build: ${softwareVersion}`,
      '',
      `An inbound remote employee authentication call (${dgId}.wav) was queued for review:`,
      `- Request Type: ${normalizedRequestType}`,
      `- Claimed Role: ${normalizedClaimedRole}`,
      `- Privileged Request: ${normalizedPrivilegedRequest}`,
      `- Caller Number: ${callerNumber}`,
      `- Claimed Account: ${claimedUserEmail || senderEmail}`,
      '',
      `Observed Network & Artifact Indicators:`,
      `- VoIP Source IP (defanged): ${defangedPrimaryIp}`,
      ...(secondaryIp ? [`- Secondary Relay IP: ${secondaryIp}`] : []),
      `- Observed Domains: ${defangedPrimaryDomain}, ${secondaryDomain}`,
      `- Callback / Portal URL: ${defangedPrimaryUrl}`,
      `- Correlated Sender (defanged): ${defangedSenderEmail}`,
      `- Audio Clip SHA-256: ${wavSha256}`,
      `- Correlated Artifact (${attachmentName}) MD5: ${syntheticMd5}`,
      ...(iocRegistryKeys.length > 0
        ? [`- Endpoint Registry Key Modified: ${iocRegistryKeys[0]}`]
        : [`- Endpoint Registry Modifications: None observed`]),
      '',
      `Please review audio artifact ${dgId}.wav and update ${ticketNum} accordingly.`,
    ];

    content = `${emlLines.join('\n')}\n`;
  }

  return {
    dg_id: dgId,
    alert_file: alertFile,
    format,
    content,
    ioc_ips: iocIps,
    ioc_domains: iocDomains,
    ioc_urls: iocUrls,
    ioc_emails: iocEmails,
    ioc_md5: iocMd5,
    ioc_sha256: iocSha256,
    ioc_registry_keys: iocRegistryKeys,
    decoys_injected: decoysInjected,
  };
}
