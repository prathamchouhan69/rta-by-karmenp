export interface DecisionQuestionPayload {
  key: string;
  type: 'noul' | 'choice' | 'score';
  instructions: string;
  trueDescription?: string;
  falseDescription?: string;
  choiceCriteria?: Record<string, string>;
  scoreCriteria?: string[];
}

export interface DecisionAnswerItem {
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

export interface DocumentAnalysisResponse {
  model: string;
  fileName: string;
  mimeType: string;
  summary: string;
  keyPoints: string[];
  structuredFields: Array<{ label: string; value: string }>;
  risksAndFlags: string[];
  answerToQuestion: string;
}

export interface DeepResearchStatusResponse {
  interactionId: string;
  status: string;
  agent: string;
  thoughts: string[];
  searches: string[];
  reportText: string;
  error?: string;
}

export interface SmartSearchCorpusItem {
  id: string;
  title: string;
  category: string;
  text: string;
}

export interface SmartSearchMatchItem {
  id: string;
  title: string;
  category: string;
  snippet: string;
  similarity: number;
  scorePercent: number;
}

export interface WebGroundingSource {
  title: string;
  uri: string;
}

export interface MapsGroundingPlace {
  title: string;
  uri: string;
  reviewSnippets: Array<{ text: string; uri?: string }>;
}

export type ChatbotModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-neon'
  | 'gemini-4-carbon';

export type ChatbotRoleKey = 'strategist' | 'procurement' | 'finance' | 'sales';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string } & T;
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string } & T;
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data;
}

export const aiSuiteClient = {
  runDecisions(input: string, questions: DecisionQuestionPayload[]) {
    return postJson<{ model: string; answers: DecisionAnswerItem[] }>('/api/ai-suite/decisions', {
      input,
      questions,
    });
  },

  analyzeDocument(payload: {
    fileName: string;
    mimeType: string;
    dataBase64: string;
    question?: string;
  }) {
    return postJson<{ analysis: DocumentAnalysisResponse }>('/api/ai-suite/analyze-doc', payload);
  },

  startDeepResearch(prompt: string, searchOnly = false) {
    return postJson<{ research: DeepResearchStatusResponse }>('/api/ai-suite/deep-research', {
      prompt,
      searchOnly,
    });
  },

  pollDeepResearch(interactionId: string) {
    return getJson<{ research: DeepResearchStatusResponse }>(
      `/api/ai-suite/deep-research/${encodeURIComponent(interactionId)}`,
    );
  },

  runSmartSearch(payload: {
    queryText?: string;
    mediaBase64?: string;
    mediaMimeType?: string;
    corpus: SmartSearchCorpusItem[];
  }) {
    return postJson<{ model: string; matches: SmartSearchMatchItem[] }>(
      '/api/ai-suite/smart-search',
      payload,
    );
  },

  runSearchGrounding(query: string, businessContext?: string) {
    return postJson<{ model: string; text: string; sources: WebGroundingSource[] }>(
      '/api/ai-suite/search-grounding',
      { query, ...(businessContext ? { businessContext } : {}) },
    );
  },

  runMapsGrounding(query: string, coords?: { latitude: number; longitude: number }) {
    return postJson<{ model: string; text: string; places: MapsGroundingPlace[] }>(
      '/api/ai-suite/maps-grounding',
      {
        query,
        ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
      },
    );
  },

  runChat(payload: {
    model: ChatbotModelId;
    roleKey: ChatbotRoleKey;
    customSystemInstruction?: string;
    history: Array<{ role: 'user' | 'model'; text: string }>;
    message: string;
  }) {
    return postJson<{ model: ChatbotModelId; reply: string }>('/api/ai-suite/chat', payload);
  },
};
