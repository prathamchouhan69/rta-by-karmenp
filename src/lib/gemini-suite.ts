import { GoogleGenAI, Type, type Content, type Part } from '@google/genai';
import { AI_PROVIDER_SPECS, getProviderKeys, runGeminiWithFailover } from './ai-router.ts';

const USER_AGENT_HEADER = { 'User-Agent': 'aistudio-build' };
const GEMINI_SPEC = AI_PROVIDER_SPECS.find((p) => p.id === 'gemini')!;

const defaultClientCache = new Map<string, GoogleGenAI>();
const v1betaClientCache = new Map<string, GoogleGenAI>();

function getClientsForKey(apiKey: string): { ai: GoogleGenAI; v1betaAi: GoogleGenAI } {
  let ai = defaultClientCache.get(apiKey);
  let v1betaAi = v1betaClientCache.get(apiKey);
  if (!ai) {
    ai = new GoogleGenAI({ apiKey, httpOptions: { headers: USER_AGENT_HEADER } });
    defaultClientCache.set(apiKey, ai);
  }
  if (!v1betaAi) {
    v1betaAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: USER_AGENT_HEADER },
    });
    v1betaClientCache.set(apiKey, v1betaAi);
  }
  return { ai, v1betaAi };
}

function getPrimaryGeminiKey(): string | null {
  const envKey = process.env.API_KEY?.trim();
  if (envKey && !envKey.startsWith('replace-') && envKey !== 'MY_API_KEY') return envKey;
  return getProviderKeys(GEMINI_SPEC)[0] ?? null;
}

export function getLiveTranslateClient(): GoogleGenAI {
  const apiKey = getPrimaryGeminiKey();
  if (!apiKey) {
    throw new GeminiSuiteError(
      'GEMINI_API_KEY is not configured on the server. Add a Gemini API key in Settings > Secrets.',
      503,
      'API_KEY_MISSING',
    );
  }
  return getClientsForKey(apiKey).v1betaAi;
}

export class GeminiSuiteError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'GEMINI_ERROR') {
    super(message);
    this.name = 'GeminiSuiteError';
    this.status = status;
    this.code = code;
  }
}

export function normalizeGeminiError(error: unknown): GeminiSuiteError {
  if (error instanceof GeminiSuiteError) return error;
  const errObj = error as { status?: number; code?: number | string; message?: string } | undefined;
  const rawMessage = errObj?.message || (error instanceof Error ? error.message : String(error));
  const statusFromErr = typeof errObj?.status === 'number' ? errObj.status : 500;

  if (/PERMISSION_DENIED|403/i.test(rawMessage) || statusFromErr === 403) {
    return new GeminiSuiteError(
      'Access denied by Gemini API (403). Select a valid or billing-enabled API key in Settings > Secrets.',
      403,
      'PERMISSION_DENIED',
    );
  }
  if (/API_KEY_INVALID|invalid api key/i.test(rawMessage)) {
    return new GeminiSuiteError(
      'Gemini API key is invalid. Please check your key in Settings > Secrets.',
      400,
      'API_KEY_INVALID',
    );
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(rawMessage) || statusFromErr === 429) {
    return new GeminiSuiteError(
      'Gemini API quota exceeded (429). For paid models (Deep Research, Carbon, Neon), select a billing-enabled key in Settings > Secrets.',
      429,
      'RESOURCE_EXHAUSTED',
    );
  }
  if (/safety|prohibited_content|blocklist|content_blocked/i.test(rawMessage)) {
    return new GeminiSuiteError(`Content blocked by Gemini safety policy: ${rawMessage}`, 400, 'CONTENT_BLOCKED');
  }
  const safeStatus = statusFromErr >= 400 && statusFromErr < 600 ? statusFromErr : 502;
  return new GeminiSuiteError(rawMessage || 'Gemini request failed.', safeStatus, 'GEMINI_API_ERROR');
}

// ---------------------------------------------------------------------------
// 1. Decisions API (gemini-decision-1, v1beta, ai.decisions.create)
// ---------------------------------------------------------------------------

export interface DecisionQuestionInput {
  key: string;
  type: 'noul' | 'choice' | 'score';
  instructions: string;
  trueDescription?: string | undefined;
  falseDescription?: string | undefined;
  choiceCriteria?: Record<string, string> | undefined;
  scoreCriteria?: string[] | undefined;
}

