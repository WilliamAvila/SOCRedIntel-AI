import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { TestPlan } from '../types/testPlan';
import { validateTestPlan } from '../utils/testPlanParser';

interface ColabJsonExportProps {
  testPlan: TestPlan | null;
  isLoading: boolean;
  onGenerateFullMatrix: () => void;
  onImportTestPlan: (plan: TestPlan) => void;
}

interface JsonToken {
  type: 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punct';
  value: string;
}

function tokenizeJsonLine(line: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  const regex =
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false)\b|\b(null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        type: 'punct',
        value: line.slice(lastIndex, match.index),
      });
    }

    if (match[1] !== undefined) {
      if (match[2] !== undefined) {
        tokens.push({ type: 'key', value: match[1] });
        tokens.push({ type: 'punct', value: match[2] });
      } else {
        tokens.push({ type: 'string', value: match[1] });
      }
    } else if (match[3] !== undefined) {
      tokens.push({ type: 'boolean', value: match[3] });
    } else if (match[4] !== undefined) {
      tokens.push({ type: 'null', value: match[4] });
    } else if (match[5] !== undefined) {
      tokens.push({ type: 'number', value: match[5] });
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ type: 'punct', value: line.slice(lastIndex) });
  }

  return tokens;
}

const TOKEN_CLASSES: Record<JsonToken['type'], string> = {
  key: 'text-sky-300',
  string: 'text-emerald-300',
  number: 'text-amber-300',
  boolean: 'text-amber-200',
  null: 'text-rose-300',
  punct: 'text-slate-400',
};

export function ColabJsonExport({
  testPlan,
  isLoading,
  onGenerateFullMatrix,
  onImportTestPlan,
}: ColabJsonExportProps) {
  const [copied, setCopied] = useState(false);
  const [importStatus, setImportStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const formattedJson = useMemo(() => {
    if (!testPlan) return '';
    return JSON.stringify(testPlan, null, 2);
  }, [testPlan]);

  const lines = useMemo(() => {
    if (!formattedJson) return [];
    return formattedJson.split('\n');
  }, [formattedJson]);

  const validation = useMemo(() => {
    if (!testPlan) return null;
    return validateTestPlan(testPlan).validation;
  }, [testPlan]);

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportStatus(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const { plan, validation: result } = validateTestPlan(parsed);

      if (!plan || !result.isValid) {
        const reason =
          result.errors[0] || 'JSON does not match the required Colab test plan schema.';
        setImportStatus({
          type: 'error',
          message: `Import failed: ${reason}`,
        });
        return;
      }

      onImportTestPlan(plan);
      setImportStatus({
        type: 'success',
        message: `Imported ${plan.test_cases.length} test ${
          plan.test_cases.length === 1 ? 'case' : 'cases'
        } from ${file.name} and saved to localStorage.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON file.';
      setImportStatus({
        type: 'error',
        message: `Import failed: ${msg}`,
      });
    }
  };

  const handleCopy = async () => {
    if (!formattedJson) return;
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = formattedJson;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    if (!formattedJson) return;
    const blob = new Blob([formattedJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'socredintel_test_plan.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const hiddenFileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept=".json,application/json"
      onChange={(e) => void handleImportFileChange(e)}
      className="hidden"
      aria-hidden="true"
    />
  );

  if (!testPlan) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        {hiddenFileInput}
        <div className="max-w-md text-center space-y-4">
          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-slate-100">
              Colab JSON Payload Empty
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Generate a new test plan via SOCRedIntel-AI or import an existing{' '}
              <code className="font-mono text-xs text-sky-300">
                socredintel_test_plan.json
              </code>{' '}
              (including 8-case or 24-case campaigns) to reload your workspace immediately.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <Upload className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              <span>Import JSON</span>
            </button>

            <button
              type="button"
              onClick={onGenerateFullMatrix}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Generate Full 8-Case Matrix</span>
            </button>
          </div>

          {importStatus && (
            <div
              className={`rounded-md border px-3 py-2 text-xs text-left flex items-start gap-2 ${
                importStatus.type === 'error'
                  ? 'border-rose-800/75 bg-rose-950/40 text-rose-200'
                  : 'border-emerald-800/75 bg-emerald-950/40 text-emerald-200'
              }`}
            >
              {importStatus.type === 'error' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
              )}
              <span>{importStatus.message}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {hiddenFileInput}

      {/* Toolbar */}
      <div className="shrink-0 px-5 py-3 border-b border-slate-800 bg-[#0E1628] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-mono font-medium text-slate-200">
              socredintel_test_plan.json
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            {validation?.isValid ? (
              <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Colab Schema Valid</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Check Schema Warnings</span>
              </span>
            )}
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-slate-400">
              {testPlan.test_cases.length} cases · {lines.length} lines
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <Upload className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              <span>Import JSON</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span className="text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                  <span>Copy JSON</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download socredintel_test_plan.json</span>
            </button>
          </div>
        </div>

        {importStatus && (
          <div
            className={`rounded-md border px-3 py-2 text-xs flex items-start gap-2 ${
              importStatus.type === 'error'
                ? 'border-rose-800/75 bg-rose-950/40 text-rose-200'
                : 'border-emerald-800/75 bg-emerald-950/40 text-emerald-200'
            }`}
          >
            {importStatus.type === 'error' ? (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
            )}
            <span>{importStatus.message}</span>
          </div>
        )}
      </div>

      {/* Syntax-Highlighted Code Viewport */}
      <div className="flex-1 min-h-0 overflow-auto bg-[#080E1A] p-4">
        <pre className="font-mono text-xs leading-6">
          <code>
            {lines.map((line, index) => {
              const tokens = tokenizeJsonLine(line);
              return (
                <div key={index} className="flex hover:bg-slate-900/60 px-2 rounded-xs">
                  <span
                    className="select-none w-10 shrink-0 pr-4 text-right text-slate-600 tabular-nums"
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                  <span className="whitespace-pre">
                    {tokens.map((token, tIdx) => (
                      <span key={tIdx} className={TOKEN_CLASSES[token.type]}>
                        {token.value}
                      </span>
                    ))}
                  </span>
                </div>
              );
            })}
          </code>
        </pre>
      </div>
    </div>
  );
}
