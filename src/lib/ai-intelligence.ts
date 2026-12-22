import { GoogleGenAI, Type } from '@google/genai';
import {
  extractMeetingIntelligenceDeterministic,
  type BiAnomaly,
  type ExtractedMeetingIntelligence,
  type ForecastPoint,
} from './bi-engine.ts';
import {
  AI_PROVIDER_SPECS,
  extractJsonObjectFromText,
  getProviderKeys,
  runGeminiWithFailover,
  runUnifiedAiCompletion,
} from './ai-router.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_SPEC = AI_PROVIDER_SPECS.find((p) => p.id === 'gemini');

function hasGeminiKeys(): boolean {
  return GEMINI_SPEC ? getProviderKeys(GEMINI_SPEC).length > 0 : false;
}

function createGeminiClientForKey(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface ExecutiveQaResult {
  answer: string;
  confidence: 'high' | 'medium' | 'low';
  confidenceScore: number;
  citations: string[];
  unknowns: string[];
  recommendedActions: string[];
  sourceMode: 'gemini' | 'multi_provider' | 'grounded_analytics';
  providerUsed?: string;
  modelUsed?: string;
}

export async function runExecutiveBusinessQa(input: {
  question: string;
  context: {
    businessName: string;
    cashInr?: number;
    receivablesInr?: number;
    monthlyTargetInr: number;
    monthlyActualInr: number;
    weightedPipelineInr: number;
    openDeals: Array<{ companyName: string; title: string; stage: string; valueInr: number; probability: number; riskFlag?: string }>;
    anomalies: BiAnomaly[];
    forecast90d: { conservative: number; base: number; upside: number };
    pendingTasks: string[];
  };
}): Promise<ExecutiveQaResult> {
  const { question, context } = input;

  if (hasGeminiKeys()) {
    try {
      const prompt = [
        `You are Flux, the executive business intelligence co-pilot for ${context.businessName}.`,
        'Answer the user question strictly using the verified workspace JSON below.',
        'RULES:',
        '- NEVER fabricate numbers, clients, emails, phone numbers, or facts not present in the context.',
        '- Clearly note anything missing in the "unknowns" array.',
        '- Keep the answer concise, executive-ready, and actionable (2-4 sentences).',
        '- Cite exact entities/figures from the context in "citations".',
        '',
        `Question: ${question}`,
        '',
        `Workspace Context JSON:\n${JSON.stringify(context)}`,
      ].join('\n');

      const response = await runGeminiWithFailover('executiveQa', (apiKey) =>
        createGeminiClientForKey(apiKey).models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answer: { type: Type.STRING },
                confidence: { type: Type.STRING },
                confidenceScore: { type: Type.NUMBER },
                citations: { type: Type.ARRAY, items: { type: Type.STRING } },
                unknowns: { type: Type.ARRAY, items: { type: Type.STRING } },
                recommendedActions: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['answer', 'confidence', 'confidenceScore', 'citations', 'unknowns', 'recommendedActions'],
            },
          },
        }),
      );

      const parsed = JSON.parse(response.text || '{}') as Partial<ExecutiveQaResult>;
      if (parsed.answer) {
        const conf =
          parsed.confidence === 'high' || parsed.confidence === 'medium' || parsed.confidence === 'low'
            ? parsed.confidence
            : 'medium';
        return {
          answer: parsed.answer,
          confidence: conf,
          confidenceScore: Math.max(40, Math.min(98, Math.round(parsed.confidenceScore ?? 82))),
          citations: Array.isArray(parsed.citations) ? parsed.citations.slice(0, 6) : [],
          unknowns: Array.isArray(parsed.unknowns) ? parsed.unknowns.slice(0, 4) : [],
          recommendedActions: Array.isArray(parsed.recommendedActions) ? parsed.recommendedActions.slice(0, 4) : [],
          sourceMode: 'gemini',
        };
      }
    } catch (error) {
      console.warn('Gemini executive QA fallback:', (error as Error).message);
    }
  }

  // Multi-provider live failover (Groq, Cerebras, OpenRouter, Mistral, Cohere, NVIDIA, DeepSeek, OpenAI, etc.)
  const multi = await runUnifiedAiCompletion({
    system: `You are Flux, the executive business intelligence co-pilot for ${context.businessName}. Reply ONLY with valid JSON matching {"answer":string,"confidence":"high"|"medium"|"low","confidenceScore":number,"citations":string[],"unknowns":string[],"recommendedActions":string[]}. Never invent numbers not in the workspace context.`,
    prompt: `Question: ${question}\n\nWorkspace Context JSON:\n${JSON.stringify(context)}`,
    json: true,
    maxTokens: 900,
    temperature: 0.2,
  });
  if (multi) {
    const parsed = extractJsonObjectFromText(multi.text) as Partial<ExecutiveQaResult> | null;
    if (parsed?.answer && typeof parsed.answer === 'string') {
      const conf =
        parsed.confidence === 'high' || parsed.confidence === 'medium' || parsed.confidence === 'low'
          ? parsed.confidence
          : 'medium';
      return {
        answer: parsed.answer,
        confidence: conf,
        confidenceScore: Math.max(40, Math.min(98, Math.round(Number(parsed.confidenceScore ?? 82)))),
        citations: Array.isArray(parsed.citations) ? parsed.citations.map(String).slice(0, 6) : [],
        unknowns: Array.isArray(parsed.unknowns) ? parsed.unknowns.map(String).slice(0, 4) : [],
        recommendedActions: Array.isArray(parsed.recommendedActions)
          ? parsed.recommendedActions.map(String).slice(0, 4)
          : [],
        sourceMode: 'multi_provider',
        providerUsed: multi.providerName,
        modelUsed: multi.model,
      };
    }
  }

  // Deterministic grounded fallback (zero hallucinated facts)
  const lower = question.toLowerCase();
  const formatLakhs = (n: number) => `₹${(n / 100_000).toFixed(1)}L`;
  const attainment =
    context.monthlyTargetInr > 0 ? Math.round((context.monthlyActualInr / context.monthlyTargetInr) * 100) : 0;

  if (/forecast|next 90|quarter|projection|upside|conservative/.test(lower)) {
    return {
      answer: `Based on current monthly run-rate (${formatLakhs(context.monthlyActualInr)}) and weighted pipeline (${formatLakhs(context.weightedPipelineInr)}), the 90-day revenue outlook is ${formatLakhs(context.forecast90d.conservative)} Conservative, ${formatLakhs(context.forecast90d.base)} Base, and ${formatLakhs(context.forecast90d.upside)} Upside.`,
      confidence: 'high',
      confidenceScore: 86,
      citations: [
        `Weighted Pipeline: ${formatLakhs(context.weightedPipelineInr)}`,
        `Base 90D Outlook: ${formatLakhs(context.forecast90d.base)}`,
        `${context.openDeals.length} open deals`,
      ],
      unknowns: ['Macro seasonal shifts and unlogged offline verbal commitments are excluded.'],
      recommendedActions: [
        'Prioritize top negotiation-stage deals to lock Base scenario within 30 days.',
        'Review stalled opportunities flagged in the Anomaly Radar.',
      ],
      sourceMode: 'grounded_analytics',
    };
  }

  if (/risk|stall|blocker|anomaly|problem|urgent|attention/.test(lower)) {
    const top = context.anomalies[0];
    return {
      answer: top
        ? `Top risk detected: ${top.title}. ${top.detail} Total active anomalies currently tracked: ${context.anomalies.length}.`
        : `No critical pipeline or receivable anomalies are currently triggered. Monthly target attainment stands at ${attainment}% with ${context.openDeals.length} active deals.`,
      confidence: 'high',
      confidenceScore: 88,
      citations: top ? top.evidence.slice(0, 4) : [`Monthly attainment: ${attainment}%`],
      unknowns: ['Live bank feed latency is not included unless Zoho live sync is active.'],
      recommendedActions: top ? [top.recommendedAction] : ['Maintain current weekly outreach cadence.'],
      sourceMode: 'grounded_analytics',
    };
  }

  const topDeal = [...context.openDeals].sort((a, b) => b.valueInr - a.valueInr)[0];
  return {
    answer: `${context.businessName} is pacing at ${attainment}% of its monthly revenue target (${formatLakhs(context.monthlyActualInr)} of ${formatLakhs(context.monthlyTargetInr)}) with ${formatLakhs(context.weightedPipelineInr)} in weighted pipeline across ${context.openDeals.length} open deals.${topDeal ? ` Largest active deal: ${topDeal.companyName} (${formatLakhs(topDeal.valueInr)}, ${topDeal.stage}).` : ''}`,
    confidence: 'medium',
    confidenceScore: 81,
    citations: [
      `Monthly Actual vs Target: ${formatLakhs(context.monthlyActualInr)} / ${formatLakhs(context.monthlyTargetInr)}`,
      `Weighted Pipeline: ${formatLakhs(context.weightedPipelineInr)}`,
      ...(context.anomalies[0] ? [`Top Signal: ${context.anomalies[0].title}`] : []),
    ],
    unknowns: ['Unrecorded verbal negotiations outside the Flux pipeline are not reflected.'],
    recommendedActions: [
      context.pendingTasks[0] ? `Complete today’s priority: ${context.pendingTasks[0]}` : 'Review daily action queue in Flux.',
      'Use Meetings & AI Studio to convert recent client calls into verified pipeline tasks.',
    ],
    sourceMode: 'grounded_analytics',
  };
}