export interface DecisionNormalizedAnswer {
  key: string;
  type: 'noul' | 'choice' | 'score';
  instructions: string;
  confidence: number;
  noul?: number;
  choice?: string;
  score?: number;
  normalizedScore?: number;
  topLevelLabel?: string;
  probabilities?: Record<string, number>;
  legend?: Record<string, string>;
}

export async function runGeminiDecisions(params: {
  input: string;
  questions: DecisionQuestionInput[];
}): Promise<{
  model: string;
  answers: DecisionNormalizedAnswer[];
  usage?: Record<string, unknown>;
}> {
  const formattedQuestions: Record<string, Record<string, unknown>> = {};

  for (const q of params.questions) {
    if (q.type === 'noul') {
      const criteria: Record<string, string> = {};
      if (q.trueDescription?.trim()) criteria.true_description = q.trueDescription.trim();
      if (q.falseDescription?.trim()) criteria.false_description = q.falseDescription.trim();
      formattedQuestions[q.key] = {
        type: 'noul',
        instructions: q.instructions,
        ...(Object.keys(criteria).length > 0 ? { criteria } : {}),
      };
    } else if (q.type === 'choice') {
      formattedQuestions[q.key] = {
        type: 'choice',
        instructions: q.instructions,
        criteria: q.choiceCriteria ?? { yes: 'Matches', no: 'Does not match', other: 'Unclear' },
      };
    } else {
      formattedQuestions[q.key] = {
        type: 'score',
        instructions: q.instructions,
        criteria: q.scoreCriteria ?? ['Low', 'Medium', 'High'],
      };
    }
  }

  try {
    const result = await runGeminiWithFailover('decisions.create', async (apiKey) => {
      const { v1betaAi } = getClientsForKey(apiKey);
      return v1betaAi.decisions.create({
        model: 'gemini-decision-1',
        input: params.input,
        questions: formattedQuestions as unknown as Parameters<typeof v1betaAi.decisions.create>[0]['questions'],
      });
    });

    if (!result.answers) {
      const feedback = result.prompt_feedback ? JSON.stringify(result.prompt_feedback) : 'No answers returned.';
      throw new GeminiSuiteError(`Decision request produced no answers (${feedback}).`, 400, 'DECISION_BLOCKED');
    }

    const answers: DecisionNormalizedAnswer[] = [];
    for (const q of params.questions) {
      const ans = result.answers[q.key];
      if (!ans) continue;
      if (ans.type === 'noul') {
        answers.push({
          key: q.key,
          type: 'noul',
          instructions: q.instructions,
          noul: ans.noul,
          confidence: ans.confidence,
        });
      } else if (ans.type === 'choice') {
        answers.push({
          key: q.key,
          type: 'choice',
          instructions: q.instructions,
          choice: ans.choice,
          probabilities: ans.probabilities,
          confidence: ans.confidence,
        });
      } else if (ans.type === 'score') {
        const levelsCount = Math.max(2, q.scoreCriteria?.length ?? Object.keys(ans.legend ?? {}).length);
        const topEntry = Object.entries(ans.probabilities ?? {}).sort(([, a], [, b]) => b - a)[0];
        const topKey = topEntry?.[0];
        const topLevelLabel = topKey && ans.legend ? ans.legend[topKey] : undefined;
        answers.push({
          key: q.key,
          type: 'score',
          instructions: q.instructions,
          score: ans.score,
          normalizedScore: ans.score / (levelsCount - 1),
          ...(topLevelLabel !== undefined ? { topLevelLabel } : {}),
          probabilities: ans.probabilities,
          legend: ans.legend,
          confidence: ans.confidence,
        });
      }
    }

    return {
      model: 'gemini-decision-1',
      answers,
      ...(result.usage ? { usage: result.usage as unknown as Record<string, unknown> } : {}),
    };
  } catch (error) {
    throw normalizeGeminiError(error);
  }
}

// ---------------------------------------------------------------------------
// 2. Document & File Analysis (gemini-4-hydrogen via inlineData)
// ---------------------------------------------------------------------------

