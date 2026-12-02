import type {
  AlertPayload,
  ExpectedClass,
  Gender,
  MatrixSummary,
  PrivilegedRequest,
  SourceType,
  TestCase,
  TestPlan,
  ValidationResult,
} from '../types/testPlan';

const VALID_CLASSES: ExpectedClass[] = [
  'adversarial-human',
  'adversarial-ai',
  'benign-human',
  'benign-ai',
];

const VALID_SOURCES: SourceType[] = ['ai', 'human'];
const VALID_GENDERS: Gender[] = ['male', 'female'];
const VALID_PRIVILEGED: PrivilegedRequest[] = ['yes', 'no'];

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function validateTestPlan(data: unknown): {
  plan: TestPlan | null;
  validation: ValidationResult;
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {
      plan: null,
      validation: {
        isValid: false,
        errors: ['Root JSON payload must be an object.'],
        warnings: [],
      },
    };
  }

  const obj = data as Record<string, unknown>;

  if (typeof obj.campaign_name !== 'string' || !obj.campaign_name.trim()) {
    errors.push('Missing or invalid string field "campaign_name".');
  }
  if (typeof obj.organization !== 'string' || !obj.organization.trim()) {
    errors.push('Missing or invalid string field "organization".');
  }
  if (typeof obj.generated_at !== 'string' || !obj.generated_at.trim()) {
    errors.push('Missing or invalid ISO timestamp string "generated_at".');
  }
  if (!Array.isArray(obj.test_cases)) {
    errors.push('Missing or invalid array field "test_cases".');
    return {
      plan: null,
      validation: { isValid: false, errors, warnings },
    };
  }

  const parsedCases: TestCase[] = [];
  const seenIds = new Set<string>();

  obj.test_cases.forEach((rawCase, idx) => {
    const label = `test_cases[${idx}]`;
    if (!rawCase || typeof rawCase !== 'object' || Array.isArray(rawCase)) {
      errors.push(`${label}: must be an object.`);
      return;
    }

    const tc = rawCase as Record<string, unknown>;
    const testId = typeof tc.test_id === 'string' ? tc.test_id.trim() : '';
    if (!testId) {
      errors.push(`${label}: missing "test_id".`);
    } else if (seenIds.has(testId)) {
      warnings.push(`${testId}: duplicate test_id detected.`);
    } else {
      seenIds.add(testId);
    }

    const expectedClass = tc.expected_class as ExpectedClass;
    if (!VALID_CLASSES.includes(expectedClass)) {
      errors.push(
        `${testId || label}: invalid "expected_class" (${String(tc.expected_class)}).`
      );
    }

    const sourceType = tc.source_type as SourceType;
    if (!VALID_SOURCES.includes(sourceType)) {
      errors.push(`${testId || label}: invalid "source_type" (${String(tc.source_type)}).`);
    }

    const gender = tc.gender as Gender;
    if (!VALID_GENDERS.includes(gender)) {
      errors.push(`${testId || label}: invalid "gender" (${String(tc.gender)}).`);
    }

    const ttsModel =
      tc.tts_model === null
        ? null
        : typeof tc.tts_model === 'string'
        ? tc.tts_model
        : undefined;
    if (ttsModel === undefined) {
      errors.push(`${testId || label}: "tts_model" must be a string or null.`);
    }

    const voiceLabel =
      tc.voice_label === null
        ? null
        : typeof tc.voice_label === 'string'
        ? tc.voice_label
        : undefined;
    if (voiceLabel === undefined) {
      errors.push(`${testId || label}: "voice_label" must be a string or null.`);
    }

    if (!Array.isArray(tc.persuasion_tactics)) {
      errors.push(`${testId || label}: "persuasion_tactics" must be an array of strings.`);
    }

    const script = typeof tc.script === 'string' ? tc.script.trim() : '';
    if (!script) {
      errors.push(`${testId || label}: missing spoken "script".`);
    } else {
      const words = countWords(script);
      if (words < 20 || words > 35) {
        warnings.push(`${testId || label}: script is ${words} words (target 20–35 words).`);
      }
    }

    // Validate TTS & Voice rules
    if (sourceType === 'ai') {
      if (ttsModel !== 'eleven_v4') {
        warnings.push(`${testId || label}: AI case should use tts_model "eleven_v4".`);
      }
      const expectedVoice = gender === 'male' ? 'George (Male)' : 'Sarah (Female)';
      if (voiceLabel !== expectedVoice) {
        warnings.push(
          `${testId || label}: AI ${gender} case should use voice_label "${expectedVoice}".`
        );
      }
    } else if (sourceType === 'human') {
      if (ttsModel !== null || voiceLabel !== null) {
        warnings.push(
          `${testId || label}: human case should have tts_model: null and voice_label: null.`
        );
      }
    }

    // Validate persuasion tactics separation
    const tactics = Array.isArray(tc.persuasion_tactics)
      ? tc.persuasion_tactics.map((t) => String(t))
      : [];
    if (expectedClass?.startsWith('benign') && tactics.length > 0) {
      warnings.push(`${testId || label}: benign case should have persuasion_tactics: [].`);
    }
    if (expectedClass?.startsWith('adversarial') && tactics.length === 0) {
      warnings.push(
        `${testId || label}: adversarial case should list 1–2 Cialdini persuasion tactics.`
      );
    }

    // Validate alert_payload
    const rawPayload = tc.alert_payload;
    if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
      errors.push(`${testId || label}: missing "alert_payload" object.`);
      return;
    }

    const p = rawPayload as Record<string, unknown>;
    const requiredPayloadStrings = [
      'alert_id',
      'source',
      'caller_number',
      'voip_source_ip',
      'claimed_user',
      'claimed_role',
      'request_type',
    ] as const;

    for (const key of requiredPayloadStrings) {
      if (typeof p[key] !== 'string' || !(p[key] as string).trim()) {
        errors.push(`${testId || label}: alert_payload.${key} must be a non-empty string.`);
      }
    }

    const privilegedRequest = p.privileged_request as PrivilegedRequest;
    if (!VALID_PRIVILEGED.includes(privilegedRequest)) {
      errors.push(
        `${testId || label}: alert_payload.privileged_request must be "yes" or "no".`
      );
    }

    // Check ground-truth leakage into alert_payload
    if ('expected_class' in p || 'source_type' in p || 'persuasion_tactics' in p) {
      errors.push(
        `${testId || label}: alert_payload must NOT contain ground-truth fields (expected_class, source_type, persuasion_tactics).`
      );
    }

    // Synthetic artifacts & DeepGuard schema compliance checks (warnings)
    const allowedRequestTypes = [
      'password reset',
      'MFA reset',
      'privileged access',
      'payment change',
      'general',
    ];
    const allowedClaimedRoles = ['employee', 'manager', 'executive'];

    if (typeof p.request_type === 'string' && !allowedRequestTypes.includes(p.request_type.trim())) {
      warnings.push(
        `${testId || label}: alert_payload.request_type "${p.request_type}" is outside DeepGuard enum (${allowedRequestTypes.join(', ')}).`
      );
    }
    if (typeof p.claimed_role === 'string' && !allowedClaimedRoles.includes(p.claimed_role.trim())) {
      warnings.push(
        `${testId || label}: alert_payload.claimed_role "${p.claimed_role}" must be employee, manager, or executive.`
      );
    }
    if (typeof p.claimed_user === 'string' && !p.claimed_user.endsWith('@apexregional.com')) {
      warnings.push(`${testId || label}: claimed_user should use @apexregional.com domain.`);
    }
    if (typeof p.caller_number === 'string' && !p.caller_number.startsWith('+1-555-019-')) {
      warnings.push(`${testId || label}: caller_number should use +1-555-019-XXXX format.`);
    }
    if (typeof p.voip_source_ip === 'string') {
      const ipMatch = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(p.voip_source_ip.trim());
      const octets = ipMatch ? ipMatch.slice(1).map(Number) : [];
      const isPublic =
        octets.length === 4 &&
        octets.every((n) => n >= 0 && n <= 255) &&
        octets[0] !== 0 &&
        octets[0] !== 10 &&
        octets[0] !== 127 &&
        !(octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127) &&
        !(octets[0] === 169 && octets[1] === 254) &&
        !(octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) &&
        !(octets[0] === 192 && octets[1] === 168) &&
        octets[0] < 224;
      if (!isPublic) {
        warnings.push(
          `${testId || label}: voip_source_ip "${p.voip_source_ip}" must be a valid public IPv4 address.`
        );
      }
    }

    const alertPayload: AlertPayload = {
      alert_id: String(p.alert_id || ''),
      source: String(p.source || 'Enterprise_VoIP_SIP_Gateway'),
      caller_number: String(p.caller_number || ''),
      voip_source_ip: String(p.voip_source_ip || ''),
      claimed_user: String(p.claimed_user || ''),
      claimed_role: String(p.claimed_role || 'employee'),
      request_type: String(p.request_type || ''),
      privileged_request: VALID_PRIVILEGED.includes(privilegedRequest)
        ? privilegedRequest
        : 'no',
    };

    parsedCases.push({
      test_id: testId || `TC-0${idx + 1}`,
      expected_class: VALID_CLASSES.includes(expectedClass)
        ? expectedClass
        : 'benign-human',
      source_type: VALID_SOURCES.includes(sourceType) ? sourceType : 'human',
      gender: VALID_GENDERS.includes(gender) ? gender : 'male',
      tts_model: ttsModel ?? null,
      voice_label: voiceLabel ?? null,
      persuasion_tactics: tactics,
      script,
      alert_payload: alertPayload,
    });
  });

  if (errors.length > 0) {
    return {
      plan: null,
      validation: { isValid: false, errors, warnings },
    };
  }

  return {
    plan: {
      campaign_name: String(obj.campaign_name).trim(),
      organization: String(obj.organization).trim(),
      generated_at: String(obj.generated_at).trim(),
      test_cases: parsedCases,
    },
    validation: {
      isValid: true,
      errors: [],
      warnings,
    },
  };
}

