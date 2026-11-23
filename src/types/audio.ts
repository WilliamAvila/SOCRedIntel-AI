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

export interface BlindAuditRow {
  original_test_id: string;
  dg_id: string;
  blind_filename: string;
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
}

export interface BlindIntakeResult {
  generatedAt: string;
  clipCount: number;
  totalCasesInPlan: number;
  auditRows: BlindAuditRow[];
  answerKeySha256: string;
  contextCsvText: string;
  privateMappingCsvText: string;
  answerKeyJsonText: string;
  phase1ZipBlob: Blob;
  privateBundleZipBlob: Blob;
}