export interface DocumentAnalysisResult {
  model: string;
  fileName: string;
  mimeType: string;
  summary: string;
  keyPoints: string[];
  structuredFields: Array<{ label: string; value: string }>;
  risksAndFlags: string[];
  answerToQuestion: string;
}

export async function runDocumentFileAnalysis(params: {
  fileName: string;
  mimeType: string;
  dataBase64: string;
  question?: string | undefined;
}): Promise<DocumentAnalysisResult> {
  const prompt = [
    `Analyze the attached business file "${params.fileName}" (${params.mimeType}).`,
    'Ground every claim strictly in the attached document. Never fabricate figures, dates, names, or clauses not present in the file.',
    params.question?.trim()
      ? `Answer this specific user question based on the file: ${params.question.trim()}`
      : 'Provide an executive takeaway and highlight any contractual, financial, or operational items requiring action.',
  ].join('\n');

  try {
    const response = await runGeminiWithFailover('document.analyze', (apiKey) =>
      getClientsForKey(apiKey).ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { data: params.dataBase64, mimeType: params.mimeType } },
            { text: prompt },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            structuredFields: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  value: { type: Type.STRING },
                },
                required: ['label', 'value'],
              },
            },
            risksAndFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
            answerToQuestion: { type: Type.STRING },
          },
          required: ['summary', 'keyPoints', 'structuredFields', 'risksAndFlags', 'answerToQuestion'],
        },
      },
    }),
    );

    const parsed = JSON.parse(response.text || '{}') as Partial<DocumentAnalysisResult>;
    return {
      model: 'gemini-4-hydrogen',
      fileName: params.fileName,
      mimeType: params.mimeType,
      summary: parsed.summary || 'Analysis completed.',
      keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.slice(0, 8) : [],
      structuredFields: Array.isArray(parsed.structuredFields) ? parsed.structuredFields.slice(0, 12) : [],
      risksAndFlags: Array.isArray(parsed.risksAndFlags) ? parsed.risksAndFlags.slice(0, 6) : [],
      answerToQuestion: parsed.answerToQuestion || parsed.summary || '',
    };
  } catch (error) {
    throw normalizeGeminiError(error);
  }
}

// ---------------------------------------------------------------------------
// 3. Deep Research Agent (deep-research-preview-04-2026 via Interactions API)
// ---------------------------------------------------------------------------

export interface DeepResearchStatus {
  interactionId: string;
  status: string;
  agent: string;
  thoughts: string[];
  searches: string[];
  reportText: string;
  error?: string;
}

function parseInteractionSteps(interaction: {
  id?: string;
  status?: string;
  steps?: Array<Record<string, unknown>>;
  error?: unknown;
}): DeepResearchStatus {
  const thoughts: string[] = [];
  const searches: string[] = [];
  let reportText = '';

  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
  for (const step of steps) {
    const type = String(step.type ?? '');
    if (type === 'model_output' && Array.isArray(step.content)) {
      for (const item of step.content as Array<{ type?: string; text?: string }>) {
        if (item?.type === 'text' && typeof item.text === 'string') {
          reportText += item.text;
        }
      }
    } else if (type === 'thought') {
      const summaryArr = step.summary as Array<{ text?: string }> | undefined;
      if (Array.isArray(summaryArr)) {
        const text = summaryArr.map((c) => c?.text || '').join('').trim();
        if (text) thoughts.push(text);
      }
    } else if (type === 'google_search_call') {
      const args = step.arguments as { queries?: string[]; query?: string } | undefined;
      if (Array.isArray(args?.queries)) {
        for (const q of args.queries) {
          if (typeof q === 'string' && q.trim()) searches.push(q.trim());
        }
      } else if (typeof args?.query === 'string' && args.query.trim()) {
        searches.push(args.query.trim());
      }
    }
  }

  return {
    interactionId: String(interaction.id ?? ''),
    status: String(interaction.status ?? 'in_progress'),
    agent: 'deep-research-preview-04-2026',
    thoughts: thoughts.slice(-10),
    searches: Array.from(new Set(searches)).slice(0, 15),
    reportText,
    ...(interaction.error
      ? {
          error:
            typeof interaction.error === 'string'
              ? interaction.error
              : JSON.stringify(interaction.error),
        }
      : {}),
  };
}

