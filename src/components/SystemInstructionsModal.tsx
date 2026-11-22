import { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { DEFAULT_SYSTEM_INSTRUCTIONS } from '../constants/systemPrompt';

interface SystemInstructionsModalProps {
  isOpen: boolean;
  systemInstruction: string;
  onClose: () => void;
  onSave: (nextInstruction: string) => void;
}

export function SystemInstructionsModal({
  isOpen,
  systemInstruction,
  onClose,
  onSave,
}: SystemInstructionsModalProps) {
  const [draft, setDraft] = useState(systemInstruction);

  useEffect(() => {
    if (isOpen) {
      setDraft(systemInstruction);
    }
  }, [isOpen, systemInstruction]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isDifferentFromDefault = draft.trim() !== DEFAULT_SYSTEM_INSTRUCTIONS.trim();
  const hasUnsavedChanges = draft !== systemInstruction;

  const handleSave = () => {
    const cleaned = draft.trim();
    if (!cleaned) return;
    onSave(cleaned);
    onClose();
  };

  const handleReset = () => {
    setDraft(DEFAULT_SYSTEM_INSTRUCTIONS);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="system-instructions-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-[#0F172A] border border-slate-700/90 rounded-xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-4">
          <div>
            <h2
              id="system-instructions-title"
              className="text-base font-semibold text-slate-100"
            >
              Active System Instructions
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Controls SOCRedIntel-AI role boundaries, ethics guardrails, 8-case matrix rules, and Colab JSON schema. Changes apply live to subsequent turns.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close System Instructions modal"
            className="p-2 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex-1 min-h-0 flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              Prompt Status:{' '}
              <strong className="font-medium text-slate-200">
                {isDifferentFromDefault ? 'Customized' : 'Default (Team 692-1 Baseline)'}
              </strong>
            </span>
            <span className="font-mono tabular-nums text-slate-500">
              {draft.length.toLocaleString()} chars
            </span>
          </div>

          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            aria-label="System Instructions Editor"
            className="w-full flex-1 min-h-[360px] resize-none rounded-lg bg-[#0B1120] border border-slate-800 focus:border-sky-500/80 focus:outline-none focus:ring-1 focus:ring-sky-500/60 p-4 font-mono text-xs leading-relaxed text-slate-200"
          />
        </div>

        <div className="px-6 py-4 border-t border-slate-800 bg-[#0D1526] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleReset}
            disabled={!isDifferentFromDefault}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset to Default</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!draft.trim() || !hasUnsavedChanges}
              className="px-4 py-2 rounded-md text-xs font-medium text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
            >
              Save Instructions
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
