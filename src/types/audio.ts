import type { ExpectedClass, Gender } from './testPlan';

export interface CachedAudioClip {
  test_id: string;
  wavBlob: Blob;
  durationSeconds: number;
  sampleRate: number;
  channels: number;
  codec: 'pcm_s16le';
  sourceOrigin: 'elevenlabs' | 'upload';
  originalFilename?: string;
  cachedAt: string;
}

export interface AudioClipRecord extends CachedAudioClip {
  objectUrl: string;
}

export type AlertFormat = 'json' | 'log' | 'eml';

export interface GeneratedAlertArtifact {
  dg_id: string;
  alert_file: string;
  format: AlertFormat;
  content: string;
  ioc_ips: string[];
  ioc_domains: string[];
  ioc_urls: string[];
  ioc_emails: string[];
  ioc_md5: string[];
  ioc_sha256: string[];
  ioc_registry_keys: string[];
  decoys_injected: string[];
}

export interface BlindAuditRow {
  original_test_id: string;
  dg_id: string;
  blind_filename: string;
  alert_file: string;
  alert_format: AlertFormat;
  ioc_total: number;
  decoy_total: number;
  codec: 'pcm_s16le';
  sample_rate: number;
  channels: number;
  duration_seconds: number;
  tags: Record<string, never>;
}

export interface AnswerKeyEntry {
  test_id: string;
  class: 1 | 2 | 3 | 4;
  class_label: ExpectedClass;
  gender: Gender;
  persuasion_principles: string[];
  expected_risk_level: 'high' | 'low';
  voice_source: string;
  alert_file: string;
  ioc_ips: string[];
  ioc_domains: string[];
  ioc_urls: string[];
  ioc_emails: string[];
  ioc_md5: string[];
  ioc_sha256: string[];
  ioc_registry_keys: string[];
  decoys_injected: string[];
}

export interface BlindIntakeResult {
  generatedAt: string;
  clipCount: number;
  totalCasesInPlan: number;
  auditRows: BlindAuditRow[];
  generatedAlerts: GeneratedAlertArtifact[];
  answerKeySha256: string;
  contextCsvText: string;
  privateMappingCsvText: string;
  answerKeyJsonText: string;
  phase1ZipBlob: Blob;
  privateBundleZipBlob: Blob;
}
