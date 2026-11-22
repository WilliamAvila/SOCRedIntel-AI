import { useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, Download, Sparkles, AlertTriangle } from 'lucide-react';
import type { TestPlan } from '../types/testPlan';
import { validateTestPlan } from '../utils/testPlanParser';

interface ColabJsonExportProps {
  testPlan: TestPlan | null;
  isLoading: boolean;
  onGenerateFullMatrix: () => void;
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
}: ColabJsonExportProps) {
  const [copied, setCopied] = useState(false);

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

  const handleCopy = async () => {
    if (!formattedJson) return;
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback copy method if clipboard API is restricted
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

  if (!testPlan) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="max-w-md text-center space-y-4">
          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-slate-100">
              Colab JSON Payload Empty
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Once SOCRedIntel-AI generates a test plan, the validated{' '}
              <code className="font-mono text-xs text-sky-300">
                socredintel_test_plan.json
              </code>{' '}
              file will appear here for direct Google Colab upload and ElevenLabs{' '}
              <code className="font-mono text-xs text-sky-300">eleven_v4</code> synthesis.
            </p>
          </div>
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
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Toolbar */}
      <div className="shrink-0 px-5 py-3 border-b border-slate-800 bg-[#0E1628] flex flex-wrap items-center justify-between gap-3">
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
            {lines.length} lines
          </span>
        </div>

        <div className="flex items-center gap-2">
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
