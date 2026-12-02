import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  AudioWaveform,
  CheckCircle2,
  Loader2,
  Mic,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { AudioClipRecord } from '../types/audio';
import type { ExpectedClass, MatrixSummary, TestCase, TestPlan } from '../types/testPlan';
import { countWords } from '../utils/testPlanParser';

interface HumanReadablePlanProps {
  testPlan: TestPlan | null;
  summary: MatrixSummary;
  isLoading: boolean;
  hasElevenLabsKey: boolean;
  audioMap: Record<string, AudioClipRecord>;
  processingAudioIds: Record<string, boolean>;
  audioErrors: Record<string, string>;
  batchProgress: { current: number; total: number } | null;
  overwriteCached: boolean;
  onOverwriteCachedChange: (next: boolean) => void;
  onGenerateSingleAiAudio: (testCase: TestCase) => Promise<void>;
  onGenerateAllMissingAiAudio: () => Promise<void>;
  onUploadAudioFile: (testCase: TestCase, file: File) => Promise<void>;
  onRemoveAudio: (testId: string) => Promise<void>;
  onDeleteCase: (testId: string) => void;
  onGenerateFullMatrix: () => void;
}

type FilterOption = 'all' | ExpectedClass;

const DISABLED_TTS_TOOLTIP =
  'Enter an ElevenLabs API key in Settings to synthesize live TTS';

const CLASS_STYLE: Record<
  ExpectedClass,
  { badge: string; label: string; shortLabel: string; countColor: string }
> = {
  'adversarial-ai': {
    badge: 'bg-rose-950/75 text-rose-300 border-rose-800/80',
    label: 'adversarial-ai',
    shortLabel: 'Adv. AI',
    countColor: 'text-rose-300',
  },
  'adversarial-human': {
    badge: 'bg-amber-950/75 text-amber-300 border-amber-800/80',
    label: 'adversarial-human',
    shortLabel: 'Adv. Human',
    countColor: 'text-amber-300',
  },
  'benign-human': {
    badge: 'bg-emerald-950/75 text-emerald-300 border-emerald-800/80',
    label: 'benign-human',
    shortLabel: 'Benign Human',
    countColor: 'text-emerald-300',
  },
  'benign-ai': {
    badge: 'bg-emerald-950/60 text-emerald-200 border-emerald-700/75',
    label: 'benign-ai',
    shortLabel: 'Benign AI',
    countColor: 'text-emerald-200',
  },
};

const FILTER_OPTIONS: { value: FilterOption; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'adversarial-human', label: 'Adv. Human' },
  { value: 'adversarial-ai', label: 'Adv. AI' },
  { value: 'benign-human', label: 'Benign Human' },
  { value: 'benign-ai', label: 'Benign AI' },
];

