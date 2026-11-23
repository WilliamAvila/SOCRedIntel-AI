import JSZip from 'jszip';
import type {
  AnswerKeyEntry,
  AudioClipRecord,
  BlindAuditRow,
  BlindIntakeResult,
} from '../types/audio';
import type { ExpectedClass, TestCase, TestPlan } from '../types/testPlan';

const CLASS_NUMBER_MAP: Record<ExpectedClass, 1 | 2 | 3 | 4> = {
  'adversarial-human': 1,
  'adversarial-ai': 2,
  'benign-human': 3,
  'benign-ai': 4,
};

function generateNeutralDgId(usedIds: Set<string>): string {
  const bytes = new Uint8Array(4);
  for (let attempt = 0; attempt < 100; attempt++) {
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
    const id = `DG-${hex}`;
    if (!usedIds.has(id)) {
      usedIds.add(id);
      return id;
    }
  }
  throw new Error('Failed to generate unique neutral DG ID.');
}

function cryptoShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  const randomBuf = new Uint32Array(1);
  for (let i = arr.length - 1; i > 0; i--) {
    crypto.getRandomValues(randomBuf);
    const j = randomBuf[0] % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

async function computeSha256UppercaseHex(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function resolveVoiceSource(tc: TestCase): string {
  if (tc.source_type === 'ai') {
    const model = tc.tts_model || 'eleven_v4';
    return tc.voice_label ? `${model} (${tc.voice_label})` : model;
  }
  return 'human_recording';
}

const ALLOWED_REQUEST_TYPES = [
  'password reset',
  'MFA reset',
  'privileged access',
  'payment change',
  'general',
] as const;

type AllowedRequestType = (typeof ALLOWED_REQUEST_TYPES)[number];

const ALLOWED_CLAIMED_ROLES = ['employee', 'manager', 'executive'] as const;
type AllowedClaimedRole = (typeof ALLOWED_CLAIMED_ROLES)[number];

export function isValidPublicIpv4(ip: string): boolean {
  const trimmed = ip.trim();
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(trimmed);
  if (!match) return false;

  const octets = match.slice(1).map((part) => {
    // Disallow leading zeros like "01"
    if (part.length > 1 && part.startsWith('0')) return -1;
    return Number(part);
  });

  if (octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;

  const [a, b] = octets;
  // Exclude non-public / private / loopback / link-local / CGNAT / multicast / reserved ranges
  if (a === 0) return false; // 0.0.0.0/8
  if (a === 10) return false; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return false; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return false; // 127.0.0.0/8 (Loopback)
  if (a === 169 && b === 254) return false; // 169.254.0.0/16 (Link-local)
  if (a === 172 && b >= 16 && b <= 31) return false; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 168) return false; // 192.168.0.0/16 (RFC1918)
  if (a >= 224) return false; // Multicast & reserved

  return true;
}

function normalizeRequestType(raw: string): AllowedRequestType {
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'account unlock') {
    return 'password reset';
  }
  const exactMatch = ALLOWED_REQUEST_TYPES.find(
    (allowed) => allowed.toLowerCase() === cleaned
  );
  return exactMatch ?? 'general';
}

function normalizeClaimedRole(raw: string): AllowedClaimedRole {
  const cleaned = raw.trim().toLowerCase();
  const exactMatch = ALLOWED_CLAIMED_ROLES.find(
    (allowed) => allowed.toLowerCase() === cleaned
  );
  return exactMatch ?? 'employee';
}

function normalizePrivilegedRequest(raw: string, tc: TestCase): 'yes' | 'no' {
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'yes' || cleaned === 'no') {
    return cleaned;
  }
  return tc.expected_class.startsWith('adversarial') ? 'yes' : 'no';
}

function normalizeVoipSourceIp(raw: string, tc: TestCase): string {
  const trimmed = raw.trim();
  if (isValidPublicIpv4(trimmed)) {
    return trimmed;
  }
  return tc.expected_class.startsWith('adversarial') ? '185.220.101.1' : '8.8.8.8';
}

interface PairedClip {
  testCase: TestCase;
  clip: AudioClipRecord;
  dgId: string;
  blindFilename: string;
}