export async function runMeetingIntelligenceExtraction(input: {
  rawNotes: string;
  companyName?: string;
  operatorName?: string;
}): Promise<ExtractedMeetingIntelligence> {
  const operator = input.operatorName || 'Operator';

  if (hasGeminiKeys()) {
    try {
      const prompt = [
        'Extract structured business intelligence from the meeting notes below.',
        'RULES:',
        '- Only extract decisions, actions, and risks explicitly supported by the notes.',
        '- Never invent names, amounts, dates, or commitments not in the text.',
        '- Draft a concise, professional follow-up email recap.',
        '',
        input.companyName ? `Account / Company: ${input.companyName}` : '',
        `Operator: ${operator}`,
        '',
        `Meeting Notes:\n${input.rawNotes}`,
      ].join('\n');

      const response = await runGeminiWithFailover('meetingExtract', (apiKey) =>
        createGeminiClientForKey(apiKey).models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                decisions: { type: Type.ARRAY, items: { type: Type.STRING } },
                risks: { type: Type.ARRAY, items: { type: Type.STRING } },
                followUpDraft: { type: Type.STRING },
                confidenceScore: { type: Type.NUMBER },
                actions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      owner: { type: Type.STRING },
                      category: { type: Type.STRING },
                      dueHint: { type: Type.STRING },
                      priority: { type: Type.NUMBER },
                    },
                    required: ['title', 'owner', 'category', 'dueHint', 'priority'],
                  },
                },
              },
              required: ['summary', 'decisions', 'risks', 'followUpDraft', 'actions', 'confidenceScore'],
            },
          },
        }),
      );

      const parsed = JSON.parse(response.text || '{}') as {
        summary?: string;
        decisions?: string[];
        risks?: string[];
        followUpDraft?: string;
        confidenceScore?: number;
        actions?: Array<{
          title: string;
          owner?: string;
          category?: string;
          dueHint?: string;
          priority?: number;
        }>;
      };

      if (parsed.summary && Array.isArray(parsed.actions)) {
        const validCats = new Set(['followup', 'proposal', 'decision', 'outreach', 'risk']);
        return {
          summary: parsed.summary,
          decisions: Array.isArray(parsed.decisions) ? parsed.decisions.slice(0, 6) : [],
          risks: Array.isArray(parsed.risks) ? parsed.risks.slice(0, 5) : [],
          followUpDraft: parsed.followUpDraft || '',
          confidenceScore: Math.max(50, Math.min(98, Math.round(parsed.confidenceScore ?? 85))),
          sourceMode: 'gemini',
          actions: parsed.actions.slice(0, 8).map((a, idx) => ({
            id: `gem-act-${idx + 1}`,
            title: a.title,
            owner: a.owner || operator,
            category: (validCats.has(a.category || '') ? a.category : 'followup') as
              | 'followup'
              | 'proposal'
              | 'decision'
              | 'outreach'
              | 'risk',
            dueHint: a.dueHint || 'Within 48 hours',
            priority: a.priority === 1 ? 1 : a.priority === 3 ? 3 : 2,
          })),
        };
      }
    } catch (error) {
      console.warn('Gemini meeting extraction fallback:', (error as Error).message);
    }
  }

  // Multi-provider live failover for meeting note extraction
  const multi = await runUnifiedAiCompletion({
    system:
      'Extract structured business intelligence from meeting notes. Reply ONLY with valid JSON matching {"summary":string,"decisions":string[],"risks":string[],"followUpDraft":string,"confidenceScore":number,"actions":[{"title":string,"owner":string,"category":"followup"|"proposal"|"decision"|"outreach"|"risk","dueHint":string,"priority":1|2|3}]}. Never invent facts.',
    prompt: `${input.companyName ? `Company: ${input.companyName}\n` : ''}Operator: ${operator}\n\nNotes:\n${input.rawNotes}`,
    json: true,
    maxTokens: 1200,
    temperature: 0.2,
  });
  if (multi) {
    const parsed = extractJsonObjectFromText(multi.text) as {
      summary?: string;
      decisions?: string[];
      risks?: string[];
      followUpDraft?: string;
      confidenceScore?: number;
      actions?: Array<{ title?: string; owner?: string; category?: string; dueHint?: string; priority?: number }>;
    } | null;
    if (parsed?.summary && Array.isArray(parsed.actions)) {
      const validCats = new Set(['followup', 'proposal', 'decision', 'outreach', 'risk']);
      return {
        summary: String(parsed.summary),
        decisions: Array.isArray(parsed.decisions) ? parsed.decisions.map(String).slice(0, 6) : [],
        risks: Array.isArray(parsed.risks) ? parsed.risks.map(String).slice(0, 5) : [],
        followUpDraft: String(parsed.followUpDraft || ''),
        confidenceScore: Math.max(50, Math.min(98, Math.round(Number(parsed.confidenceScore ?? 85)))),
        sourceMode: 'gemini',
        actions: parsed.actions.slice(0, 8).map((a, idx) => ({
          id: `${multi.provider}-act-${idx + 1}`,
          title: String(a.title || 'Follow up'),
          owner: String(a.owner || operator),
          category: (validCats.has(String(a.category || '')) ? String(a.category) : 'followup') as
            | 'followup'
            | 'proposal'
            | 'decision'
            | 'outreach'
            | 'risk',
          dueHint: String(a.dueHint || 'Within 48 hours'),
          priority: a.priority === 1 ? 1 : a.priority === 3 ? 3 : 2,
        })),
      };
    }
  }

  return extractMeetingIntelligenceDeterministic(input.rawNotes, input.companyName, operator);
}

