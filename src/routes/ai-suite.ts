import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import {
  GeminiSuiteError,
  extractBillFromFile,
  normalizeGeminiError,
  pollDeepResearch,
  runDocumentFileAnalysis,
  runGeminiDecisions,
  runGoogleMapsGrounded,
  runGoogleSearchGrounded,
  runMultiTurnGeminiChat,
  runSmartSemanticSearch,
  startDeepResearch,
  type ChatbotModelId,
} from '../lib/gemini-suite.ts';

const ALLOWED_BILL_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'text/markdown',
]);

const decisionQuestionSchema = z.object({
  key: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'Question key must match [A-Za-z0-9_-]+'),
  type: z.enum(['noul', 'choice', 'score']),
  instructions: z.string().trim().min(3).max(500),
  trueDescription: z.string().trim().max(240).optional(),
  falseDescription: z.string().trim().max(240).optional(),
  choiceCriteria: z.record(z.string().min(1).max(64), z.string().max(240)).optional(),
  scoreCriteria: z.array(z.string().trim().min(1).max(240)).min(2).max(10).optional(),
});

const decisionsRequestSchema = z.object({
  input: z.string().trim().min(3).max(20_000),
  questions: z.array(decisionQuestionSchema).min(1).max(20),
});

const analyzeDocSchema = z.object({
  fileName: z.string().trim().min(1).max(240),
  mimeType: z.string().trim().min(3).max(160),
  dataBase64: z.string().min(16).max(36_000_000),
  question: z.string().trim().max(1000).optional(),
});

const deepResearchSchema = z.object({
  prompt: z.string().trim().min(8).max(4000),
  searchOnly: z.boolean().optional(),
});

const smartSearchSchema = z.object({
  queryText: z.string().trim().max(2000).optional(),
  mediaBase64: z.string().max(15_000_000).optional(),
  mediaMimeType: z.string().max(120).optional(),
  corpus: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        title: z.string().min(1).max(240),
        category: z.string().min(1).max(80),
        text: z.string().min(1).max(2000),
      }),
    )
    .min(1)
    .max(50),
});

const searchGroundingSchema = z.object({
  query: z.string().trim().min(3).max(1500),
  businessContext: z.string().trim().max(1000).optional(),
});

const mapsGroundingSchema = z.object({
  query: z.string().trim().min(3).max(1500),
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
});

const chatRequestSchema = z.object({
  model: z.enum(['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-4-neon', 'gemini-4-carbon']).default('gemini-4-hydrogen'),
  roleKey: z.enum(['strategist', 'procurement', 'finance', 'sales']).default('strategist'),
  customSystemInstruction: z.string().trim().max(1000).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().min(1).max(8000),
      }),
    )
    .max(30)
    .default([]),
  message: z.string().trim().min(1).max(4000),
});

function sendSuiteError(res: Response, error: unknown) {
  const normalized = error instanceof GeminiSuiteError ? error : normalizeGeminiError(error);
  res.status(normalized.status).json({
    ok: false,
    code: normalized.code,
    error: normalized.message,
  });
}