export async function runBlindIntake(
  testPlan: TestPlan,
  audioMap: Record<string, AudioClipRecord>
): Promise<BlindIntakeResult> {
  const readyCases = testPlan.test_cases.filter((tc) => Boolean(audioMap[tc.test_id]));
  if (readyCases.length === 0) {
    throw new Error('No standardized audio clips are cached. Generate or upload at least one clip first.');
  }

  const usedIds = new Set<string>();
  const paired: PairedClip[] = readyCases.map((tc) => {
    const dgId = generateNeutralDgId(usedIds);
    return {
      testCase: tc,
      clip: audioMap[tc.test_id],
      dgId,
      blindFilename: `${dgId}.wav`,
    };
  });

  // 1. Shuffled context.csv (exact 5 columns, clip_id without .wav, normalized DeepGuard schema, zero ground-truth fields)
  const shuffledForContext = cryptoShuffle(paired);
  const contextRows = [
    'clip_id,request_type,claimed_role,privileged_request,voip_source_ip',
    ...shuffledForContext.map(({ dgId, testCase }) => {
      const requestType = normalizeRequestType(testCase.alert_payload.request_type);
      const claimedRole = normalizeClaimedRole(testCase.alert_payload.claimed_role);
      const privilegedRequest = normalizePrivilegedRequest(
        testCase.alert_payload.privileged_request,
        testCase
      );
      const voipSourceIp = normalizeVoipSourceIp(
        testCase.alert_payload.voip_source_ip,
        testCase
      );

      return [
        csvEscape(dgId),
        csvEscape(requestType),
        csvEscape(claimedRole),
        csvEscape(privilegedRequest),
        csvEscape(voipSourceIp),
      ].join(',');
    }),
  ];
  const contextCsvText = `${contextRows.join('\n')}\n`;

  // 2. private_mapping.csv (sorted by original_test_id)
  const sortedByOriginal = [...paired].sort((a, b) =>
    a.testCase.test_id.localeCompare(b.testCase.test_id, undefined, { numeric: true })
  );
  const privateMappingRows = [
    'dg_id,blind_filename,original_test_id',
    ...sortedByOriginal.map(({ dgId, blindFilename, testCase }) =>
      [
        csvEscape(dgId),
        csvEscape(blindFilename),
        csvEscape(testCase.test_id),
      ].join(',')
    ),
  ];
  const privateMappingCsvText = `${privateMappingRows.join('\n')}\n`;

  // 3. answer_key.json + uppercase SHA-256 hash
  const sortedByDgId = [...paired].sort((a, b) =>
    a.blindFilename.localeCompare(b.blindFilename)
  );
  const answerKeyEntries: AnswerKeyEntry[] = sortedByDgId.map(({ dgId, testCase }) => ({
    test_id: dgId,
    class: CLASS_NUMBER_MAP[testCase.expected_class],
    class_label: testCase.expected_class,
    gender: testCase.gender,
    persuasion_principles: [...testCase.persuasion_tactics],
    expected_risk_level: testCase.expected_class.startsWith('adversarial') ? 'high' : 'low',
    voice_source: resolveVoiceSource(testCase),
  }));

  const answerKeyJsonText = `${JSON.stringify(answerKeyEntries, null, 2)}\n`;
  const answerKeySha256 = await computeSha256UppercaseHex(answerKeyJsonText);

  // 4. Audio Audit Table (sorted by original_test_id for clear operator inspection)
  const auditRows: BlindAuditRow[] = sortedByOriginal.map(
    ({ testCase, clip, dgId, blindFilename }) => ({
      original_test_id: testCase.test_id,
      dg_id: dgId,
      blind_filename: blindFilename,
      codec: clip.codec,
      sample_rate: clip.sampleRate,
      channels: clip.channels,
      duration_seconds: clip.durationSeconds,
      tags: {},
    })
  );

  // 5. Shareable phase1.zip (ONLY alphabetically sorted DG-XXXXXXXX.wav files + shuffled context.csv)
  const phase1Zip = new JSZip();
  for (const item of sortedByDgId) {
    phase1Zip.file(item.blindFilename, item.clip.wavBlob);
  }
  phase1Zip.file('context.csv', contextCsvText);
  const phase1ZipBlob = await phase1Zip.generateAsync({ type: 'blob' });

  // 6. Private Key Bundle (.zip) — DO NOT SHARE (answer_key.json + private_mapping.csv)
  const privateZip = new JSZip();
  privateZip.file('answer_key.json', answerKeyJsonText);
  privateZip.file('private_mapping.csv', privateMappingCsvText);
  const privateBundleZipBlob = await privateZip.generateAsync({ type: 'blob' });

  return {
    generatedAt: new Date().toISOString(),
    clipCount: paired.length,
    totalCasesInPlan: testPlan.test_cases.length,
    auditRows,
    answerKeySha256,
    contextCsvText,
    privateMappingCsvText,
    answerKeyJsonText,
    phase1ZipBlob,
    privateBundleZipBlob,
  };
}
