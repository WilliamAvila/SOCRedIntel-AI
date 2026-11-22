import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-4-hydrogen';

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

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0],
  maxAttempts = 3
) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      const isRetryable = status === 429 || (status >= 500 && status < 600);
      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', model: MODEL_NAME });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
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

      const ai = getGeminiClient();

      // Convert conversation history to @google/genai Content objects
      const contents = messages.map((msg, idx) => {
        const role = msg.role === 'assistant' ? 'model' : 'user';
        let text = String(msg.content || '');

        // Provide the live Right Panel test plan state on the latest user turn so
        // partial regenerations, custom additions, deletions, and audits stay synchronized.
        if (idx === messages.length - 1 && role === 'user' && body.currentTestPlan) {
          const serializedPlan = JSON.stringify(body.currentTestPlan, null, 2);
          text = `${text}\n\n[Active Test Plan State in UI — preserve unchanged test cases unless asked to replace/regenerate them, and always return the complete updated JSON object in your single fenced \`\`\`json block]:\n\`\`\`json\n${serializedPlan}\n\`\`\``;
        }

        return {
          role,
          parts: [{ text }],
        };
      });

      const response = await generateWithRetry(ai, {
        model: MODEL_NAME,
        contents,
        config: {
          systemInstruction: systemInstruction || undefined,
        },
      });

      const outputText = response.text ?? '';
      if (!outputText.trim()) {
        res.status(502).json({
          error: 'The model returned an empty response. Please try again.',
        });
        return;
      }

      res.json({
        text: outputText,
        model: MODEL_NAME,
      });
    } catch (err: unknown) {
      const errObj = err as { status?: number; message?: string };
      const status = typeof errObj?.status === 'number' ? errObj.status : 500;
      const message = errObj?.message || 'Unexpected error communicating with Gemini.';

      if (status === 400 || status === 403 || message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
        res.status(status === 403 ? 403 : 400).json({
          error:
            'Gemini API authentication failed. Please verify your GEMINI_API_KEY in the Settings > Secrets panel.',
        });
        return;
      }

      if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error:
            'Rate limit reached on the Gemini API. Wait a moment and retry, or check your quota in Settings > Secrets.',
        });
        return;
      }

      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: message,
      });
    }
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SOCRedIntel-AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