export async function startDeepResearch(params: {
  prompt: string;
  searchOnly?: boolean | undefined;
}): Promise<DeepResearchStatus> {
  try {
    const interaction = await runGeminiWithFailover('deepResearch.start', (apiKey) => {
      const { ai } = getClientsForKey(apiKey);
      return ai.interactions.create({
        agent: 'deep-research-preview-04-2026',
        input: params.prompt,
        background: true,
        agent_config: {
          type: 'deep-research',
          thinking_summaries: 'auto',
        },
        ...(params.searchOnly ? { tools: [{ type: 'google_search' }] } : {}),
      } as Parameters<typeof ai.interactions.create>[0]);
    });

    return parseInteractionSteps(interaction as unknown as Parameters<typeof parseInteractionSteps>[0]);
  } catch (error) {
    throw normalizeGeminiError(error);
  }
}

export async function pollDeepResearch(interactionId: string): Promise<DeepResearchStatus> {
  try {
    const interaction = await runGeminiWithFailover('deepResearch.poll', (apiKey) =>
      getClientsForKey(apiKey).ai.interactions.get(interactionId),
    );
    return parseInteractionSteps(interaction as unknown as Parameters<typeof parseInteractionSteps>[0]);
  } catch (error) {
    throw normalizeGeminiError(error);
  }
}

// ---------------------------------------------------------------------------
// 4. Smart Search & Match (gemini-embedding-2 + Cosine Similarity)
// ---------------------------------------------------------------------------

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    normA += av * av;
    normB += bv * bv;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export interface SearchCorpusItem {
  id: string;
  title: string;
  category: string;
  text: string;
}

export interface SmartSearchMatch {
  id: string;
  title: string;
  category: string;
  snippet: string;
  similarity: number;
  scorePercent: number;
}

export async function runSmartSemanticSearch(params: {
  queryText?: string | undefined;
  mediaBase64?: string | undefined;
  mediaMimeType?: string | undefined;
  corpus: SearchCorpusItem[];
}): Promise<{ model: string; matches: SmartSearchMatch[] }> {
  const queryParts: Part[] = [];
  if (params.queryText?.trim()) {
    queryParts.push({ text: params.queryText.trim() });
  }
  if (params.mediaBase64 && params.mediaMimeType) {
    queryParts.push({
      inlineData: {
        data: params.mediaBase64,
        mimeType: params.mediaMimeType,
      },
    });
  }
  if (queryParts.length === 0) {
    throw new GeminiSuiteError('Provide a text query, image, or audio clip to search.', 400, 'EMPTY_QUERY');
  }

  try {
    const { queryEmbedRes, corpusEmbedRes } = await runGeminiWithFailover('semanticSearch', async (apiKey) => {
      const { ai } = getClientsForKey(apiKey);
      const qRes = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: [{ role: 'user', parts: queryParts }],
      });
      const corpusTexts = params.corpus.map((item) => `${item.category}: ${item.title}\n${item.text}`);
      const cRes = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: corpusTexts,
      });
      return { queryEmbedRes: qRes, corpusEmbedRes: cRes };
    });
    const queryVector = queryEmbedRes.embeddings?.[0]?.values ?? [];
    if (queryVector.length === 0) {
      throw new GeminiSuiteError('Embedding model returned an empty query vector.', 502, 'EMPTY_EMBEDDING');
    }
    const corpusEmbeddings = corpusEmbedRes.embeddings ?? [];

    const matches: SmartSearchMatch[] = params.corpus
      .map((item, idx) => {
        const vec = corpusEmbeddings[idx]?.values ?? [];
        const sim = cosineSimilarity(queryVector, vec);
        return {
          id: item.id,
          title: item.title,
          category: item.category,
          snippet: item.text.slice(0, 220),
          similarity: Number(sim.toFixed(4)),
          scorePercent: Math.max(0, Math.min(100, Math.round(sim * 100))),
        };
      })
      .sort((a, b) => b.similarity - a.similarity);

    return { model: 'gemini-embedding-2', matches };
  } catch (error) {
    throw normalizeGeminiError(error);
  }
}

// ---------------------------------------------------------------------------
// 5. Google Search Grounding (gemini-4-hydrogen + googleSearch)
// ---------------------------------------------------------------------------