export async function runForecastNarrative(input: {
  businessName: string;
  forecastSeries: ForecastPoint[];
  totals90d: { conservative: number; base: number; upside: number };
  anomalies: BiAnomaly[];
}): Promise<{
  narrative: string;
  keyDrivers: string[];
  sourceMode: 'gemini' | 'multi_provider' | 'grounded_analytics';
  providerUsed?: string;
}> {
  if (hasGeminiKeys()) {
    try {
      const response = await runGeminiWithFailover('forecastNarrative', (apiKey) =>
        createGeminiClientForKey(apiKey).models.generateContent({
          model: GEMINI_MODEL,
          contents: `Write a crisp 2-sentence executive forecast commentary and 3 bullet keyDrivers for ${input.businessName} using ONLY this data: ${JSON.stringify({
            totals90d: input.totals90d,
            anomalies: input.anomalies.map((a) => a.title),
          })}. Do not invent numbers.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                narrative: { type: Type.STRING },
                keyDrivers: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['narrative', 'keyDrivers'],
            },
          },
        }),
      );
      const parsed = JSON.parse(response.text || '{}') as { narrative?: string; keyDrivers?: string[] };
      if (parsed.narrative) {
        return {
          narrative: parsed.narrative,
          keyDrivers: Array.isArray(parsed.keyDrivers) ? parsed.keyDrivers.slice(0, 3) : [],
          sourceMode: 'gemini',
        };
      }
    } catch (error) {
      console.warn('Gemini forecast narrative fallback:', (error as Error).message);
    }
  }

  const multi = await runUnifiedAiCompletion({
    system:
      'Write concise executive revenue forecast commentary. Reply ONLY with valid JSON matching {"narrative":string,"keyDrivers":string[]}. Do not invent numbers.',
    prompt: `Business: ${input.businessName}\nData: ${JSON.stringify({
      totals90d: input.totals90d,
      anomalies: input.anomalies.map((a) => a.title),
    })}`,
    json: true,
    maxTokens: 500,
    temperature: 0.2,
  });
  if (multi) {
    const parsed = extractJsonObjectFromText(multi.text) as { narrative?: string; keyDrivers?: string[] } | null;
    if (parsed?.narrative) {
      return {
        narrative: String(parsed.narrative),
        keyDrivers: Array.isArray(parsed.keyDrivers) ? parsed.keyDrivers.map(String).slice(0, 3) : [],
        sourceMode: 'multi_provider',
        providerUsed: multi.providerName,
      };
    }
  }

  const fmt = (n: number) => `₹${(n / 100_000).toFixed(1)}L`;
  const spread = Math.max(0, input.totals90d.upside - input.totals90d.conservative);
  return {
    narrative: `The 90-day Base trajectory projects ${fmt(input.totals90d.base)} in cumulative revenue, with a ${fmt(spread)} sensitivity band between Conservative (${fmt(input.totals90d.conservative)}) and Upside (${fmt(input.totals90d.upside)}) depending on proposal-to-close velocity.`,
    keyDrivers: [
      `Base vs Conservative delta of ${fmt(Math.max(0, input.totals90d.base - input.totals90d.conservative))} hinges on advancing negotiation-stage deals.`,
      input.anomalies[0]
        ? `Primary downside pressure: ${input.anomalies[0].title}.`
        : 'Current deal momentum shows no critical slippage flags.',
      'Reaching Upside requires converting stalled prospects and keeping weekly outreach on target.',
    ],
    sourceMode: 'grounded_analytics',
  };
}