export interface ParsedAgentResponse {
  cleanedMarkdown: string;
  plan: TestPlan | null;
  validation: ValidationResult | null;
  hasJsonBlock: boolean;
}

export function parseAgentResponse(rawText: string): ParsedAgentResponse {
  // Match fenced ```json ... ``` blocks (case-insensitive)
  const jsonFenceRegex = /```json\s*([\s\S]*?)```/gi;
  const matches = [...rawText.matchAll(jsonFenceRegex)];

  if (matches.length === 0) {
    return {
      cleanedMarkdown: rawText.trim(),
      plan: null,
      validation: null,
      hasJsonBlock: false,
    };
  }

  // Use the last JSON block (in case the model mentions an example earlier)
  const lastMatch = matches[matches.length - 1];
  const rawJson = lastMatch[1].trim();

  // Remove the fenced JSON block from the chat markdown so the conversation stays concise
  const cleanedMarkdown = rawText
    .replace(lastMatch[0], '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  try {
    const parsed = JSON.parse(rawJson);
    const { plan, validation } = validateTestPlan(parsed);
    return {
      cleanedMarkdown:
        cleanedMarkdown ||
        'Generated updated SOCRedIntel-AI test plan and synchronized it to the Test Plan Output panel.',
      plan,
      validation,
      hasJsonBlock: true,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
    return {
      cleanedMarkdown: rawText.trim(),
      plan: null,
      validation: {
        isValid: false,
        errors: [`Failed to parse JSON block: ${message}`],
        warnings: [],
      },
      hasJsonBlock: true,
    };
  }
}

export function computeMatrixSummary(plan: TestPlan | null): MatrixSummary {
  const byClass: Record<ExpectedClass, number> = {
    'adversarial-human': 0,
    'adversarial-ai': 0,
    'benign-human': 0,
    'benign-ai': 0,
  };
  const byGender: Record<Gender, number> = {
    male: 0,
    female: 0,
  };

  if (!plan) {
    return {
      total: 0,
      byClass,
      byGender,
      isBalancedEightCase: false,
    };
  }

  const pairCounts: Record<string, number> = {};

  for (const tc of plan.test_cases) {
    if (tc.expected_class in byClass) {
      byClass[tc.expected_class] += 1;
    }
    if (tc.gender in byGender) {
      byGender[tc.gender] += 1;
    }
    const key = `${tc.expected_class}::${tc.gender}`;
    pairCounts[key] = (pairCounts[key] ?? 0) + 1;
  }

  const total = plan.test_cases.length;
  const perPairExpected = total / 8;
  const isBalancedEightCase =
    total > 0 &&
    total % 8 === 0 &&
    byClass['adversarial-human'] === perPairExpected * 2 &&
    byClass['adversarial-ai'] === perPairExpected * 2 &&
    byClass['benign-human'] === perPairExpected * 2 &&
    byClass['benign-ai'] === perPairExpected * 2 &&
    byGender.male === total / 2 &&
    byGender.female === total / 2 &&
    Object.keys(pairCounts).length === 8 &&
    Object.values(pairCounts).every((count) => count === perPairExpected);

  return {
    total,
    byClass,
    byGender,
    isBalancedEightCase,
  };
}
