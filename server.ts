import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatRequestBody {
  messages?: IncomingMessage[];
  systemInstruction?: string;
  currentTestPlan?: unknown;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add a valid key in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractCleanErrorMessage(err: unknown): { status: number; message: string } {
  const errObj = err as { status?: unknown; message?: unknown };
  let status = typeof errObj?.status === 'number' ? errObj.status : 500;
  let message =
    typeof errObj?.message === 'string' && errObj.message.trim()
      ? errObj.message.trim()
      : 'Unexpected error communicating with Gemini.';

  if (message.startsWith('{')) {
    try {
      const parsed = JSON.parse(message) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsed.error?.message) {
        message = parsed.error.message;
      }
      if (typeof parsed.error?.code === 'number') {
        status = parsed.error.code;
      }
    } catch {
      // Keep raw string if not JSON
    }
  }

  return { status, message };
}

function isTransientError(status: number, message: string): boolean {
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    message.includes('UNAVAILABLE') ||
    message.includes('high demand') ||
    message.includes('overloaded') ||
    message.includes('RESOURCE_EXHAUSTED')
  );
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`));
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function generateWithFallback(
  ai: GoogleGenAI,
  contents: Array<{ role: string; parts: Array<{ text: string }> }>,
  systemInstruction: string
): Promise<{ text: string; model: string }> {
  const attempts: Array<{
    model: string;
    thinkingLevel?: ThinkingLevel;
    timeoutMs: number;
  }> = [
    { model: PRIMARY_MODEL, thinkingLevel: ThinkingLevel.LOW, timeoutMs: 35000 },
    { model: FALLBACK_MODEL, timeoutMs: 30000 },
  ];

  let lastError: unknown;

  for (const step of attempts) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: step.model,
          contents,
          config: {
            systemInstruction: systemInstruction || undefined,
            ...(step.thinkingLevel
              ? { thinkingConfig: { thinkingLevel: step.thinkingLevel } }
              : {}),
          },
        }),
        step.timeoutMs,
        step.model
      );

      const text = response.text ?? '';
      if (text.trim()) {
        return { text, model: step.model };
      }
      lastError = new Error(`Model ${step.model} returned an empty response.`);
    } catch (err: unknown) {
      lastError = err;
      const { status, message } = extractCleanErrorMessage(err);
      const isTimeout = message.includes('timed out');
      if (!isTimeout && !isTransientError(status, message)) {
        throw err;
      }
      console.warn(
        `[SOCRedIntel-AI] Transient error from ${step.model} (${status}): ${message}. Failing over...`
      );
    }
  }

  throw lastError;
}

function formatFriendlyError(err: unknown): string {
  const { status, message } = extractCleanErrorMessage(err);

  if (
    status === 400 ||
    status === 403 ||
    message.includes('API_KEY_INVALID') ||
    message.includes('PERMISSION_DENIED')
  ) {
    return 'Gemini API authentication failed. Please verify your GEMINI_API_KEY in the Settings > Secrets panel.';
  }

  if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
    return 'Rate limit reached on the Gemini API. Wait a moment and retry, or check your quota in Settings > Secrets.';
  }

  if (status === 503 || message.includes('high demand') || message.includes('UNAVAILABLE')) {
    return 'Gemini is temporarily experiencing high demand. Please wait a few seconds and send your request again.';
  }

  return message;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', model: PRIMARY_MODEL, fallbackModel: FALLBACK_MODEL });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const body = (req.body || {}) as ChatRequestBody;
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const systemInstruction =
      typeof body.systemInstruction === 'string' && body.systemInstruction.trim().length > 0
        ? body.systemInstruction.trim()
        : '';

    if (messages.length === 0) {
      res.status(400).json({ error: 'At least one message is required.' });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getGeminiClient();
    } catch (err: unknown) {
      res.status(500).json({ error: formatFriendlyError(err) });
      return;
    }

    // Stream NDJSON with periodic keep-alive heartbeats so reverse proxies never
    // time out and return HTML error pages during 8-case JSON synthesis.
    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(`${JSON.stringify({ type: 'start' })}\n`);

    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(`${JSON.stringify({ type: 'heartbeat' })}\n`);
      }
    }, 3000);

    try {
      const contents = messages.map((msg, idx) => {
        const role = msg.role === 'assistant' ? 'model' : 'user';
        let text = String(msg.content || '');

        if (idx === messages.length - 1 && role === 'user' && body.currentTestPlan) {
          const serializedPlan = JSON.stringify(body.currentTestPlan, null, 2);
          text = `${text}\n\n[Active Test Plan State in UI — preserve unchanged test cases unless asked to replace/regenerate them, and always return the complete updated JSON object in your single fenced \`\`\`json block]:\n\`\`\`json\n${serializedPlan}\n\`\`\``;
        }

        return {
          role,
          parts: [{ text }],
        };
      });

      const result = await generateWithFallback(ai, contents, systemInstruction);

      clearInterval(heartbeat);
      if (!res.writableEnded) {
        res.write(
          `${JSON.stringify({ type: 'done', text: result.text, model: result.model })}\n`
        );
        res.end();
      }
    } catch (err: unknown) {
      clearInterval(heartbeat);
      if (!res.writableEnded) {
        res.write(
          `${JSON.stringify({ type: 'error', error: formatFriendlyError(err) })}\n`
        );
        res.end();
      }
    }
  });

  // Guarantee /api/* routes never fall through to Vite SPA index.html
  app.all('/api/*', (req: Request, res: Response) => {
    res.status(404).json({
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // Ensure JSON parse / payload errors on /api/* return JSON instead of Express HTML
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const { status, message } = extractCleanErrorMessage(err);
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: message,
      });
      return;
    }
    next(err);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`SOCRedIntel-AI server listening on http://0.0.0.0:${PORT}`);
  });
  server.keepAliveTimeout = 90000;
  server.headersTimeout = 91000;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