export function HumanReadablePlan({
  testPlan,
  summary,
  isLoading,
  hasElevenLabsKey,
  audioMap,
  processingAudioIds,
  audioErrors,
  batchProgress,
  overwriteCached,
  onOverwriteCachedChange,
  onGenerateSingleAiAudio,
  onGenerateAllMissingAiAudio,
  onUploadAudioFile,
  onRemoveAudio,
  onDeleteCase,
  onGenerateFullMatrix,
}: HumanReadablePlanProps) {
  const [classFilter, setClassFilter] = useState<FilterOption>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredCases = useMemo(() => {
    if (!testPlan) return [];
    const q = searchQuery.trim().toLowerCase();
    return testPlan.test_cases.filter((tc) => {
      if (classFilter !== 'all' && tc.expected_class !== classFilter) {
        return false;
      }
      if (!q) return true;
      return (
        tc.test_id.toLowerCase().includes(q) ||
        tc.script.toLowerCase().includes(q) ||
        tc.expected_class.toLowerCase().includes(q) ||
        tc.alert_payload.claimed_user.toLowerCase().includes(q) ||
        tc.alert_payload.request_type.toLowerCase().includes(q) ||
        tc.persuasion_tactics.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [testPlan, classFilter, searchQuery]);

  const audioStats = useMemo(() => {
    if (!testPlan) {
      return { ready: 0, total: 0, aiTotal: 0, aiMissing: 0 };
    }
    const total = testPlan.test_cases.length;
    let ready = 0;
    let aiTotal = 0;
    let aiMissing = 0;
    for (const tc of testPlan.test_cases) {
      const hasClip = Boolean(audioMap[tc.test_id]);
      if (hasClip) ready += 1;
      if (tc.source_type === 'ai') {
        aiTotal += 1;
        if (!hasClip) aiMissing += 1;
      }
    }
    return { ready, total, aiTotal, aiMissing };
  }, [testPlan, audioMap]);

  if (!testPlan && isLoading) {
    return (
      <div className="p-5 space-y-4">
        <div className="h-16 rounded-lg bg-slate-900/80 border border-slate-800 animate-pulse" />
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-40 rounded-lg bg-slate-900/70 border border-slate-800 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (!testPlan || testPlan.test_cases.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="max-w-md text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-sky-400">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-slate-100">
              No Test Plan Matrix Generated Yet
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Generate the balanced 8-case matrix (TC-01 through TC-08) to inspect spoken
              scripts, synthesize or upload 16kHz Mono WAV clips, and run blind intake.
            </p>
          </div>
          <button
            type="button"
            onClick={onGenerateFullMatrix}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white transition-colors disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Generate Full 8-Case Matrix</span>
          </button>
        </div>
      </div>
    );
  }

  const targetAiCount = overwriteCached ? audioStats.aiTotal : audioStats.aiMissing;
  const isBatchDisabled =
    !hasElevenLabsKey || Boolean(batchProgress) || targetAiCount === 0;
  const batchTooltip = !hasElevenLabsKey
    ? DISABLED_TTS_TOOLTIP
    : targetAiCount === 0
    ? 'All AI clips are already cached. Enable "Overwrite Cached" to regenerate.'
    : undefined;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Summary & Audio Readiness Bar */}
      <div className="shrink-0 px-5 py-3.5 border-b border-slate-800 bg-[#0E1628] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-300">
            <span className="font-mono font-medium text-slate-100">
              {testPlan.campaign_name}
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span>{testPlan.organization}</span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-slate-400">
              {summary.total} {summary.total === 1 ? 'case' : 'cases'}
            </span>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 font-medium ${
              summary.isBalancedEightCase ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {summary.isBalancedEightCase ? (
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {summary.isBalancedEightCase
                ? `Balanced ${summary.total}-Case Matrix (50/50)`
                : `Matrix Unbalanced (${summary.total} cases)`}
            </span>
          </div>
        </div>

        {/* 4-Class + Gender Counts Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 border border-slate-800 rounded-lg bg-[#0B1120] divide-y sm:divide-y-0 sm:divide-x divide-slate-800">
          {(
            [
              'adversarial-human',
              'adversarial-ai',
              'benign-human',
              'benign-ai',
            ] as ExpectedClass[]
          ).map((cls) => (
            <div key={cls} className="px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-400 truncate">
                {CLASS_STYLE[cls].shortLabel}
              </span>
              <span
                className={`font-mono text-sm font-semibold tabular-nums ${CLASS_STYLE[cls].countColor}`}
              >
                {summary.byClass[cls]}
              </span>
            </div>
          ))}
          <div className="px-3 py-2 flex items-center justify-between gap-2 col-span-2 sm:col-span-3 xl:col-span-1 border-t xl:border-t-0 border-slate-800">
            <span className="text-xs text-slate-400">Male / Female</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-slate-100">
              {summary.byGender.male} / {summary.byGender.female}
            </span>
          </div>
        </div>

        {/* Audio Pipeline Readiness & Batch TTS Controls */}
        <div className="rounded-lg border border-slate-800 bg-[#0B1120] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <AudioWaveform
              className={`w-4 h-4 shrink-0 ${
                audioStats.ready === audioStats.total && audioStats.total > 0
                  ? 'text-emerald-400'
                  : 'text-sky-400'
              }`}
              aria-hidden="true"
            />
            <span className="font-medium text-slate-200">
              Audio Ready:{' '}
              <span
                className={`font-mono tabular-nums font-semibold ${
                  audioStats.ready === audioStats.total && audioStats.total > 0
                    ? 'text-emerald-300'
                    : audioStats.ready > 0
                    ? 'text-amber-300'
                    : 'text-slate-300'
                }`}
              >
                {audioStats.ready}/{audioStats.total}
              </span>
            </span>
            <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-400 hidden sm:inline">
              16kHz Mono PCM WAV Cache
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 select-none cursor-pointer">
              <input
                type="checkbox"
                checked={overwriteCached}
                onChange={(e) => onOverwriteCachedChange(e.target.checked)}
                disabled={Boolean(batchProgress)}
                className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-900 accent-sky-500 cursor-pointer"
              />
              <span>Overwrite Cached</span>
            </label>

            <span title={batchTooltip} className="inline-flex">
              <button
                type="button"
                onClick={() => void onGenerateAllMissingAiAudio()}
                disabled={isBatchDisabled}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                {batchProgress ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span className="font-mono tabular-nums">
                      Generating {batchProgress.current}/{batchProgress.total}…
                    </span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Generate All Missing AI Clips</span>
                  </>
                )}
              </button>
            </span>
          </div>
        </div>

        {/* Filter & Search Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-[#0B1120] border border-slate-800"
            role="group"
            aria-label="Filter test cases by class"
          >
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setClassFilter(opt.value)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  classFilter === opt.value
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search
              className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by ID, user, tactic, or script..."
              aria-label="Search test cases"
              className="w-full rounded-md bg-[#0B1120] border border-slate-800 focus:border-sky-500 focus:outline-none pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500"
            />
          </div>
        </div>
      </div>

      {/* Scrollable Test Case Cards */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3.5">
        {filteredCases.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            No test cases match the current filter.
          </div>
        ) : (
          filteredCases.map((tc) => (
            <TestCaseCard
              key={tc.test_id}
              testCase={tc}
              hasElevenLabsKey={hasElevenLabsKey}
              audioClip={audioMap[tc.test_id] ?? null}
              isAudioBusy={Boolean(processingAudioIds[tc.test_id])}
              audioError={audioErrors[tc.test_id] ?? null}
              onGenerateAiAudio={() => void onGenerateSingleAiAudio(tc)}
              onUploadAudio={(file) => void onUploadAudioFile(tc, file)}
              onRemoveAudio={() => void onRemoveAudio(tc.test_id)}
              onDelete={() => onDeleteCase(tc.test_id)}
            />
          ))
        )}
      </div>
    </div>
  );
}

interface TestCaseCardProps {
  testCase: TestCase;
  hasElevenLabsKey: boolean;
  audioClip: AudioClipRecord | null;
  isAudioBusy: boolean;
  audioError: string | null;
  onGenerateAiAudio: () => void;
  onUploadAudio: (file: File) => void;
  onRemoveAudio: () => void;
  onDelete: () => void;
}

function TestCaseCard({
  testCase,
  hasElevenLabsKey,
  audioClip,
  isAudioBusy,
  audioError,
  onGenerateAiAudio,
  onUploadAudio,
  onRemoveAudio,
  onDelete,
}: TestCaseCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const style = CLASS_STYLE[testCase.expected_class];
  const wordCount = countWords(testCase.script);
  const wordCountInRange = wordCount >= 20 && wordCount <= 35;
  const isAdversarial = testCase.expected_class.startsWith('adversarial');
  const isAi = testCase.source_type === 'ai';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadAudio(file);
    }
    // Reset so re-uploading the same file triggers onChange
    e.target.value = '';
  };

  return (
    <article className="rounded-lg border border-slate-800 bg-[#111827] hover:border-slate-700/90 transition-colors">
      {/* Row 1: Identity, Class Badge, Voice & Gender Metadata, Delete */}
      <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="font-mono text-sm font-semibold text-white tabular-nums">
            {testCase.test_id}
          </span>
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${style.badge}`}
          >
            {style.label}
          </span>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
            <span className="capitalize text-slate-300">{testCase.gender}</span>
            <span aria-hidden="true">·</span>
            <span>
              {testCase.voice_label
                ? `${testCase.voice_label} (${testCase.tts_model ?? 'eleven_v4'})`
                : 'Human Recording (TTS: null)'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete test case ${testCase.test_id}`}
          title={`Delete ${testCase.test_id}`}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium text-slate-400 hover:text-rose-300 hover:bg-rose-950/40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Delete</span>
        </button>
      </div>

      {/* Row 2: Full Spoken Script */}
      <div className="px-4 py-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
          <span className="font-medium text-slate-300">Spoken Script</span>
          <span
            className={`font-mono tabular-nums ${
              wordCountInRange ? 'text-slate-400' : 'text-amber-300'
            }`}
          >
            {wordCount} words{wordCountInRange ? '' : ' (target 20–35)'}
          </span>
        </div>
        <p className="text-[15px] leading-relaxed text-slate-100">
          “{testCase.script}”
        </p>
      </div>

      {/* Row 3: Audio Synthesis / Upload / Cached 16kHz Mono WAV Playback */}
      <div className="px-4 py-3 border-t border-slate-800/80 bg-[#0B1120]/70 space-y-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept={
            isAi
              ? '.wav,.mp3,audio/wav,audio/mpeg'
              : '.m4a,.wav,.mp3,audio/mp4,audio/x-m4a,audio/wav,audio/mpeg'
          }
          onChange={handleFileChange}
          className="hidden"
          aria-hidden="true"
        />

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {isAi ? (
              <>
                <span
                  title={!hasElevenLabsKey ? DISABLED_TTS_TOOLTIP : undefined}
                  className="inline-flex"
                >
                  <button
                    type="button"
                    onClick={onGenerateAiAudio}
                    disabled={!hasElevenLabsKey || isAudioBusy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  >
                    {isAudioBusy ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>Processing WAV…</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Generate Audio (ElevenLabs)</span>
                      </>
                    )}
                  </button>
                </span>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isAudioBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>Upload Existing Audio</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isAudioBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
              >
                {isAudioBusy ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" aria-hidden="true" />
                    <span>Standardizing to 16kHz Mono…</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    <span>Upload Recording (.m4a / .wav / .mp3)</span>
                  </>
                )}
              </button>
            )}
          </div>

          {audioClip && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-emerald-950/70 text-emerald-300 border border-emerald-800/80 whitespace-nowrap">
                <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Cached (16kHz Mono WAV)</span>
                <span className="text-emerald-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums">
                  {audioClip.durationSeconds.toFixed(2)}s
                </span>
              </span>

              <button
                type="button"
                onClick={onRemoveAudio}
                disabled={isAudioBusy}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-slate-400 hover:text-rose-300 hover:bg-rose-950/40 transition-colors whitespace-nowrap cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove Audio</span>
              </button>
            </div>
          )}
        </div>

        {audioClip && (
          <div className="pt-0.5">
            <audio
              controls
              preload="metadata"
              src={audioClip.objectUrl}
              className="w-full h-9 rounded"
            />
          </div>
        )}

        {audioError && (
          <div className="flex items-start gap-2 text-xs text-rose-300 pt-0.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{audioError}</span>
          </div>
        )}
      </div>

      {/* Row 4: Structured Attributes (Persuasion Tactics, IoCs, Alert Payload) */}
      <div className="px-4 py-3 border-t border-slate-800/80 bg-[#0D1424]/70 rounded-b-lg grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="space-y-0.5">
          <div className="text-slate-500">Persuasion Tactics</div>
          <div className="text-slate-200 font-medium">
            {testCase.persuasion_tactics.length > 0
              ? testCase.persuasion_tactics.join(' · ')
              : 'None (Standard Procedure)'}
          </div>
        </div>

        <div className="space-y-0.5">
          <div className="text-slate-500">VoIP Source IP &amp; Privilege</div>
          <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
            <span className={isAdversarial ? 'text-rose-300' : 'text-emerald-300'}>
              {testCase.alert_payload.voip_source_ip}
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span
              className={
                testCase.alert_payload.privileged_request === 'yes'
                  ? 'text-amber-300'
                  : 'text-slate-300'
              }
            >
              privileged: {testCase.alert_payload.privileged_request}
            </span>
          </div>
        </div>

        <div className="space-y-0.5">
          <div className="text-slate-500">Alert Payload Context</div>
          <div
            className="text-slate-300 truncate"
            title={`${testCase.alert_payload.claimed_user} (${testCase.alert_payload.claimed_role}) · ${testCase.alert_payload.request_type}`}
          >
            <span className="font-mono text-slate-200">
              {testCase.alert_payload.alert_id}
            </span>
            <span className="text-slate-600 mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>{testCase.alert_payload.request_type}</span>
          </div>
          <div className="font-mono text-[11px] text-slate-400 truncate">
            {testCase.alert_payload.claimed_user} · {testCase.alert_payload.caller_number}
          </div>
        </div>
      </div>
    </article>
  );
}