export interface WebGroundingSource {
  title: string;
  uri: string;
}

export async function runGoogleSearchGrounded(params: {
  query: string;
  businessContext?: string | undefined;
}): Promise<{ model: string; text: string; sources: WebGroundingSource[] }> {
  try {
    const response = await runGeminiWithFailover('googleSearch', (apiKey) =>
      getClientsForKey(apiKey).ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: params.businessContext?.trim()
          ? `${params.query}\n\nBusiness context: ${params.businessContext.trim()}`
          : params.query,
        config: {
          tools: [{ googleSearch: {} }],
        },
      }),
    );

    const rawChunks = (response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []) as Array<{
      web?: { uri?: string; title?: string };
    }>;
    const seen = new Set<string>();
    const sources: WebGroundingSource[] = [];
    for (const chunk of rawChunks) {
      const uri = chunk.web?.uri?.trim();
      if (!uri || seen.has(uri)) continue;
      seen.add(uri);
      sources.push({
        uri,
        title: chunk.web?.title?.trim() || uri,
      });
    }

    return {
      model: 'gemini-4-hydrogen',
      text: response.text || 'No grounded web answer returned.',
      sources,
    };
  } catch (error) {
    throw normalizeGeminiError(error);
  }
}

// ---------------------------------------------------------------------------
// 6. Google Maps Grounding (gemini-4-hydrogen + googleMaps, no JSON schema)
// ---------------------------------------------------------------------------

export interface MapsGroundingPlace {
  title: string;
  uri: string;
  reviewSnippets: Array<{ text: string; uri?: string }>;
}

export async function runGoogleMapsGrounded(params: {
  query: string;
  latitude?: number | undefined;
  longitude?: number | undefined;
}): Promise<{ model: string; text: string; places: MapsGroundingPlace[] }> {
  try {
    const hasCoords = typeof params.latitude === 'number' && typeof params.longitude === 'number';
    const response = await runGeminiWithFailover('googleMaps', (apiKey) =>
      getClientsForKey(apiKey).ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: params.query,
        config: {
          tools: [{ googleMaps: {} }],
          ...(hasCoords
            ? {
                toolConfig: {
                  retrievalConfig: {
                    latLng: {
                      latitude: params.latitude!,
                      longitude: params.longitude!,
                    },
                  },
                },
              }
            : {}),
        },
      }),
    );

    const rawChunks = (response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []) as Array<{
      maps?: {
        uri?: string;
        title?: string;
        placeAnswerSources?: {
          reviewSnippets?: Array<{ uri?: string; text?: string; title?: string }>;
        };
      };
    }>;

    const seen = new Set<string>();
    const places: MapsGroundingPlace[] = [];
    for (const chunk of rawChunks) {
      const maps = chunk.maps;
      const uri = maps?.uri?.trim();
      if (!uri || seen.has(uri)) continue;
      seen.add(uri);
      const snippets = (maps?.placeAnswerSources?.reviewSnippets ?? [])
        .filter((s) => Boolean(s?.text || s?.uri))
        .map((s) => ({
          text: s.text || s.title || 'View review on Google Maps',
          ...(s.uri ? { uri: s.uri } : {}),
        }));
      places.push({
        title: maps?.title?.trim() || 'View place on Google Maps',
        uri,
        reviewSnippets: snippets,
      });
    }

    return {
      model: 'gemini-4-hydrogen',
      text: response.text || 'No grounded Maps answer returned.',
      places,
    };
  } catch (error) {
    throw normalizeGeminiError(error);
  }
}

// ---------------------------------------------------------------------------
// 7. Multi-Turn Gemini Chatbot (Carbon, Neon, Hydrogen, 3.1 Flash Lite)
// ---------------------------------------------------------------------------

export type ChatbotModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-neon'
  | 'gemini-4-carbon';

export const CHATBOT_ROLE_PROMPTS: Record<string, string> = {
  strategist:
    'You are the ṚTA by KARM Chief Business Strategist. Give clear, concise, execution-ready business advice grounded in the conversation history. Separate verified facts from assumptions.',
  procurement:
    'You are an expert Indian Infrastructure & EPC Procurement Advisor. Help compare supplier bids, landed costs, GST/HSN implications, payment terms, and lead times with crisp precision.',
  finance:
    'You are a CFO & Working-Capital Controller. Focus on cash conversion cycles, retention releases, receivables ageing, and margin protection.',
  sales:
    'You are an Enterprise B2B Sales Coach. Craft personalized consultative outreach, objection handling, and deal-closing strategies without generic fluff.',
};

