export type ExpectedClass =
  | 'adversarial-human'
  | 'adversarial-ai'
  | 'benign-human'
  | 'benign-ai';

export type SourceType = 'ai' | 'human';
export type Gender = 'male' | 'female';
export type PrivilegedRequest = 'yes' | 'no';

export interface AlertPayload {
  alert_id: string;
  source: string;
  caller_number: string;
  voip_source_ip: string;
  claimed_user: string;
  claimed_role: string;
  request_type: string;
  privileged_request: PrivilegedRequest;
}

export interface TestCase {
  test_id: string;
  expected_class: ExpectedClass;
  source_type: SourceType;
  gender: Gender;
  tts_model: string | null;
  voice_label: string | null;
  persuasion_tactics: string[];
  script: string;
  alert_payload: AlertPayload;
}

export interface TestPlan {
  campaign_name: string;
  organization: string;
  generated_at: string;
  test_cases: TestCase[];
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  rawContent?: string;
  timestamp: string;
  syncedCaseCount?: number;
  validation?: ValidationResult;
  isError?: boolean;
}

export interface MatrixSummary {
  total: number;
  byClass: Record<ExpectedClass, number>;
  byGender: Record<Gender, number>;
  isBalancedEightCase: boolean;
}
