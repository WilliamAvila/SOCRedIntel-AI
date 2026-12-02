import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Code2, ShieldCheck, TableProperties } from 'lucide-react';
import { HeaderBanner } from './components/HeaderBanner';
import { SystemInstructionsModal } from './components/SystemInstructionsModal';
import { ElevenLabsSettingsModal } from './components/ElevenLabsSettingsModal';
import { ChatPanel } from './components/ChatPanel';
import { HumanReadablePlan } from './components/HumanReadablePlan';
import { ColabJsonExport } from './components/ColabJsonExport';
import { BlindIntakeTab } from './components/BlindIntakeTab';
import { DEFAULT_SYSTEM_INSTRUCTIONS, QUICK_PROMPTS } from './constants/systemPrompt';
import type { AudioClipRecord, BlindIntakeResult, CachedAudioClip } from './types/audio';
import type { ChatMessage, TestCase, TestPlan } from './types/testPlan';
import {
  clearAllCachedClips,
  deleteCachedClip,
  getAllCachedClips,
  saveCachedClip,
} from './utils/audioCacheDb';
import {
  standardizeAudioTo16kMonoWav,
  synthesizeElevenLabsAudio,
} from './utils/audioProcessing';
import {
  computeMatrixSummary,
  parseAgentResponse,
  validateTestPlan,
} from './utils/testPlanParser';

type RightTab = 'human' | 'json' | 'blind';

const STORAGE_KEYS = {
  systemPrompt: 'socredintel_system_prompt_v2',
  testPlan: 'socredintel_test_plan_v1',
};

// Stored strictly in sessionStorage (never localStorage) so it clears when the tab closes
const ELEVENLABS_SESSION_KEY = 'socredintel_elevenlabs_api_key_session';

function formatTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [systemInstruction, setSystemInstruction] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.systemPrompt);
      return saved && saved.trim() ? saved : DEFAULT_SYSTEM_INSTRUCTIONS;
    } catch {
      return DEFAULT_SYSTEM_INSTRUCTIONS;
    }
  });

  const [testPlan, setTestPlan] = useState<TestPlan | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.testPlan);
      if (!saved) return null;
      const parsed = JSON.parse(saved) as unknown;
      const { plan } = validateTestPlan(parsed);
      return plan;
    } catch {
      return null;
    }
  });

  // Session-only BYOK ElevenLabs API key
  const [elevenLabsApiKey, setElevenLabsApiKey] = useState<string>(() => {
    try {
      return sessionStorage.getItem(ELEVENLABS_SESSION_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<RightTab>('human');
  const [isSystemModalOpen, setIsSystemModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);

  // Audio cache & pipeline state
  const [audioMap, setAudioMap] = useState<Record<string, AudioClipRecord>>({});
  const audioMapRef = useRef<Record<string, AudioClipRecord>>({});
  const [processingAudioIds, setProcessingAudioIds] = useState<Record<string, boolean>>({});
  const [audioErrors, setAudioErrors] = useState<Record<string, string>>({});
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [overwriteCached, setOverwriteCached] = useState(false);
  const [blindIntakeResult, setBlindIntakeResult] = useState<BlindIntakeResult | null>(null);

  useEffect(() => {
    audioMapRef.current = audioMap;
  }, [audioMap]);

  // Hydrate cached 16kHz Mono WAV clips from IndexedDB on mount
  useEffect(() => {
    let isMounted = true;
    getAllCachedClips()
      .then((clips) => {
        if (!isMounted) return;
        const nextMap: Record<string, AudioClipRecord> = {};
        for (const clip of clips) {
          nextMap[clip.test_id] = {
            ...clip,
            objectUrl: URL.createObjectURL(clip.wavBlob),
          };
        }
        setAudioMap(nextMap);
      })
      .catch((err) => {
        console.error('Failed to load cached audio clips from IndexedDB:', err);
      });

    return () => {
      isMounted = false;
      for (const entry of Object.values(audioMapRef.current)) {
        URL.revokeObjectURL(entry.objectUrl);
      }
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.systemPrompt, systemInstruction);
    } catch {
      // Ignore storage quota errors
    }
  }, [systemInstruction]);

  useEffect(() => {
    try {
      if (testPlan) {
        localStorage.setItem(STORAGE_KEYS.testPlan, JSON.stringify(testPlan));
      } else {
        localStorage.removeItem(STORAGE_KEYS.testPlan);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [testPlan]);

  const handleSaveElevenLabsKey = useCallback((nextKey: string) => {
    const trimmed = nextKey.trim();
    setElevenLabsApiKey(trimmed);
    try {
      if (trimmed) {
        sessionStorage.setItem(ELEVENLABS_SESSION_KEY, trimmed);
      } else {
        sessionStorage.removeItem(ELEVENLABS_SESSION_KEY);
      }
    } catch {
      // Ignore sessionStorage restrictions
    }
  }, []);

  const summary = useMemo(() => computeMatrixSummary(testPlan), [testPlan]);
  const isPromptModified =
    systemInstruction.trim() !== DEFAULT_SYSTEM_INSTRUCTIONS.trim();
  const hasElevenLabsKey = elevenLabsApiKey.trim().length > 0;
  const cachedClipCount = Object.keys(audioMap).length;

  const readyAudioForPlanCount = useMemo(() => {
    if (!testPlan) return 0;
    return testPlan.test_cases.filter((tc) => Boolean(audioMap[tc.test_id])).length;
  }, [testPlan, audioMap]);

  const upsertCachedClip = useCallback(async (clip: CachedAudioClip) => {
    await saveCachedClip(clip);
    const nextUrl = URL.createObjectURL(clip.wavBlob);
    setAudioMap((prev) => {
      const existing = prev[clip.test_id];
      if (existing) {
        URL.revokeObjectURL(existing.objectUrl);
      }
      return {
        ...prev,
        [clip.test_id]: {
          ...clip,
          objectUrl: nextUrl,
        },
      };
    });
    setBlindIntakeResult(null);
  }, []);

  const handleGenerateSingleAiAudio = useCallback(
    async (testCase: TestCase) => {
      if (!elevenLabsApiKey.trim()) return;
      const id = testCase.test_id;

      setProcessingAudioIds((prev) => ({ ...prev, [id]: true }));
      setAudioErrors((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });

      try {
        const standardized = await synthesizeElevenLabsAudio(testCase, elevenLabsApiKey);
        await upsertCachedClip({
          test_id: id,
          wavBlob: standardized.wavBlob,
          durationSeconds: standardized.durationSeconds,
          sampleRate: standardized.sampleRate,
          channels: standardized.channels,
          codec: standardized.codec,
          sourceOrigin: 'elevenlabs',
          cachedAt: new Date().toISOString(),
        });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to synthesize ElevenLabs audio.';
        setAudioErrors((prev) => ({ ...prev, [id]: message }));
      } finally {
        setProcessingAudioIds((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
    },
    [elevenLabsApiKey, upsertCachedClip]
  );

  const handleGenerateAllMissingAiAudio = useCallback(async () => {
    if (!testPlan || !elevenLabsApiKey.trim() || batchProgress) return;

    const targets = testPlan.test_cases.filter((tc) => {
      if (tc.source_type !== 'ai') return false;
      if (overwriteCached) return true;
      return !audioMapRef.current[tc.test_id];
    });

    if (targets.length === 0) return;

    setBatchProgress({ current: 0, total: targets.length });
    try {
      for (let i = 0; i < targets.length; i++) {
        setBatchProgress({ current: i + 1, total: targets.length });
        await handleGenerateSingleAiAudio(targets[i]);
      }
    } finally {
      setBatchProgress(null);
    }
  }, [testPlan, elevenLabsApiKey, batchProgress, overwriteCached, handleGenerateSingleAiAudio]);

  const handleUploadAudioFile = useCallback(
    async (testCase: TestCase, file: File) => {
      const id = testCase.test_id;
      setProcessingAudioIds((prev) => ({ ...prev, [id]: true }));
      setAudioErrors((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });

      try {
        const arrayBuffer = await file.arrayBuffer();
        const standardized = await standardizeAudioTo16kMonoWav(arrayBuffer);
        await upsertCachedClip({
          test_id: id,
          wavBlob: standardized.wavBlob,
          durationSeconds: standardized.durationSeconds,
          sampleRate: standardized.sampleRate,
          channels: standardized.channels,
          codec: standardized.codec,
          sourceOrigin: 'upload',
          originalFilename: file.name,
          cachedAt: new Date().toISOString(),
        });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Unable to decode uploaded audio file.';
        setAudioErrors((prev) => ({ ...prev, [id]: message }));
      } finally {
        setProcessingAudioIds((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
    },
    [upsertCachedClip]
  );

  const handleRemoveAudio = useCallback(async (testId: string) => {
    await deleteCachedClip(testId);
    setAudioMap((prev) => {
      const existing = prev[testId];
      if (existing) {
        URL.revokeObjectURL(existing.objectUrl);
      }
      const next = { ...prev };
      delete next[testId];
      return next;
    });
    setAudioErrors((prev) => {
      const next = { ...prev };
      delete next[testId];
      return next;
    });
    setBlindIntakeResult(null);
  }, []);

  const handleClearAllCachedAudio = useCallback(async () => {
    await clearAllCachedClips();
    setAudioMap((prev) => {
      for (const entry of Object.values(prev)) {
        URL.revokeObjectURL(entry.objectUrl);
      }
      return {};
    });
    setAudioErrors({});
    setBlindIntakeResult(null);
  }, []);

  const handleSendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isLoading) return;

      const userMsg: ChatMessage = {
        id: createId(),
        role: 'user',
        content: trimmed,
        timestamp: formatTime(),
      };

      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setIsLoading(true);

      try {
        const payloadMessages = nextHistory
          .filter((m) => !m.isError)
          .slice(-8)
          .map((m) => ({
            role: m.role,
            content: m.content,
          }));

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: payloadMessages,
            systemInstruction,
            currentTestPlan: testPlan,
          }),
        });

        const rawResponseText = await res.text();
        const looksLikeHtml = /^\s*<!doctype|^\s*<html/i.test(rawResponseText);

        if (looksLikeHtml) {
          if (res.status === 504 || res.status === 502) {
            throw new Error(
              `The request timed out at the gateway (HTTP ${res.status}). Please retry your prompt.`
            );
          }
          throw new Error(
            `Backend API returned an HTML page instead of JSON (HTTP ${res.status}). Please refresh the page and retry your prompt.`
          );
        }

        let responseText = '';
        let responseError = '';

        // Parse either NDJSON frames (from streaming keep-alive /api/chat) or a single JSON object
        const lines = rawResponseText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);

        let parsedAny = false;
        for (const line of lines) {
          try {
            const frame = JSON.parse(line) as {
              type?: string;
              text?: string;
              error?: string;
            };
            parsedAny = true;
            if (frame.type === 'done' && typeof frame.text === 'string') {
              responseText = frame.text;
            } else if (frame.type === 'error' && typeof frame.error === 'string') {
              responseError = frame.error;
            } else if (!frame.type) {
              if (typeof frame.text === 'string') responseText = frame.text;
              if (typeof frame.error === 'string') responseError = frame.error;
            }
          } catch {
            // Ignore partial/non-JSON line if other valid frames exist
          }
        }

        if (!parsedAny) {
          throw new Error(
            `Unexpected non-JSON response from server (HTTP ${res.status}). Please try again.`
          );
        }

        if (responseError) {
          throw new Error(responseError);
        }

        if (!res.ok || !responseText) {
          throw new Error(
            `Server returned status ${res.status} without a response. Please try again.`
          );
        }

        const data = { text: responseText };

        const parsed = parseAgentResponse(data.text);
        if (parsed.plan) {
          setTestPlan(parsed.plan);
          setBlindIntakeResult(null);
        }

        const assistantMsg: ChatMessage = {
          id: createId(),
          role: 'assistant',
          content: parsed.cleanedMarkdown,
          rawContent: data.text,
          timestamp: formatTime(),
          syncedCaseCount: parsed.plan?.test_cases.length,
          validation: parsed.validation ?? undefined,
        };

        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to reach SOCRedIntel-AI backend.';
        const errorMsg: ChatMessage = {
          id: createId(),
          role: 'assistant',
          content: message,
          timestamp: formatTime(),
          isError: true,
        };
        setMessages((prev) => [...prev, errorMsg]);
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, messages, systemInstruction, testPlan]
  );

  const handleDeleteCase = useCallback((testId: string) => {
    setTestPlan((prev) => {
      if (!prev) return null;
      const remaining = prev.test_cases.filter((tc) => tc.test_id !== testId);
      return {
        ...prev,
        test_cases: remaining,
      };
    });
    setBlindIntakeResult(null);
  }, []);

  const handleClearChat = useCallback(() => {
    setMessages([]);
  }, []);

  const handleGenerateFullMatrix = useCallback(() => {
    void handleSendMessage(QUICK_PROMPTS.generateFullMatrix);
  }, [handleSendMessage]);

  const handleImportTestPlan = useCallback((importedPlan: TestPlan) => {
    setTestPlan(importedPlan);
    setBlindIntakeResult(null);
  }, []);

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0B1120] text-slate-100 lg:overflow-hidden">
      <HeaderBanner
        isPromptModified={isPromptModified}
        hasElevenLabsKey={hasElevenLabsKey}
        onOpenSystemInstructions={() => setIsSystemModalOpen(true)}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
      />

      <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Left Panel: Agent Chat */}
        <div className="w-full lg:w-[42%] xl:w-[40%] h-[580px] lg:h-full min-h-0 flex flex-col">
          <ChatPanel
            messages={messages}
            isLoading={isLoading}
            onSendMessage={handleSendMessage}
            onClearChat={handleClearChat}
          />
        </div>

        {/* Right Panel: Test Plan Output, Audio & Blind Intake */}
        <section
          aria-label="Test Plan Output and Export"
          className="w-full lg:w-[58%] xl:w-[60%] flex-1 lg:h-full min-h-[540px] lg:min-h-0 flex flex-col bg-[#0B1120]"
        >
          {/* Right Panel Tab Bar */}
          <div className="shrink-0 h-12 px-4 border-b border-slate-800 bg-[#0E1628] flex items-center justify-between gap-3 overflow-x-auto">
            <div
              className="flex items-center gap-1 p-1 rounded-md bg-[#0B1120] border border-slate-800 shrink-0"
              role="tablist"
              aria-label="Test plan output workspace"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'human'}
                onClick={() => setActiveTab('human')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                  activeTab === 'human'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <TableProperties className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                <span>Human-Readable Plan</span>
                {summary.total > 0 && (
                  <span className="font-mono tabular-nums text-slate-400 ml-0.5">
                    ({summary.total})
                  </span>
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'json'}
                onClick={() => setActiveTab('json')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                  activeTab === 'json'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Code2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Colab JSON Export</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'blind'}
                onClick={() => setActiveTab('blind')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                  activeTab === 'blind'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>Blind Intake &amp; Packaging</span>
                {summary.total > 0 && (
                  <span className="font-mono tabular-nums text-slate-400 ml-0.5">
                    ({readyAudioForPlanCount}/{summary.total})
                  </span>
                )}
              </button>
            </div>

            <div className="hidden 2xl:flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap shrink-0">
              <span>Target: ElevenLabs</span>
              <span className="font-mono text-slate-300">eleven_v4</span>
            </div>
          </div>

          {/* Active Tab Content */}
          <div className="flex-1 min-h-0 flex flex-col">
            {activeTab === 'human' && (
              <HumanReadablePlan
                testPlan={testPlan}
                summary={summary}
                isLoading={isLoading}
                hasElevenLabsKey={hasElevenLabsKey}
                audioMap={audioMap}
                processingAudioIds={processingAudioIds}
                audioErrors={audioErrors}
                batchProgress={batchProgress}
                overwriteCached={overwriteCached}
                onOverwriteCachedChange={setOverwriteCached}
                onGenerateSingleAiAudio={handleGenerateSingleAiAudio}
                onGenerateAllMissingAiAudio={handleGenerateAllMissingAiAudio}
                onUploadAudioFile={handleUploadAudioFile}
                onRemoveAudio={handleRemoveAudio}
                onDeleteCase={handleDeleteCase}
                onGenerateFullMatrix={handleGenerateFullMatrix}
              />
            )}

            {activeTab === 'json' && (
              <ColabJsonExport
                testPlan={testPlan}
                isLoading={isLoading}
                onGenerateFullMatrix={handleGenerateFullMatrix}
                onImportTestPlan={handleImportTestPlan}
              />
            )}

            {activeTab === 'blind' && (
              <BlindIntakeTab
                testPlan={testPlan}
                audioMap={audioMap}
                result={blindIntakeResult}
                onResultChange={setBlindIntakeResult}
                onGenerateFullMatrix={handleGenerateFullMatrix}
                isChatLoading={isLoading}
              />
            )}
          </div>
        </section>
      </main>

      <SystemInstructionsModal
        isOpen={isSystemModalOpen}
        systemInstruction={systemInstruction}
        onClose={() => setIsSystemModalOpen(false)}
        onSave={(next) => setSystemInstruction(next)}
      />

      <ElevenLabsSettingsModal
        isOpen={isSettingsModalOpen}
        apiKey={elevenLabsApiKey}
        cachedClipCount={cachedClipCount}
        onClose={() => setIsSettingsModalOpen(false)}
        onSaveApiKey={handleSaveElevenLabsKey}
        onClearAllCachedAudio={handleClearAllCachedAudio}
      />
    </div>
  );
}
