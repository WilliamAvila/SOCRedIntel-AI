import { KeyRound, ShieldAlert, SlidersHorizontal } from 'lucide-react';

interface HeaderBannerProps {
  isPromptModified: boolean;
  hasElevenLabsKey: boolean;
  onOpenSystemInstructions: () => void;
  onOpenSettings: () => void;
}

export function HeaderBanner({
  isPromptModified,
  hasElevenLabsKey,
  onOpenSystemInstructions,
  onOpenSettings,
}: HeaderBannerProps) {
  return (
    <header className="shrink-0 bg-[#0F172A] border-b border-slate-800 px-4 lg:px-6 h-14 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-8 h-8 rounded-md bg-slate-800/90 border border-slate-700/80 flex items-center justify-center shrink-0 text-rose-400"
          aria-hidden="true"
        >
          <ShieldAlert className="w-4 h-4" />
        </div>
        <h1 className="text-sm sm:text-[15px] font-semibold tracking-tight text-slate-100 truncate">
          <span className="text-white">SOCRedIntel-AI</span>
          <span className="text-slate-500 mx-2 font-normal">|</span>
          <span className="text-slate-300 font-medium">
            Controlled Academic Simulation — Fictional Artifacts Only (Apex Regional Credit)
          </span>
        </h1>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <span
          className={`hidden md:inline-flex items-center px-2.5 py-1 rounded text-xs font-medium border whitespace-nowrap ${
            hasElevenLabsKey
              ? 'bg-emerald-950/65 text-emerald-300 border-emerald-800/75'
              : 'bg-slate-900/90 text-slate-300 border-slate-700/80'
          }`}
        >
          {hasElevenLabsKey
            ? 'ElevenLabs: Connected (Session)'
            : 'ElevenLabs: No Key (BYOK)'}
        </span>

        <button
          type="button"
          onClick={onOpenSettings}
          className="shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700/90 text-slate-100 border border-slate-700 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 whitespace-nowrap cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
          <span>Settings / API Key</span>
        </button>

        <button
          type="button"
          onClick={onOpenSystemInstructions}
          className="shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700/90 text-slate-100 border border-slate-700 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 whitespace-nowrap cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
          <span>System Instructions</span>
          {isPromptModified && (
            <span className="text-amber-300 font-normal">(Edited)</span>
          )}
        </button>
      </div>
    </header>
  );
}
