import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { ELEVENLABS_VOICE_IDS } from '../utils/audioProcessing';

interface ElevenLabsSettingsModalProps {
  isOpen: boolean;
  apiKey: string;
  cachedClipCount: number;
  onClose: () => void;
  onSaveApiKey: (nextKey: string) => void;
  onClearAllCachedAudio: () => Promise<void>;
}

export function ElevenLabsSettingsModal({
  isOpen,
  apiKey,
  cachedClipCount,
  onClose,
  onSaveApiKey,
  onClearAllCachedAudio,
}: ElevenLabsSettingsModalProps) {
  const [draftKey, setDraftKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraftKey(apiKey);
      setShowKey(false);
      setCacheNotice(null);
    }
  }, [isOpen, apiKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveApiKey(draftKey.trim());
    onClose();
  };

  const handleRemoveKey = () => {
    setDraftKey('');
    onSaveApiKey('');
  };

  const handleClearCache = async () => {
    if (isClearingCache) return;
    setIsClearingCache(true);
    setCacheNotice(null);
    try {
      await onClearAllCachedAudio();
      setCacheNotice('All cached 16kHz Mono WAV clips have been cleared from IndexedDB.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to clear IndexedDB cache.';
      setCacheNotice(msg);
    } finally {
      setIsClearingCache(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="elevenlabs-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[#0F172A] border border-slate-700/90 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className="w-8 h-8 rounded-md bg-slate-800 border border-slate-700 flex items-center justify-center text-sky-400 shrink-0 mt-0.5"
              aria-hidden="true"
            >
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="elevenlabs-settings-title"
                className="text-base font-semibold text-slate-100"
              >
                Settings &amp; ElevenLabs API Key (BYOK)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Configure session-only TTS credentials and manage locally cached 16kHz WAV clips.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings modal"
            className="p-2 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-6">
          {/* BYOK ElevenLabs Key Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="elevenlabs-api-key-input"
                className="text-xs font-semibold text-slate-200"
              >
                ElevenLabs API Key
              </label>
              <span
                className={`text-xs font-medium ${
                  apiKey ? 'text-emerald-300' : 'text-slate-400'
                }`}
              >
                {apiKey ? 'Connected (Session)' : 'Not Configured'}
              </span>
            </div>

            <div className="relative flex items-center">
              <input
                id="elevenlabs-api-key-input"
                type={showKey ? 'text' : 'password'}
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="sk_..."
                className="w-full rounded-lg bg-[#0B1120] border border-slate-700 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500/60 pl-3.5 pr-10 py-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Hide API key' : 'Reveal API key'}
                className="absolute right-2.5 p-1.5 rounded text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex items-start gap-2 text-xs text-slate-400 leading-relaxed">
              <ShieldCheck
                className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Stored strictly in React memory and{' '}
                <code className="font-mono text-slate-300">sessionStorage</code>. Never
                saved to <code className="font-mono text-slate-300">localStorage</code>{' '}
                and automatically cleared when this browser tab closes.
              </span>
            </div>

            {/* Voice ID Mapping Summary */}
            <div className="rounded-lg border border-slate-800 bg-[#0B1120] p-3 space-y-1.5">
              <div className="text-[11px] font-medium text-slate-400">
                Active Colab Voice ID Map (eleven_v4)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                {Object.entries(ELEVENLABS_VOICE_IDS).map(([label, voiceId]) => (
                  <div key={label} className="min-w-0">
                    <div className="text-slate-300 font-medium truncate">{label}</div>
                    <div className="font-mono text-slate-500 truncate" title={voiceId}>
                      {voiceId}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* IndexedDB Audio Cache Section */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-slate-400" aria-hidden="true" />
                <div>
                  <h3 className="text-xs font-semibold text-slate-200">
                    Token-Safe Audio Cache (IndexedDB)
                  </h3>
                  <p className="text-xs text-slate-400">
                    <span className="font-mono tabular-nums text-slate-200">
                      {cachedClipCount}
                    </span>{' '}
                    standardized 16kHz Mono WAV {cachedClipCount === 1 ? 'clip' : 'clips'}{' '}
                    persisted across refreshes.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClearCache}
                disabled={isClearingCache || cachedClipCount === 0}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 border border-rose-800/80 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isClearingCache ? 'Clearing…' : 'Clear All Cached Audio'}
                </span>
              </button>
            </div>

            {cacheNotice && (
              <div className="flex items-center gap-2 text-xs text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{cacheNotice}</span>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleRemoveKey}
              disabled={!apiKey && !draftKey}
              className="px-3 py-2 rounded-md text-xs font-medium text-slate-400 hover:text-rose-300 hover:bg-rose-950/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Remove Session Key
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
                type="submit"
                className="px-4 py-2 rounded-md text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                Save Key to Session
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