export function createAiSuiteRouter(): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '28mb' }));

  // 1. Sort, score & decide (gemini-decision-1)
  router.post('/decisions', async (req: Request, res: Response) => {
    const parsed = decisionsRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid decision request.' });
      return;
    }
    try {
      const result = await runGeminiDecisions(parsed.data);
      res.json({ ok: true, ...result });
    } catch (error) {
      sendSuiteError(res, error);
    }
  });

  // 2. Analyze docs & files (.pdf, .docx, .xlsx, .pptx)
  router.post('/analyze-doc', async (req: Request, res: Response) => {
    const parsed = analyzeDocSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid document payload.' });
      return;
    }
    if (!ALLOWED_DOC_MIMES.has(parsed.data.mimeType)) {
      res.status(400).json({
        ok: false,
        error: 'Unsupported file type. Upload PDF (.pdf), Word (.docx), Excel (.xlsx), PowerPoint (.pptx), CSV, or text files.',
      });
      return;
    }
    try {
      const analysis = await runDocumentFileAnalysis(parsed.data);
      res.json({ ok: true, analysis });
    } catch (error) {
      sendSuiteError(res, error);
    }
  });

  // 3. Autonomous Deep Research (deep-research-preview-04-2026)
  router.post('/deep-research', async (req: Request, res: Response) => {
    const parsed = deepResearchSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Enter a research prompt (min 8 chars).' });
      return;
    }
    try {
      const research = await startDeepResearch(parsed.data);
      res.status(202).json({ ok: true, research });
    } catch (error) {
      sendSuiteError(res, error);
    }
  });

  router.get('/deep-research/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    if (!id || id.length > 240) {
      res.status(400).json({ ok: false, error: 'Invalid interaction ID.' });
      return;
    }
    try {
      const research = await pollDeepResearch(id);
      res.json({ ok: true, research });
    } catch (error) {
      sendSuiteError(res, error);
    }
  });

  // 4. Smart Search & Match (gemini-embedding-2)
  router.post('/smart-search', async (req: Request, res: Response) => {
    const parsed = smartSearchSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid semantic search request.' });
      return;
    }
    try {
      const result = await runSmartSemanticSearch(parsed.data);
      res.json({ ok: true, ...result });
    } catch (error) {
      sendSuiteError(res, error);
    }
  });

  // 5. Google Search Grounding (gemini-4-hydrogen + googleSearch)
  router.post('/search-grounding', async (req: Request, res: Response) => {
    const parsed = searchGroundingSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Enter a search query.' });
      return;
    }
    try {
      const result = await runGoogleSearchGrounded(parsed.data);
      res.json({ ok: true, ...result });
    } catch (error) {
      sendSuiteError(res, error);
    }
  });

  // 6. Google Maps Grounding (gemini-4-hydrogen + googleMaps)
  router.post('/maps-grounding', async (req: Request, res: Response) => {
    const parsed = mapsGroundingSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Enter a location or place query.' });
      return;
    }
    try {
      const result = await runGoogleMapsGrounded(parsed.data);
      res.json({ ok: true, ...result });
    } catch (error) {
      sendSuiteError(res, error);
    }
  });

  // 7. Multi-Turn Gemini Chatbot (Carbon, Neon, Hydrogen, 3.1 Flash Lite)
  router.post('/chat', async (req: Request, res: Response) => {
    const parsed = chatRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid chat request.' });
      return;
    }
    try {
      const result = await runMultiTurnGeminiChat({
        model: parsed.data.model as ChatbotModelId,
        roleKey: parsed.data.roleKey,
        customSystemInstruction: parsed.data.customSystemInstruction,
        history: parsed.data.history,
        message: parsed.data.message,
      });
      res.json({ ok: true, ...result });
    } catch (error) {
      sendSuiteError(res, error);
    }
  });

  // 8. Automatic Bill & Receipt Extractor (verbatim fields for Zoho Books entry)
  router.post('/extract-bill', async (req: Request, res: Response) => {
    const schema = z.object({
      fileName: z.string().trim().min(1).max(240),
      mimeType: z.string().trim().min(3).max(120),
      dataBase64: z.string().min(16).max(24_000_000),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid bill upload.' });
      return;
    }
    if (!ALLOWED_BILL_MIMES.has(parsed.data.mimeType.toLowerCase())) {
      res.status(415).json({ ok: false, error: 'Upload a PDF, PNG, JPG, or WebP bill/receipt.' });
      return;
    }
    try {
      const extracted = await extractBillFromFile({
        fileName: parsed.data.fileName,
        mimeType: parsed.data.mimeType.toLowerCase(),
        dataBase64: parsed.data.dataBase64,
      });
      res.json({ ok: true, extracted });
    } catch (error) {
      sendSuiteError(res, error);
    }
  });

  return router;
}