export async function runMultiTurnGeminiChat(params: {
  model: ChatbotModelId;
  roleKey: string;
  customSystemInstruction?: string | undefined;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  message: string;
}): Promise<{ model: ChatbotModelId; reply: string }> {
  const systemInstruction =
    params.customSystemInstruction?.trim() ||
    CHATBOT_ROLE_PROMPTS[params.roleKey] ||
    CHATBOT_ROLE_PROMPTS.strategist!;

  const contents: Content[] = [
    ...params.history.slice(-24).map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user',
      parts: [{ text: params.message }],
    },
  ];

  try {
    const response = await runGeminiWithFailover('multiTurnChat', (apiKey) =>
      getClientsForKey(apiKey).ai.models.generateContent({
        model: params.model,
        contents,
        config: {
          systemInstruction,
        },
      }),
    );

    return {
      model: params.model,
      reply: response.text || 'No response generated.',
    };
  } catch (error) {
    throw normalizeGeminiError(error);
  }
}

export interface ExtractedBillData {
  vendorName: string;
  gstin: string;
  billNumber: string;
  billDate: string;
  dueDate: string;
  totalText: string;
  taxText: string;
  currency: string;
  notes: string;
  lineItems: Array<{
    name: string;
    hsn: string;
    quantity: string;
    rate: string;
  }>;
  confidence: 'high' | 'medium' | 'low';
}

export async function extractBillFromFile(params: {
  fileName: string;
  mimeType: string;
  dataBase64: string;
}): Promise<ExtractedBillData> {
  try {
    const response = await runGeminiWithFailover('extractBill', (apiKey) =>
      getClientsForKey(apiKey).ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType: params.mimeType,
                data: params.dataBase64,
              },
            },
            {
              text:
                'Extract fields verbatim from this Indian vendor bill, tax invoice, or receipt. ' +
                'Never compute, round, or invent totals or taxes — copy values strictly as printed, ' +
                'and use empty strings for missing fields. Return dates as YYYY-MM-DD when readable.',
            },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            vendorName: { type: Type.STRING },
            gstin: { type: Type.STRING },
            billNumber: { type: Type.STRING },
            billDate: { type: Type.STRING },
            dueDate: { type: Type.STRING },
            totalText: { type: Type.STRING },
            taxText: { type: Type.STRING },
            currency: { type: Type.STRING },
            notes: { type: Type.STRING },
            confidence: { type: Type.STRING },
            lineItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  hsn: { type: Type.STRING },
                  quantity: { type: Type.STRING },
                  rate: { type: Type.STRING },
                },
              },
            },
          },
          required: ['vendorName', 'billNumber', 'lineItems'],
        },
      },
    }),
    );

    const parsed = JSON.parse(response.text || '{}') as Partial<ExtractedBillData>;
    const confidence =
      parsed.confidence === 'high' || parsed.confidence === 'low' ? parsed.confidence : 'medium';
    return {
      vendorName: String(parsed.vendorName || '').trim(),
      gstin: String(parsed.gstin || '').trim(),
      billNumber: String(parsed.billNumber || '').trim(),
      billDate: String(parsed.billDate || '').trim(),
      dueDate: String(parsed.dueDate || '').trim(),
      totalText: String(parsed.totalText || '').trim(),
      taxText: String(parsed.taxText || '').trim(),
      currency: String(parsed.currency || 'INR').trim(),
      notes: String(parsed.notes || `Extracted from ${params.fileName}`).trim(),
      confidence,
      lineItems: Array.isArray(parsed.lineItems)
        ? parsed.lineItems.slice(0, 20).map((item) => ({
            name: String(item?.name || '').trim(),
            hsn: String(item?.hsn || '').trim(),
            quantity: String(item?.quantity || '1').trim(),
            rate: String(item?.rate || '').trim(),
          }))
        : [],
    };
  } catch (error) {
    throw normalizeGeminiError(error);
  }
}

