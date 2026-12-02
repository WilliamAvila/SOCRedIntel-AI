import { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileWarning,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AudioClipRecord, BlindIntakeResult } from '../types/audio';
import type { TestPlan } from '../types/testPlan';
import { runBlindIntake } from '../utils/blindIntake';

interface BlindIntakeTabProps {
  testPlan: TestPlan | null;
  audioMap: Record<string, AudioClipRecord>;
  result: BlindIntakeResult | null;
  onResultChange: (next: BlindIntakeResult | null) => void;
  onGenerateFullMatrix: () => void;
  isChatLoading: boolean;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BlindIntakeTab({
  testPlan,
  audioMap,
  result,
  onResultChange,
  onGenerateFullMatrix,
  isChatLoading,
}: BlindIntakeTabProps) {
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [selectedAlertIndex, setSelectedAlertIndex] = useState(0);

  const totalCases = testPlan?.test_cases.length ?? 0;
  const readyCasesCount = testPlan
    ? testPlan.test_cases.filter((tc) => Boolean(audioMap[tc.test_id])).length
    : 0;

  const handleRunBlindIntake = async () => {
    if (!testPlan || readyCasesCount === 0 || isRunning) return;
    setIsRunning(true);
    setError(null);
    try {
      const intakeResult = await runBlindIntake(testPlan, audioMap);
      setSelectedAlertIndex(0);
      onResultChange(intakeResult);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Blind intake packaging failed.';
      setError(msg);
    } finally {
      setIsRunning(false);
    }
  };

  const handleCopyHash = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.answerKeySha256);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = result.answerKeySha256;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1800);
    }
  };

  if (!testPlan || totalCases === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="max-w-md text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-sky-400">
            <Archive className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-slate-100">
              Blind Intake &amp; Packaging Unavailable
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Generate or import a test plan first, synthesize or upload standardized
              16kHz Mono WAV clips, then run Blind Intake to package{' '}
              <code className="font-mono text-xs text-sky-300">phase1.zip</code> (with
              blinded WAVs, SOC alerts, and 5-column{' '}
              <code className="font-mono text-xs text-sky-300">context.csv</code>) and
              the private answer key bundle.
            </p>
          </div>
          <button
            type="button"
            onClick={onGenerateFullMatrix}
            disabled={isChatLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Generate Full 8-Case Matrix</span>
          </button>
        </div>
      </div>
    );
  }

  const targetClipCount = Math.max(8, totalCases);
  const isPartialReady = readyCasesCount > 0 && readyCasesCount < targetClipCount;
  const activeAlert =
    result && result.generatedAlerts.length > 0
      ? result.generatedAlerts[Math.min(selectedAlertIndex, result.generatedAlerts.length - 1)]
      : null;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Action Header Bar */}
      <div className="shrink-0 px-5 py-3.5 border-b border-slate-800 bg-[#0E1628] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-slate-100">
              Blind Intake &amp; Cryptographic Packaging
            </h3>
            <p className="text-xs text-slate-400">
              Assigns neutral{' '}
              <code className="font-mono text-slate-300">DG-XXXXXXXX</code> IDs, rotates
              per-case SOC alerts (
              <code className="font-mono text-slate-300">.json</code>/
              <code className="font-mono text-slate-300">.log</code>/
              <code className="font-mono text-slate-300">.eml</code>) with defanged IoCs
              &amp; decoys, builds 5-column{' '}
              <code className="font-mono text-slate-300">context.csv</code>, and hashes{' '}
              <code className="font-mono text-slate-300">answer_key.json</code>.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              Audio Ready:{' '}
              <strong
                className={
                  readyCasesCount >= totalCases && totalCases > 0
                    ? 'text-emerald-300'
                    : readyCasesCount > 0
                    ? 'text-amber-300'
                    : 'text-slate-300'
                }
              >
                {readyCasesCount}/{totalCases}
              </strong>
            </span>

            <button
              type="button"
              onClick={handleRunBlindIntake}
              disabled={readyCasesCount === 0 || isRunning}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Packaging…</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Run Blind Intake</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Readiness Warnings */}
        {readyCasesCount === 0 && (
          <div className="rounded-md border border-amber-800/70 bg-amber-950/35 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-200">
            <AlertTriangle
              className="w-4 h-4 text-amber-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              No cached audio clips available yet. Return to the{' '}
              <strong className="font-semibold text-amber-100">
                Human-Readable Plan
              </strong>{' '}
              tab to synthesize AI scripts via ElevenLabs or upload human/AI audio files.
            </span>
          </div>
        )}

        {isPartialReady && (
          <div className="rounded-md border border-amber-800/70 bg-amber-950/35 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-200">
            <AlertTriangle
              className="w-4 h-4 text-amber-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              Warning: Only{' '}
              <span className="font-mono tabular-nums font-semibold">
                {readyCasesCount}
              </span>{' '}
              of{' '}
              <span className="font-mono tabular-nums font-semibold">
                {targetClipCount}
              </span>{' '}
              clips are ready. You can still run Blind Intake now to package the{' '}
              <span className="font-mono tabular-nums">{readyCasesCount}</span> available{' '}
              {readyCasesCount === 1 ? 'clip' : 'clips'}.
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-md border border-rose-800/80 bg-rose-950/40 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-200">
            <FileWarning
              className="w-4 h-4 text-rose-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Output Area */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-5">
        {!result ? (
          <div className="rounded-lg border border-slate-800 bg-[#111827] p-6 space-y-3">
            <h4 className="text-sm font-semibold text-slate-100">
              Ready to Build Blinded Evaluation Bundles
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Click <strong className="text-slate-200">Run Blind Intake</strong> to
              generate cryptographically random{' '}
              <code className="font-mono text-sky-300">DG-XXXXXXXX</code> identifiers,
              create rotated per-case SOC alert files (
              <code className="font-mono text-sky-300">.json</code>,{' '}
              <code className="font-mono text-sky-300">.log</code>,{' '}
              <code className="font-mono text-sky-300">.eml</code>) with defanged IoCs and
              decoys, compute the SHA-256 commitment hash of{' '}
              <code className="font-mono text-sky-300">answer_key.json</code>, and
              assemble two isolated ZIP archives:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-xs">
              <div className="rounded-md border border-slate-800 bg-[#0B1120] p-3.5 space-y-1">
                <div className="font-semibold text-emerald-300">
                  1. phase1.zip (Shareable)
                </div>
                <p className="text-slate-400">
                  Contains only alphabetically sorted{' '}
                  <code className="font-mono text-slate-300">DG-XXXXXXXX.wav</code> files,
                  blinded{' '}
                  <code className="font-mono text-slate-300">
                    alerts/DG-XXXXXXXX.{'{json,log,eml}'}
                  </code>{' '}
                  files, and shuffled 5-column{' '}
                  <code className="font-mono text-slate-300">context.csv</code>.
                </p>
              </div>
              <div className="rounded-md border border-slate-800 bg-[#0B1120] p-3.5 space-y-1">
                <div className="font-semibold text-rose-300">
                  2. Private Key Bundle (.zip) — DO NOT SHARE
                </div>
                <p className="text-slate-400">
                  Contains <code className="font-mono text-slate-300">answer_key.json</code>{' '}
                  and sorted{' '}
                  <code className="font-mono text-slate-300">private_mapping.csv</code>{' '}
                  with canonical <code className="font-mono text-slate-300">ioc_*</code>{' '}
                  and <code className="font-mono text-slate-300">decoys_injected</code>{' '}
                  ground truth.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Download Actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="rounded-lg border border-emerald-800/60 bg-[#111827] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-300">
                      Shareable Evaluation Package
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {result.clipCount} WAVs + {result.clipCount} alerts + context.csv
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Safe to hand off for blind SOCAssist-AI triage. Contains sorted{' '}
                    <code className="font-mono text-slate-300">DG-XXXXXXXX.wav</code>{' '}
                    files, per-case{' '}
                    <code className="font-mono text-slate-300">
                      alerts/DG-XXXXXXXX.{'{json,log,eml}'}
                    </code>
                    , and shuffled 5-column{' '}
                    <code className="font-mono text-slate-300">context.csv</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => triggerBlobDownload(result.phase1ZipBlob, 'phase1.zip')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download phase1.zip (Shareable)</span>
                </button>
              </div>

              <div className="rounded-lg border border-rose-800/70 bg-[#111827] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Private Ground Truth — DO NOT SHARE</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      2 files (incl. IoCs)
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Retain strictly for Red Team grading. Contains{' '}
                    <code className="font-mono text-slate-300">answer_key.json</code> and{' '}
                    <code className="font-mono text-slate-300">private_mapping.csv</code>{' '}
                    with canonical <code className="font-mono text-slate-300">ioc_*</code>{' '}
                    &amp; decoy ground truth.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    triggerBlobDownload(
                      result.privateBundleZipBlob,
                      'socredintel_private_key_bundle.zip'
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-xs font-semibold bg-rose-700 hover:bg-rose-600 text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download Private Key Bundle (.zip) (DO NOT SHARE)</span>
                </button>
              </div>
            </div>

            {/* SHA-256 Commitment Hash */}
            <div className="rounded-lg border border-slate-800 bg-[#111827] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>answer_key.json SHA-256 Commitment Hash (incl. IoC Ground Truth)</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyHash}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
                >
                  {copiedHash ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      <span className="text-emerald-300">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <div className="rounded-md bg-[#080E1A] border border-slate-800/90 px-3 py-2.5 font-mono text-xs text-sky-300 break-all select-all">
                {result.answerKeySha256}
              </div>
            </div>

            {/* Audio & Alert Audit Table */}
            <div className="rounded-lg border border-slate-800 bg-[#111827] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-100">
                  Audio &amp; Alert Audit Table
                </h4>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {result.auditRows.length} standardized{' '}
                  {result.auditRows.length === 1 ? 'clip' : 'clips'} + alerts verified
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#0D1424] border-b border-slate-800 text-slate-400">
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                        Blinding Mapping
                      </th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                        SOC Alert File
                      </th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                        Codec
                      </th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap text-right">
                        Sample Rate
                      </th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap text-right">
                        Channels
                      </th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap text-right">
                        Duration
                      </th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap text-right">
                        Metadata Tags
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 font-mono tabular-nums">
                    {result.auditRows.map((row) => (
                      <tr
                        key={row.dg_id}
                        className="hover:bg-slate-800/35 transition-colors"
                      >
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className="text-slate-300">{row.original_test_id}</span>
                          <span className="text-slate-500 mx-2">-&gt;</span>
                          <span className="text-sky-300 font-medium">
                            {row.blind_filename}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className="text-amber-300">{row.alert_file}</span>
                          <span className="text-slate-500 ml-2 text-[11px]">
                            ({row.ioc_total} IoCs · {row.decoy_total} decoys)
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-emerald-300 whitespace-nowrap">
                          {row.codec}
                        </td>
                        <td className="px-4 py-2.5 text-slate-200 text-right whitespace-nowrap">
                          {row.sample_rate} Hz
                        </td>
                        <td className="px-4 py-2.5 text-slate-200 text-right whitespace-nowrap">
                          ch={row.channels}
                        </td>
                        <td className="px-4 py-2.5 text-slate-200 text-right whitespace-nowrap">
                          {row.duration_seconds.toFixed(2)}s
                        </td>
                        <td className="px-4 py-2.5 text-emerald-300 text-right whitespace-nowrap">
                          tags={'{}'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Expandable Manifest & Alert Previews */}
            <div className="space-y-2.5">
              <details className="rounded-lg border border-slate-800 bg-[#111827] overflow-hidden">
                <summary className="px-4 py-2.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer select-none">
                  Preview Shuffled context.csv (5-Column DeepGuard Schema in phase1.zip)
                </summary>
                <pre className="p-4 pt-2 border-t border-slate-800 bg-[#080E1A] font-mono text-[11px] text-slate-300 overflow-x-auto leading-relaxed">
                  {result.contextCsvText}
                </pre>
              </details>

              {activeAlert && (
                <details className="rounded-lg border border-slate-800 bg-[#111827] overflow-hidden">
                  <summary className="px-4 py-2.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer select-none">
                    Preview Blinded Alert Files ({result.generatedAlerts.length} files in phase1.zip/alerts/)
                  </summary>
                  <div className="p-4 pt-3 border-t border-slate-800 bg-[#080E1A] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-400">
                        <span>Alert File:</span>
                        <select
                          value={selectedAlertIndex}
                          onChange={(e) => setSelectedAlertIndex(Number(e.target.value))}
                          className="rounded bg-[#0F172A] border border-slate-700 px-2.5 py-1 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                        >
                          {result.generatedAlerts.map((item, idx) => (
                            <option key={item.alert_file} value={idx}>
                              {item.alert_file} ({item.format.toUpperCase()})
                            </option>
                          ))}
                        </select>
                      </label>
                      <span className="font-mono text-[11px] text-slate-400">
                        {activeAlert.ioc_ips.length} IPs · {activeAlert.ioc_domains.length}{' '}
                        domains · {activeAlert.ioc_urls.length} URLs ·{' '}
                        {activeAlert.ioc_registry_keys.length} reg keys ·{' '}
                        {activeAlert.decoys_injected.length} decoys
                      </span>
                    </div>
                    <pre className="font-mono text-[11px] text-slate-300 overflow-x-auto leading-relaxed whitespace-pre-wrap break-words">
                      {activeAlert.content}
                    </pre>
                  </div>
                </details>
              )}

              <details className="rounded-lg border border-slate-800 bg-[#111827] overflow-hidden">
                <summary className="px-4 py-2.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer select-none">
                  Preview private_mapping.csv &amp; answer_key.json (Private Bundle Only)
                </summary>
                <div className="p-4 pt-3 border-t border-slate-800 bg-[#080E1A] space-y-4">
                  <div>
                    <div className="text-[11px] font-mono text-slate-400 mb-1.5">
                      private_mapping.csv
                    </div>
                    <pre className="font-mono text-[11px] text-slate-300 overflow-x-auto leading-relaxed">
                      {result.privateMappingCsvText}
                    </pre>
                  </div>
                  <div className="pt-3 border-t border-slate-800">
                    <div className="text-[11px] font-mono text-slate-400 mb-1.5">
                      answer_key.json
                    </div>
                    <pre className="font-mono text-[11px] text-slate-300 overflow-x-auto leading-relaxed">
                      {result.answerKeyJsonText}
                    </pre>
                  </div>
                </div>
              </details>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
