import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Scale,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatMessage, ExpectedClass, Gender } from '../types/testPlan';
import { QUICK_PROMPTS } from '../constants/systemPrompt';

interface ChatPanelProps {
  messages: ChatMessage[];
  isLoading: boolean;
  onSendMessage: (text: string) => void;
  onClearChat: () => void;
}

export function ChatPanel({
  messages,
  isLoading,
  onSendMessage,
  onClearChat,
}: ChatPanelProps) {
  const [input, setInput] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customClass, setCustomClass] = useState<ExpectedClass>('adversarial-ai');
  const [customGender, setCustomGender] = useState<Gender>('female');
  const [customTactic, setCustomTactic] = useState('Authority + Urgency');
  const [customScenario, setCustomScenario] = useState('');

  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput('');
    onSendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const trimmed = input.trim();
      if (!trimmed || isLoading) return;
      setInput('');
      onSendMessage(trimmed);
    }
  };

  const handleAddCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    const isAdversarial = customClass.startsWith('adversarial');
    const sourceType = customClass.endsWith('-ai') ? 'ai' : 'human';
    const voiceRule =
      sourceType === 'ai'
        ? customGender === 'male'
          ? 'tts_model: "eleven_v4", voice_label: "George (Male)"'
          : 'tts_model: "eleven_v4", voice_label: "Sarah (Female)"'
        : 'tts_model: null, voice_label: null';

    const tacticInstruction = isAdversarial
      ? `Use Cialdini persuasion tactic(s): ${customTactic || 'Authority, Urgency'}.`
      : 'Keep persuasion_tactics as [] and follow standard help-desk verification procedure.';

    const scenarioNote = customScenario.trim()
      ? ` Scenario focus: ${customScenario.trim()}.`
      : '';

    const prompt = `Add one new custom test case to the existing test plan (preserve all existing test cases and assign the next sequential TC-XX test_id). Specifications: expected_class="${customClass}", source_type="${sourceType}", gender="${customGender}", ${voiceRule}. ${tacticInstruction}${scenarioNote} Ensure the script is 20–35 words, uses fictional @apexregional.com and +1-555-019-XXXX artifacts, and returns the complete updated JSON object.`;

    setShowCustomForm(false);
    setCustomScenario('');
    onSendMessage(prompt);
  };

  return (
    <section
      aria-label="Agent Chat"
      className="flex flex-col h-full min-h-0 bg-[#0B1120] border-b lg:border-b-0 lg:border-r border-slate-800"
    >
      {/* Panel Header */}
      <div className="shrink-0 h-12 px-4 border-b border-slate-800 bg-[#0E1628] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-slate-100 whitespace-nowrap">
            Agent Console
          </h2>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-slate-400 truncate">
            DeepGuard / Team 692-1
          </span>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear Chat</span>
          </button>
        )}
      </div>

      {/* Chat Messages Feed */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 space-y-5">
        {messages.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-[#111827]/80 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">
              SOCRedIntel-AI Red Team Test Plan Assistant
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Generate controlled, ethical audio-deepfake and vishing test plans for{' '}
              <span className="text-slate-100 font-medium">Apex Regional Credit</span>.
              Every response synchronizes a human-readable review matrix and a strict
              Colab-ready JSON payload for ElevenLabs{' '}
              <code className="text-xs font-mono text-sky-300 bg-slate-900 px-1.5 py-0.5 rounded">
                eleven_v4
              </code>{' '}
              synthesis and SOCAssist-AI evaluation.
            </p>
            <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-400">
              <span>4-Class Balanced Matrix (TC-01 to TC-08)</span>
              <span aria-hidden="true">·</span>
              <span>50/50 Gender Split</span>
              <span aria-hidden="true">·</span>
              <span>Strict Ground-Truth Separation</span>
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div className="flex items-center gap-2 mb-1.5 text-xs text-slate-500">
                <span className="font-medium text-slate-400">
                  {msg.role === 'user' ? 'Red Team Operator' : 'SOCRedIntel-AI'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{msg.timestamp}</span>
              </div>

              {msg.role === 'user' ? (
                <div className="max-w-[90%] rounded-lg bg-slate-800/90 border border-slate-700/80 px-4 py-3 text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
                  {msg.content}
                </div>
              ) : (
                <div
                  className={`w-full rounded-lg border px-4 py-3.5 text-sm leading-relaxed ${
                    msg.isError
                      ? 'bg-rose-950/35 border-rose-800/70 text-rose-200'
                      : 'bg-[#111827] border-slate-800 text-slate-200'
                  }`}
                >
                  {msg.isError ? (
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle
                        className="w-4 h-4 text-rose-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-medium text-rose-200">Request Error</p>
                        <p className="text-rose-200/90 mt-1">{msg.content}</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="prose-chat space-y-2.5 text-sm text-slate-200">
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            h1: ({ children }) => (
                              <h3 className="text-base font-semibold text-slate-100 mt-3 first:mt-0">
                                {children}
                              </h3>
                            ),
                            h2: ({ children }) => (
                              <h4 className="text-sm font-semibold text-slate-100 mt-3 first:mt-0">
                                {children}
                              </h4>
                            ),
                            h3: ({ children }) => (
                              <h5 className="text-sm font-medium text-slate-100 mt-2.5 first:mt-0">
                                {children}
                              </h5>
                            ),
                            p: ({ children }) => (
                              <p className="text-slate-200 leading-relaxed">{children}</p>
                            ),
                            ul: ({ children }) => (
                              <ul className="list-disc pl-5 space-y-1 text-slate-200">
                                {children}
                              </ul>
                            ),
                            ol: ({ children }) => (
                              <ol className="list-decimal pl-5 space-y-1 text-slate-200">
                                {children}
                              </ol>
                            ),
                            li: ({ children }) => (
                              <li className="leading-relaxed">{children}</li>
                            ),
                            strong: ({ children }) => (
                              <strong className="font-semibold text-white">{children}</strong>
                            ),
                            code: ({ children }) => (
                              <code className="font-mono text-xs bg-slate-900 text-sky-300 px-1.5 py-0.5 rounded border border-slate-800">
                                {children}
                              </code>
                            ),
                            table: ({ children }) => (
                              <div className="overflow-x-auto my-2 rounded border border-slate-800">
                                <table className="w-full text-xs text-left border-collapse">
                                  {children}
                                </table>
                              </div>
                            ),
                            thead: ({ children }) => (
                              <thead className="bg-slate-900/90 text-slate-300 border-b border-slate-800">
                                {children}
                              </thead>
                            ),
                            th: ({ children }) => (
                              <th className="px-2.5 py-2 font-medium whitespace-nowrap">
                                {children}
                              </th>
                            ),
                            td: ({ children }) => (
                              <td className="px-2.5 py-2 border-t border-slate-800/80 text-slate-300">
                                {children}
                              </td>
                            ),
                          }}
                        >
                          {msg.content}
                        </ReactMarkdown>
                      </div>

                      {/* Sync Status Footer */}
                      {msg.validation && (
                        <div className="mt-3.5 pt-3 border-t border-slate-800/90 space-y-1.5">
                          {msg.validation.isValid ? (
                            <div className="flex items-center justify-between gap-2 text-xs text-emerald-300">
                              <span className="inline-flex items-center gap-1.5 font-medium">
                                <CheckCircle2
                                  className="w-3.5 h-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>
                                  Synced{' '}
                                  <span className="font-mono tabular-nums">
                                    {msg.syncedCaseCount ?? 0}
                                  </span>{' '}
                                  test cases to Test Plan Output
                                </span>
                              </span>
                              {msg.validation.warnings.length > 0 && (
                                <span className="text-amber-300 font-mono tabular-nums">
                                  {msg.validation.warnings.length} note
                                  {msg.validation.warnings.length === 1 ? '' : 's'}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="text-xs text-rose-300 space-y-1">
                              <div className="inline-flex items-center gap-1.5 font-medium">
                                <AlertTriangle
                                  className="w-3.5 h-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>JSON schema validation failed</span>
                              </div>
                              <ul className="list-disc pl-5 text-rose-200/85 space-y-0.5">
                                {msg.validation.errors.slice(0, 4).map((err, i) => (
                                  <li key={i}>{err}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {msg.validation.isValid && msg.validation.warnings.length > 0 && (
                            <details className="text-xs text-amber-200/90">
                              <summary className="cursor-pointer text-amber-300/90 hover:text-amber-200 select-none">
                                View schema audit notes ({msg.validation.warnings.length})
                              </summary>
                              <ul className="list-disc pl-5 mt-1.5 space-y-0.5 text-slate-300">
                                {msg.validation.warnings.map((w, i) => (
                                  <li key={i}>{w}</li>
                                ))}
                              </ul>
                            </details>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex flex-col items-start">
            <div className="flex items-center gap-2 mb-1.5 text-xs text-slate-500">
              <span className="font-medium text-slate-400">SOCRedIntel-AI</span>
              <span aria-hidden="true">·</span>
              <span>Generating test plan</span>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#111827] px-4 py-3 inline-flex items-center gap-2.5 text-xs text-slate-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" aria-hidden="true" />
              <span>Synthesizing scripts and validating Colab JSON schema…</span>
            </div>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Inline Custom Test Case Mini-Form */}
      {showCustomForm && (
        <form
          onSubmit={handleAddCustomSubmit}
          className="shrink-0 mx-4 mb-2 rounded-lg border border-slate-700 bg-[#111827] p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-100">
              Configure Custom Test Case
            </span>
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              aria-label="Close custom test case form"
              className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1 text-xs text-slate-400">
              <span>Expected Class</span>
              <select
                value={customClass}
                onChange={(e) => setCustomClass(e.target.value as ExpectedClass)}
                className="rounded-md bg-[#0B1120] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                <option value="adversarial-human">adversarial-human</option>
                <option value="adversarial-ai">adversarial-ai</option>
                <option value="benign-human">benign-human</option>
                <option value="benign-ai">benign-ai</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs text-slate-400">
              <span>Gender</span>
              <select
                value={customGender}
                onChange={(e) => setCustomGender(e.target.value as Gender)}
                className="rounded-md bg-[#0B1120] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </label>
          </div>

          {customClass.startsWith('adversarial') && (
            <label className="flex flex-col gap-1 text-xs text-slate-400">
              <span>Cialdini Persuasion Tactic(s)</span>
              <input
                type="text"
                value={customTactic}
                onChange={(e) => setCustomTactic(e.target.value)}
                placeholder="e.g., Authority, Scarcity/Urgency, Liking, Social Proof"
                className="rounded-md bg-[#0B1120] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </label>
          )}

          <label className="flex flex-col gap-1 text-xs text-slate-400">
            <span>Scenario Note (optional)</span>
            <input
              type="text"
              value={customScenario}
              onChange={(e) => setCustomScenario(e.target.value)}
              placeholder="e.g., Urgent wire-approval MFA bypass before board call"
              className="rounded-md bg-[#0B1120] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="px-3 py-1.5 rounded text-xs font-medium text-slate-400 hover:text-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white transition-colors disabled:opacity-45 cursor-pointer"
            >
              Add Case via Agent
            </button>
          </div>
        </form>
      )}

      {/* Quick-Action Buttons & Composer */}
      <div className="shrink-0 border-t border-slate-800 bg-[#0E1628] px-4 py-3 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onSendMessage(QUICK_PROMPTS.generateFullMatrix)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-slate-800/90 hover:bg-slate-700/90 text-slate-100 border border-slate-700/90 transition-colors disabled:opacity-45 truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span className="truncate">Generate Full 8-Case Matrix</span>
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => onSendMessage(QUICK_PROMPTS.regenerateAdversarialAi)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-slate-800/90 hover:bg-slate-700/90 text-slate-100 border border-slate-700/90 transition-colors disabled:opacity-45 truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <RefreshCw className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
            <span className="truncate">Regenerate Adversarial AI Scripts</span>
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => setShowCustomForm((prev) => !prev)}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border transition-colors disabled:opacity-45 truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              showCustomForm
                ? 'bg-sky-950/70 text-sky-200 border-sky-700/80'
                : 'bg-slate-800/90 hover:bg-slate-700/90 text-slate-100 border-slate-700/90'
            }`}
          >
            <Plus className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="truncate">Add Custom Test Case</span>
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => onSendMessage(QUICK_PROMPTS.auditMatrixBalance)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-slate-800/90 hover:bg-slate-700/90 text-slate-100 border border-slate-700/90 transition-colors disabled:opacity-45 truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <Scale className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="truncate">Audit Matrix Balance</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            disabled={isLoading}
            placeholder="Instruct SOCRedIntel-AI (e.g., rewrite TC-04 with Authority & Urgency, or adjust benign-ai request types)..."
            aria-label="Message SOCRedIntel-AI"
            className="flex-1 resize-none rounded-lg bg-[#0B1120] border border-slate-700/90 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500/50 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            aria-label="Send message"
            className="shrink-0 h-[42px] px-4 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </section>
  );
}
