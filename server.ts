import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message:
        'Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API rate or quota limit reached. Please retry shortly or check your API key quota in Settings > Secrets.',
    };
  }
  if (msg.includes('NOT_FOUND') || msg.includes('404')) {
    return {
      status: 404,
      message: 'Configured Gemini model endpoint was not found.',
    };
  }
  return {
    status: 500,
    message: msg || 'Failed to generate AI analysis.',
  };
}

async function runWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : '';
      const isRetryable =
        msg.includes('503') || msg.includes('500') || msg.includes('ECONNRESET');
      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
  throw lastError;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'sahyadri-readmitiq' });
  });

  app.post('/api/ai/cost-workload-analysis', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to run live AI cost and workload analysis.',
      });
      return;
    }

    const {
      branch = 'All Hospitals',
      threshold = 0.34,
      costBreakdown = [],
      doctorRoster = [],
      customQuestion = '',
    } = req.body ?? {};

    if (!Array.isArray(costBreakdown) || !Array.isArray(doctorRoster)) {
      res.status(400).json({ error: 'Invalid costBreakdown or doctorRoster payload.' });
      return;
    }

    const compactPayload = {
      scope: branch,
      decisionThreshold: threshold,
      hospitalCostSummary: costBreakdown.slice(0, 6),
      physicianWorkloads: doctorRoster.slice(0, 14),
      clinicianQuestion: typeof customQuestion === 'string' ? customQuestion.trim() : '',
    };

    try {
      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_NAME,
          store: false,
          system_instruction:
            'You are a senior clinical operations & healthcare finance AI advisor for Sahyadri Diagnostics & Hospital Network across Bandra West, Andheri East, Dadar Central, and Thane Hub in Mumbai. Use only the metrics supplied in the prompt (costs in INR Lakhs / Crores, physician caseloads, high-risk discharges, and weekly hours). Give crisp, concrete, hospital-specific recommendations.',
          input: `Analyze this Mumbai hospital cost and physician workload state and answer the clinician question (if provided):\n${JSON.stringify(compactPayload, null, 2)}`,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                executiveSummary: {
                  type: 'string',
                  description:
                    'Concise 2-3 sentence summary of cost efficiency and doctor caseload balance across the scoped hospitals.',
                },
                topCostSavingActions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      action: { type: 'string' },
                      hospitalBranch: { type: 'string' },
                      estimatedMonthlySavingsLakhs: { type: 'number' },
                      rationale: { type: 'string' },
                    },
                    required: [
                      'action',
                      'hospitalBranch',
                      'estimatedMonthlySavingsLakhs',
                      'rationale',
                    ],
                  },
                },
                workloadRebalancingPlan: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      fromDoctor: { type: 'string' },
                      toDoctor: { type: 'string' },
                      hospitalBranch: { type: 'string' },
                      casesToShift: { type: 'integer' },
                      reason: { type: 'string' },
                    },
                    required: [
                      'fromDoctor',
                      'toDoctor',
                      'hospitalBranch',
                      'casesToShift',
                      'reason',
                    ],
                  },
                },
                bottleneckRiskAlert: {
                  type: 'string',
                  description:
                    'One specific operational warning highlighting the highest-pressure ward or doctor burnout risk.',
                },
              },
              required: [
                'executiveSummary',
                'topCostSavingActions',
                'workloadRebalancingPlan',
                'bottleneckRiskAlert',
              ],
            },
          },
        }),
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/patient-brief', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to generate AI patient discharge briefs.',
      });
      return;
    }

    const { patient, prediction } = req.body ?? {};
    if (!patient || !prediction) {
      res.status(400).json({ error: 'Missing patient or prediction context.' });
      return;
    }

    try {
      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_NAME,
          store: false,
          system_instruction:
            'You are a pre-discharge T-24h clinical AI copilot for Sahyadri Hospitals Mumbai. Combine the patient SHAP readmission drivers, hospital episode economics (avg 30d readmission cost INR 48,500; transitional nurse + home lab intervention ~INR 1,142), and physician sign-off workload to produce a concise, structured handover brief.',
          input: `Patient simulation & prediction payload:\n${JSON.stringify({ patient, prediction }, null, 2)}`,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                clinicalBrief: {
                  type: 'string',
                  description:
                    'Concise 2-sentence clinical handover note citing key vitals/labs and SHAP drivers.',
                },
                costExposureInr: {
                  type: 'integer',
                  description: 'Expected 30-day readmission financial risk in INR.',
                },
                interventionCostInr: {
                  type: 'integer',
                  description: 'Targeted T-24h intervention package cost in INR.',
                },
                estimatedNetSaveInr: {
                  type: 'integer',
                  description: 'Expected net financial savings in INR from timely intervention.',
                },
                physicianWorkloadNote: {
                  type: 'string',
                  description:
                    'Sign-off priority and delegation guidance (e.g. pharmacist med-rec vs attending physician review) to protect doctor workload.',
                },
                priorityActions: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '3 concrete T-24h pre-discharge actions.',
                },
              },
              required: [
                'clinicalBrief',
                'costExposureInr',
                'interventionCostInr',
                'estimatedNetSaveInr',
                'physicianWorkloadNote',
                'priorityActions',
              ],
            },
          },
        }),
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response.' });
        return;
      }

      res.json(JSON.parse(rawText));
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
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
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sahyadri ReadmitIQ server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
