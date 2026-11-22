import { useCallback, useEffect, useMemo, useState } from 'react';
import { Code2, TableProperties } from 'lucide-react';
import { HeaderBanner } from './components/HeaderBanner';
import { SystemInstructionsModal } from './components/SystemInstructionsModal';
import { ChatPanel } from './components/ChatPanel';
import { HumanReadablePlan } from './components/HumanReadablePlan';
import { ColabJsonExport } from './components/ColabJsonExport';
import { DEFAULT_SYSTEM_INSTRUCTIONS, QUICK_PROMPTS } from './constants/systemPrompt';
import type { ChatMessage, TestPlan } from './types/testPlan';
import { computeMatrixSummary, parseAgentResponse } from './utils/testPlanParser';

type RightTab = 'human' | 'json';

const STORAGE_KEYS = {
  systemPrompt: 'socredintel_system_prompt_v1',
  testPlan: 'socredintel_test_plan_v1',
};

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
      return JSON.parse(saved) as TestPlan;
    } catch {
      return null;
    }
  });

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<RightTab>('human');
  const [isModalOpen, setIsModalOpen] = useState(false);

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

  const summary = useMemo(() => computeMatrixSummary(testPlan), [testPlan]);
  const isPromptModified =
    systemInstruction.trim() !== DEFAULT_SYSTEM_INSTRUCTIONS.trim();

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
        // Keep recent turns to maintain context cleanly without overflowing prompt length
        const payloadMessages = nextHistory
          .filter((m) => !m.isError)
          .slice(-12)
          .map((m) => ({
            role: m.role,
            content: m.role === 'assistant' ? m.content : m.content,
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

        const data = (await res.json()) as { text?: string; error?: string };

        if (!res.ok || !data.text) {
          throw new Error(
            data.error || `Server returned status ${res.status}. Please try again.`
          );
        }

        const parsed = parseAgentResponse(data.text);
        if (parsed.plan) {
          setTestPlan(parsed.plan);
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
  }, []);

  const handleClearChat = useCallback(() => {
    setMessages([]);
  }, []);

  const handleGenerateFullMatrix = useCallback(() => {
    void handleSendMessage(QUICK_PROMPTS.generateFullMatrix);
  }, [handleSendMessage]);

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0B1120] text-slate-100 lg:overflow-hidden">
      <HeaderBanner
        isPromptModified={isPromptModified}
        onOpenSystemInstructions={() => setIsModalOpen(true)}
      />

      <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Left Panel: Agent Chat */}
        <div className="w-full lg:w-[44%] xl:w-[42%] h-[580px] lg:h-full min-h-0 flex flex-col">
          <ChatPanel
            messages={messages}
            isLoading={isLoading}
            onSendMessage={handleSendMessage}
            onClearChat={handleClearChat}
          />
        </div>

        {/* Right Panel: Test Plan Output & Export */}
        <section
          aria-label="Test Plan Output and Export"
          className="w-full lg:w-[56%] xl:w-[58%] flex-1 lg:h-full min-h-[540px] lg:min-h-0 flex flex-col bg-[#0B1120]"
        >
          {/* Right Panel Tab Bar */}
          <div className="shrink-0 h-12 px-4 border-b border-slate-800 bg-[#0E1628] flex items-center justify-between gap-3">
            <div
              className="flex items-center gap-1 p-1 rounded-md bg-[#0B1120] border border-slate-800"
              role="tablist"
              aria-label="Test plan output format"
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
            </div>

            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap">
              <span>Target: ElevenLabs</span>
              <span className="font-mono text-slate-300">eleven_v4</span>
            </div>
          </div>

          {/* Active Tab Content */}
          <div className="flex-1 min-h-0 flex flex-col">
            {activeTab === 'human' ? (
              <HumanReadablePlan
                testPlan={testPlan}
                summary={summary}
                isLoading={isLoading}
                onDeleteCase={handleDeleteCase}
                onGenerateFullMatrix={handleGenerateFullMatrix}
              />
            ) : (
              <ColabJsonExport
                testPlan={testPlan}
                isLoading={isLoading}
                onGenerateFullMatrix={handleGenerateFullMatrix}
              />
            )}
          </div>
        </section>
      </main>

      <SystemInstructionsModal
        isOpen={isModalOpen}
        systemInstruction={systemInstruction}
        onClose={() => setIsModalOpen(false)}
        onSave={(next) => setSystemInstruction(next)}
      />
    </div>
  );
}
