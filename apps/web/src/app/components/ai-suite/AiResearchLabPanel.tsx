import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bot,
  FileSpreadsheet,
  Globe2,
  Languages,
  Loader2,
  LogIn,
  LogOut,
  Pin,
  Scale,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button, Chip, Panel } from '../../ui';
import { useWorkspace } from '../../workspace';
import { auth, googleSignInBasic, googleSignOut } from '../../../lib/firebase';
import {
  deleteInsightFromFirestore,
  ensureFirestoreUserProfile,
  saveInsightToFirestore,
  subscribeUserInsights,
  toggleInsightPinFirestore,
  type SavedAiInsightRecord,
  type SavedInsightKind,
} from '../../../lib/firestore-sync';
import {
  aiSuiteClient,
  type ChatbotModelId,
  type ChatbotRoleKey,
  type DecisionAnswerItem,
  type DecisionQuestionPayload,
  type DeepResearchStatusResponse,
  type DocumentAnalysisResponse,
  type SmartSearchCorpusItem,
  type SmartSearchMatchItem,
} from '../../../lib/ai-suite-client';
import { LiveTranslatePanel } from './LiveTranslatePanel';

type LabMode = 'chat' | 'decisions' | 'docs' | 'research' | 'embeddings' | 'translate';

const MODEL_OPTIONS: Array<{ id: ChatbotModelId; label: string; tier: string }> = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', tier: 'Default' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite', tier: 'Fast' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon', tier: 'Pro (Paid key)' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', tier: 'Flagship (Paid key)' },
];

const ROLE_OPTIONS: Array<{ id: ChatbotRoleKey; label: string }> = [
  { id: 'strategist', label: 'Chief Business Strategist' },
  { id: 'procurement', label: 'EPC Procurement Advisor' },
  { id: 'finance', label: 'CFO & Working Capital' },
  { id: 'sales', label: 'Enterprise B2B Sales Coach' },
];

interface DecisionPreset {
  id: string;
  label: string;
  sampleInput: string;
  questions: DecisionQuestionPayload[];
}

const DECISION_PRESETS: DecisionPreset[] = [
  {
    id: 'supplier-bid',
    label: 'Supplier Bid Triage',
    sampleInput:
      'Quotation #QT-418 from Shree Balaji Steels, Indore: 25 MT 16mm Fe500D TMT bars @ Rs 56,400/MT + 18% GST, freight Rs 28,000 extra, 50% advance required before dispatch, delivery in 9 working days, BIS ISI test certificate available on request, 2-day quote validity.',
    questions: [
      {
        key: 'escalation_required',
        type: 'noul',
        instructions: 'Does this supplier quotation require senior management approval before issuing a PO?',
        trueDescription: 'High advance payment, short validity, or total value above ₹10 lakh requiring approval.',
        falseDescription: 'Standard credit terms and low-value routine procurement.',
      },
      {
        key: 'risk_category',
        type: 'choice',
        instructions: 'What is the primary commercial risk in this bid?',
        choiceCriteria: {
          payment_terms: 'High upfront advance payment or cashflow exposure',
          delivery_lead: 'Lead time or logistics delay risk',
          compliance_docs: 'Missing GST, BIS, or quality certification proof',
          low_risk: 'Terms are balanced and commercially standard',
        },
      },
      {
        key: 'bid_readiness',
        type: 'score',
        instructions: 'Rate how ready this quotation is for immediate PO award.',
        scoreCriteria: [
          '1 - Incomplete or uncompetitive; reject or re-quote',
          '2 - Needs negotiation on advance/freight before approval',
          '3 - Strong bid with minor clarification needed',
          '4 - Ready for immediate PO release',
        ],
      },
    ],
  },
  {
    id: 'deal-risk',
    label: 'Enterprise Deal Risk',
    sampleInput:
      'Client: Dilip Buildcon Bhopal highway package. ₹42.5L retention release invoice pending 38 days after milestone sign-off. Site engineer confirmed physical inspection completed, accounts team awaiting final measurement book counter-signature from regional office.',
    questions: [
      {
        key: 'urgent_followup',
        type: 'noul',
        instructions: 'Does this receivable require immediate executive intervention today?',
        trueDescription: 'Overdue >30 days with high cashflow value and clear sign-off bottleneck.',
        falseDescription: 'Within standard billing cycle and progressing normally.',
      },
      {
        key: 'next_action',
        type: 'choice',
        instructions: 'Select the best immediate action for the account owner.',
        choiceCriteria: {
          escalate_regional: 'Escalate measurement book counter-signature with regional director',
          send_reminder: 'Send polite payment reminder to accounts payable',
          hold_work: 'Pause further dispatch until retention clears',
          monitor: 'Continue routine weekly follow-up',
        },
      },
      {
        key: 'collection_health',
        type: 'score',
        instructions: 'Score the likelihood of full collection within 14 days if followed up today.',
        scoreCriteria: [
          'Low (<35%)',
          'Moderate (35–65%)',
          'High (65–85%)',
          'Very High (>85%)',
        ],
      },
    ],
  },
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function inferMimeType(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lower.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (lower.endsWith('.pptx')) return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  if (lower.endsWith('.csv')) return 'text/csv';
  return 'text/plain';
}

export const AiResearchLabPanel: React.FC<{
  notify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ notify }) => {
  const { snapshot } = useWorkspace();

  const [mode, setMode] = useState<LabMode>('chat');

  // Firebase Auth & Firestore Saved Insights
  const [fbUser, setFbUser] = useState<User | null>(() => auth.currentUser);
  const [authBusy, setAuthBusy] = useState(false);
  const [savedInsights, setSavedInsights] = useState<SavedAiInsightRecord[]>([]);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFbUser(u);
      if (u) {
        void ensureFirestoreUserProfile().catch(() => {});
      } else {
        setSavedInsights([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!fbUser?.uid) return;
    const unsub = subscribeUserInsights(
      fbUser.uid,
      (rows) => setSavedInsights(rows),
      (err) => {
        console.warn('Firestore insights listener:', err.message);
      },
    );
    return () => unsub();
  }, [fbUser?.uid]);

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    try {
      const user = await googleSignInBasic();
      await ensureFirestoreUserProfile();
      notify(`Signed in to Firebase as ${user.displayName || user.email}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Google sign-in cancelled or failed.', 'warning');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleLogout = async () => {
    setAuthBusy(true);
    try {
      await googleSignOut();
      notify('Signed out of Firebase Auth.', 'info');
    } finally {
      setAuthBusy(false);
    }
  };

  const saveOutput = async (kind: SavedInsightKind, title: string, summary: string, model: string) => {
    try {
      await saveInsightToFirestore({ kind, title, summary, model });
      notify('Saved to your private Firestore insights vault.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save to Firestore.', 'warning');
    }
  };

  // 1. Multi-Turn Chatbot State
  const [chatModel, setChatModel] = useState<ChatbotModelId>('gemini-4-hydrogen');
  const [chatRole, setChatRole] = useState<ChatbotRoleKey>('strategist');
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'model'; text: string; model?: string }>>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [chatHistory, chatLoading]);

  const submitChat = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const message = chatInput.trim();
    if (!message || chatLoading) return;
    setChatError(null);
    setChatInput('');
    const nextHistory = [...chatHistory, { role: 'user' as const, text: message }];
    setChatHistory(nextHistory);
    setChatLoading(true);
    try {
      const res = await aiSuiteClient.runChat({
        model: chatModel,
        roleKey: chatRole,
        history: chatHistory.map((h) => ({ role: h.role, text: h.text })),
        message,
      });
      setChatHistory([...nextHistory, { role: 'model', text: res.reply, model: res.model }]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Chat request failed.';
      setChatError(msg);
      setChatHistory(chatHistory);
      setChatInput(message);
    } finally {
      setChatLoading(false);
    }
  };

  // 2. Decisions API State (gemini-decision-1)
  const [presetId, setPresetId] = useState(DECISION_PRESETS[0].id);
  const activePreset = useMemo(
    () => DECISION_PRESETS.find((p) => p.id === presetId) ?? DECISION_PRESETS[0],
    [presetId],
  );
  const [decisionText, setDecisionText] = useState(DECISION_PRESETS[0].sampleInput);
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionAnswers, setDecisionAnswers] = useState<DecisionAnswerItem[]>([]);

  const handleRunDecisions = async () => {
    if (!decisionText.trim() || decisionLoading) return;
    setDecisionLoading(true);
    setDecisionError(null);
    try {
      const res = await aiSuiteClient.runDecisions(decisionText, activePreset.questions);
      setDecisionAnswers(res.answers);
      notify(`Scored ${res.answers.length} calibrated decisions via gemini-decision-1.`, 'success');
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'Decision evaluation failed.');
      setDecisionAnswers([]);
    } finally {
      setDecisionLoading(false);
    }
  };

  // 3. Analyze Docs & Files State (.pdf, .docx, .xlsx, .pptx)
  const [selectedDocFile, setSelectedDocFile] = useState<File | null>(null);
  const [docQuestion, setDocQuestion] = useState('');
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docResult, setDocResult] = useState<DocumentAnalysisResponse | null>(null);

  const handleAnalyzeDoc = async () => {
    if (!selectedDocFile || docLoading) return;
    setDocLoading(true);
    setDocError(null);
    try {
      const dataBase64 = await fileToBase64(selectedDocFile);
      const mimeType = inferMimeType(selectedDocFile);
      const res = await aiSuiteClient.analyzeDocument({
        fileName: selectedDocFile.name,
        mimeType,
        dataBase64,
        ...(docQuestion.trim() ? { question: docQuestion.trim() } : {}),
      });
      setDocResult(res.analysis);
      notify(`Analyzed "${selectedDocFile.name}" via gemini-4-hydrogen.`, 'success');
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Document analysis failed.');
    } finally {
      setDocLoading(false);
    }
  };

  // 4. Deep Research State (deep-research-preview-04-2026)
  const [researchPrompt, setResearchPrompt] = useState(
    'Compare 2026 Indian infrastructure steel & bitumen procurement trends, NHAI working-capital cycles, and supplier risk mitigation for EPC contractors in Madhya Pradesh.',
  );
  const [researchSearchOnly, setResearchSearchOnly] = useState(false);
  const [researchState, setResearchState] = useState<DeepResearchStatusResponse | null>(null);
  const [researchBusy, setResearchBusy] = useState(false);
  const [researchError, setResearchError] = useState<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
      }
    };
  }, []);

  const schedulePoll = (interactionId: string) => {
    if (pollTimerRef.current !== null) window.clearTimeout(pollTimerRef.current);
    pollTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await aiSuiteClient.pollDeepResearch(interactionId);
        setResearchState(res.research);
        if (res.research.status === 'completed') {
          setResearchBusy(false);
          notify('Deep Research report completed.', 'success');
        } else if (res.research.status === 'failed' || res.research.status === 'cancelled') {
          setResearchBusy(false);
          setResearchError(res.research.error || `Research ${res.research.status}.`);
        } else {
          schedulePoll(interactionId);
        }
      } catch (err) {
        setResearchBusy(false);
        setResearchError(err instanceof Error ? err.message : 'Polling failed.');
      }
    }, 5000);
  };

  const handleStartDeepResearch = async () => {
    if (!researchPrompt.trim() || researchBusy) return;
    setResearchBusy(true);
    setResearchError(null);
    setResearchState(null);
    try {
      const res = await aiSuiteClient.startDeepResearch(researchPrompt.trim(), researchSearchOnly);
      setResearchState(res.research);
      if (res.research.status !== 'completed' && res.research.interactionId) {
        schedulePoll(res.research.interactionId);
      } else {
        setResearchBusy(false);
      }
    } catch (err) {
      setResearchBusy(false);
      setResearchError(err instanceof Error ? err.message : 'Deep Research could not start.');
    }
  };

  // 5. Smart Search & Match State (gemini-embedding-2)
  const workspaceCorpus: SmartSearchCorpusItem[] = useMemo(() => {
    const items: SmartSearchCorpusItem[] = [];
    for (const inv of snapshot.invoices.slice(0, 12)) {
      items.push({
        id: `inv-${inv.id}`,
        title: `${inv.customer} · ${inv.number}`,
        category: 'Invoice',
        text: `Amount ${inv.amount} · Balance ${inv.balance} · Status: ${inv.status} · Risk: ${inv.risk} · Project: ${inv.project}`,
      });
    }
    for (const p of snapshot.projects.slice(0, 10)) {
      items.push({
        id: `proj-${p.id}`,
        title: p.name,
        category: 'Project',
        text: `Client: ${p.client} · Status: ${p.status} · Progress: ${p.progress}% · Lead: ${p.lead} · Location: ${p.location}`,
      });
    }
    for (const g of snapshot.gates.slice(0, 10)) {
      items.push({
        id: `gate-${g.id}`,
        title: g.title,
        category: 'Approval Gate',
        text: `Authority: ${g.authority} · Owner: ${g.owner} · Ref: ${g.reference} · Due: ${g.due}`,
      });
    }
    for (const m of snapshot.materials.slice(0, 8)) {
      items.push({
        id: `mat-${m.id}`,
        title: m.name,
        category: 'Material',
        text: `Location: ${m.location} · Stock: ${m.stock} ${m.unit} · Grade: ${m.grade} · Rate: ${m.rate}`,
      });
    }
    return items.slice(0, 36);
  }, [snapshot]);

  const [embedQuery, setEmbedQuery] = useState('retention payment delay or urgent gate approval');
  const [embedMediaFile, setEmbedMediaFile] = useState<File | null>(null);
  const [embedLoading, setEmbedLoading] = useState(false);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [embedMatches, setEmbedMatches] = useState<SmartSearchMatchItem[]>([]);

  const handleSmartSearch = async () => {
    if ((!embedQuery.trim() && !embedMediaFile) || embedLoading) return;
    if (workspaceCorpus.length === 0) {
      setEmbedError('No workspace records loaded to match against.');
      return;
    }
    setEmbedLoading(true);
    setEmbedError(null);
    try {
      const mediaPayload = embedMediaFile
        ? {
            mediaBase64: await fileToBase64(embedMediaFile),
            mediaMimeType: embedMediaFile.type || 'image/jpeg',
          }
        : {};
      const res = await aiSuiteClient.runSmartSearch({
        ...(embedQuery.trim() ? { queryText: embedQuery.trim() } : {}),
        ...mediaPayload,
        corpus: workspaceCorpus,
      });
      setEmbedMatches(res.matches.slice(0, 10));
      notify(`Ranked ${res.matches.length} workspace items using gemini-embedding-2.`, 'success');
    } catch (err) {
      setEmbedError(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      setEmbedLoading(false);
    }
  };

  const modeTabs: Array<{ id: LabMode; label: string; icon: React.ReactNode }> = [
    { id: 'chat', label: 'Gemini Chat', icon: <Bot size={13} /> },
    { id: 'decisions', label: 'Sort, Score & Decide', icon: <Scale size={13} /> },
    { id: 'docs', label: 'Analyze Docs & Files', icon: <FileSpreadsheet size={13} /> },
    { id: 'research', label: 'Deep Research', icon: <Globe2 size={13} /> },
    { id: 'embeddings', label: 'Smart Search & Match', icon: <Search size={13} /> },
    { id: 'translate', label: 'Live Translation', icon: <Languages size={13} /> },
  ];

  return (
    <div className="space-y-4">
      {/* Firebase Auth + Firestore Saved Insights Bar */}
      <Panel className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Chip tone={fbUser ? 'cyan' : 'amber'}>
            {fbUser ? 'Firebase Auth Active' : 'Firestore Sync Optional'}
          </Chip>
          <span className="text-[11.5px] text-[var(--k-t2)]">
            {fbUser
              ? `Signed in as ${fbUser.displayName || fbUser.email} · ${savedInsights.length} saved insights in Firestore`
              : 'Sign in with Google to persist AI decisions, summaries, and research to your private Firestore vault.'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {fbUser ? (
            <>
              <Button size="sm" onClick={() => setShowSavedDrawer((v) => !v)}>
                {showSavedDrawer ? 'Hide Vault' : `Saved Vault (${savedInsights.length})`}
              </Button>
              <Button size="sm" onClick={() => void handleGoogleLogout()} disabled={authBusy}>
                <LogOut size={12} /> Sign Out
              </Button>
            </>
          ) : (
            <Button size="sm" variant="primary" onClick={() => void handleGoogleLogin()} disabled={authBusy}>
              <LogIn size={12} /> {authBusy ? 'Signing in…' : 'Sign in with Google'}
            </Button>
          )}
        </div>
      </Panel>

      {showSavedDrawer && fbUser ? (
        <Panel className="space-y-2.5 p-4">
          <div className="flex items-center justify-between">
            <h4 className="text-[12.5px] font-bold text-[var(--k-t1)]">Private Firestore Insights Vault</h4>
            <span className="text-[10.5px] text-[var(--k-t3)]">Scoped strictly to UID {fbUser.uid.slice(0, 8)}…</span>
          </div>
          {savedInsights.length === 0 ? (
            <p className="text-[11.5px] text-[var(--k-t3)]">
              No saved insights yet. Click “Save to Firestore” inside any AI tool below.
            </p>
          ) : (
            <div className="grid gap-2 md:grid-cols-2">
              {savedInsights.map((row) => (
                <div
                  key={row.id}
                  className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[11.5px]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[var(--k-t1)]">{row.title}</div>
                      <div className="text-[10px] text-[var(--k-t3)]">
                        {row.kind} · {row.model}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Toggle pin"
                        onClick={() => void toggleInsightPinFirestore(row.id, !row.pinned)}
                        className={`rounded p-1 hover:bg-[var(--k-panel-solid)] ${
                          row.pinned ? 'text-[var(--k-cyan)]' : 'text-[var(--k-t3)]'
                        }`}
                      >
                        <Pin size={12} />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete insight"
                        onClick={() => void deleteInsightFromFirestore(row.id)}
                        className="rounded p-1 text-[var(--k-t3)] hover:text-[var(--k-rose)]"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-[11px] text-[var(--k-t2)]">
                    {row.summary}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Panel>
      ) : null}

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center gap-1.5">
        {modeTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMode(tab.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === tab.id
                ? 'border-[var(--k-cyan)]/50 bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* 1. Multi-Turn Gemini Chatbot */}
      {mode === 'chat' ? (
        <Panel className="flex min-h-[540px] flex-col overflow-hidden !p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--k-line)] px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-[var(--k-cyan)]" />
              <span className="text-[13px] font-bold text-[var(--k-t1)]">Multi-Turn Gemini Assistant</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Assistant role"
                value={chatRole}
                onChange={(e) => setChatRole(e.target.value as ChatbotRoleKey)}
                className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1.5 text-[11.5px] text-[var(--k-t1)]"
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Gemini model"
                value={chatModel}
                onChange={(e) => setChatModel(e.target.value as ChatbotModelId)}
                className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1.5 text-[11.5px] text-[var(--k-t1)]"
              >
                {MODEL_OPTIONS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} · {m.tier}
                  </option>
                ))}
              </select>
              {chatHistory.length > 0 ? (
                <Button size="sm" onClick={() => setChatHistory([])}>
                  Clear
                </Button>
              ) : null}
            </div>
          </div>

          <div ref={chatScrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
            {chatHistory.length === 0 ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
                <Bot size={26} className="mb-2 text-[var(--k-cyan)] opacity-75" />
                <p className="max-w-md text-[12px] text-[var(--k-t2)]">
                  Start a multi-turn conversation with your chosen specialist persona and Gemini model. Full conversation context is preserved across turns.
                </p>
              </div>
            ) : (
              chatHistory.map((turn, idx) => (
                <div
                  key={`${turn.role}-${idx}`}
                  className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl border px-3.5 py-2.5 text-[12px] leading-relaxed ${
                      turn.role === 'user'
                        ? 'border-[var(--k-cyan)]/30 bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                        : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t1)]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-3 text-[11px] uppercase tracking-[0.1em] text-[var(--k-t3)]">
                      <span>{turn.role === 'user' ? 'You' : turn.model || chatModel}</span>
                      {turn.role === 'model' && fbUser ? (
                        <button
                          type="button"
                          onClick={() =>
                            void saveOutput(
                              'chat',
                              `Chat (${chatRole})`,
                              turn.text,
                              turn.model || chatModel,
                            )
                          }
                          className="font-semibold text-[var(--k-cyan)] hover:underline"
                        >
                          Save to Firestore
                        </button>
                      ) : null}
                    </div>
                    <p className="whitespace-pre-wrap">{turn.text}</p>
                  </div>
                </div>
              ))
            )}
            {chatLoading ? (
              <div className="flex items-center gap-2 text-[11.5px] text-[var(--k-t3)]">
                <Loader2 size={14} className="animate-spin text-[var(--k-cyan)]" /> Thinking with {chatModel}…
              </div>
            ) : null}
            {chatError ? (
              <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose)]/10 px-3.5 py-2.5 text-[11.5px] text-[var(--k-t1)]">
                {chatError}
              </div>
            ) : null}
          </div>

          <form onSubmit={(e) => void submitChat(e)} className="flex items-center gap-2 border-t border-[var(--k-line)] p-3">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask a strategic, procurement, financial, or sales question…"
              className="flex-1 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5 text-[12px] text-[var(--k-t1)] placeholder:text-[var(--k-t3)] focus:border-[var(--k-cyan)] focus:outline-none"
            />
            <Button type="submit" variant="primary" disabled={chatLoading || !chatInput.trim()}>
              <Send size={13} /> Send
            </Button>
          </form>
        </Panel>
      ) : null}

      {/* 2. Sort, Score & Decide (gemini-decision-1) */}
      {mode === 'decisions' ? (
        <Panel className="space-y-4 p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-bold text-[var(--k-t1)]">Sort, Score &amp; Decide</h3>
              <p className="text-[11.5px] text-[var(--k-t3)]">
                Calibrated yes/no probabilities, categorical routing, and rubric scoring via <code>gemini-decision-1</code> (Decisions API).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {DECISION_PRESETS.map((p) => (
                <Button
                  key={p.id}
                  size="sm"
                  variant={presetId === p.id ? 'primary' : 'default'}
                  onClick={() => {
                    setPresetId(p.id);
                    setDecisionText(p.sampleInput);
                    setDecisionAnswers([]);
                    setDecisionError(null);
                  }}
                >
                  {p.label}
                </Button>
              ))}
            </div>
          </div>

          <textarea
            rows={4}
            value={decisionText}
            onChange={(e) => setDecisionText(e.target.value)}
            placeholder="Paste a supplier quote, customer ticket, contract excerpt, or deal update to evaluate…"
            className="w-full rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[12px] text-[var(--k-t1)] focus:border-[var(--k-cyan)] focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--k-t3)]">
              Evaluates {activePreset.questions.length} batched rubric questions in one API call.
            </span>
            <div className="flex items-center gap-2">
              {fbUser && decisionAnswers.length > 0 ? (
                <Button
                  size="sm"
                  onClick={() =>
                    void saveOutput(
                      'decision',
                      `Decision: ${activePreset.label}`,
                      decisionAnswers
                        .map((a) =>
                          a.type === 'noul'
                            ? `${a.key}: ${Math.round((a.noul ?? 0) * 100)}% (conf ${Math.round(a.confidence * 100)}%)`
                            : a.type === 'choice'
                              ? `${a.key}: ${a.choice} (conf ${Math.round(a.confidence * 100)}%)`
                              : `${a.key}: score ${a.score?.toFixed(2)} (${a.topLevelLabel || ''})`,
                        )
                        .join('\n'),
                      'gemini-decision-1',
                    )
                  }
                >
                  Save to Firestore
                </Button>
              ) : null}
              <Button variant="primary" onClick={() => void handleRunDecisions()} disabled={decisionLoading}>
                {decisionLoading ? <Loader2 size={13} className="animate-spin" /> : <Scale size={13} />}
                Evaluate with gemini-decision-1
              </Button>
            </div>
          </div>

          {decisionError ? (
            <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose)]/10 px-3.5 py-2.5 text-[11.5px] text-[var(--k-t1)]">
              {decisionError}
            </div>
          ) : null}

          {decisionAnswers.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-3">
              {decisionAnswers.map((ans) => (
                <div
                  key={ans.key}
                  className="space-y-2.5 rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[var(--k-cyan)]">
                      {ans.key.replace(/_/g, ' ')}
                    </span>
                    <Chip tone="violet">Conf {Math.round(ans.confidence * 100)}%</Chip>
                  </div>
                  <p className="text-[11px] text-[var(--k-t3)]">{ans.instructions}</p>

                  {ans.type === 'noul' && typeof ans.noul === 'number' ? (
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between">
                        <span className="text-[18px] font-bold text-[var(--k-t1)]">
                          {Math.round(ans.noul * 100)}%
                        </span>
                        <span className="text-[11px] font-semibold text-[var(--k-t2)]">
                          {ans.noul >= 0.5 ? 'Likely YES' : 'Likely NO'}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--k-panel-solid)]">
                        <div
                          className="h-full rounded-full bg-[var(--k-cyan)]"
                          style={{ width: `${Math.round(ans.noul * 100)}%` }}
                        />
                      </div>
                    </div>
                  ) : null}

                  {ans.type === 'choice' ? (
                    <div className="space-y-1.5">
                      <div className="text-[14px] font-bold text-[var(--k-t1)]">
                        {ans.choice?.replace(/_/g, ' ')}
                      </div>
                      {ans.probabilities
                        ? Object.entries(ans.probabilities)
                            .sort(([, a], [, b]) => b - a)
                            .map(([k, prob]) => (
                              <div key={k} className="space-y-0.5 text-[10.5px]">
                                <div className="flex justify-between text-[var(--k-t2)]">
                                  <span>{k.replace(/_/g, ' ')}</span>
                                  <span>{Math.round(prob * 100)}%</span>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--k-panel-solid)]">
                                  <div
                                    className="h-full rounded-full bg-[var(--k-violet)]"
                                    style={{ width: `${Math.round(prob * 100)}%` }}
                                  />
                                </div>
                              </div>
                            ))
                        : null}
                    </div>
                  ) : null}

                  {ans.type === 'score' && typeof ans.score === 'number' ? (
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between">
                        <span className="text-[18px] font-bold text-[var(--k-t1)]">
                          {ans.score.toFixed(2)}
                        </span>
                        <span className="text-[11px] text-[var(--k-t2)]">
                          {Math.round((ans.normalizedScore ?? 0) * 100)}% scale
                        </span>
                      </div>
                      {ans.topLevelLabel ? (
                        <p className="text-[11px] font-medium text-[var(--k-cyan)]">{ans.topLevelLabel}</p>
                      ) : null}
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--k-panel-solid)]">
                        <div
                          className="h-full rounded-full bg-[var(--k-amber)]"
                          style={{ width: `${Math.round((ans.normalizedScore ?? 0) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </Panel>
      ) : null}

      {/* 3. Analyze Docs & Files (.pdf, .docx, .xlsx, .pptx) */}
      {mode === 'docs' ? (
        <Panel className="space-y-4 p-4 md:p-5">
          <div>
            <h3 className="text-[14px] font-bold text-[var(--k-t1)]">Analyze Docs &amp; Office Files</h3>
            <p className="text-[11.5px] text-[var(--k-t3)]">
              Upload PDFs (<code>.pdf</code>), Word docs (<code>.docx</code>), Excel workbooks (<code>.xlsx</code>), PowerPoint decks (<code>.pptx</code>), or CSVs for grounded extraction with <code>gemini-4-hydrogen</code>.
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--k-line-strong)] bg-[var(--k-inset)] p-5 text-center transition-colors hover:border-[var(--k-cyan)]/50">
              <Upload size={20} className="mb-1.5 text-[var(--k-cyan)]" />
              <span className="text-[12px] font-semibold text-[var(--k-t1)]">
                {selectedDocFile ? selectedDocFile.name : 'Choose PDF, DOCX, XLSX, PPTX, or CSV'}
              </span>
              <span className="mt-0.5 text-[10.5px] text-[var(--k-t3)]">
                {selectedDocFile
                  ? `${(selectedDocFile.size / 1024).toFixed(1)} KB`
                  : 'Processed securely on server via Gemini inlineData'}
              </span>
              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setSelectedDocFile(file);
                  setDocError(null);
                }}
                className="hidden"
              />
            </label>

            <div className="flex flex-col justify-between gap-2">
              <textarea
                rows={3}
                value={docQuestion}
                onChange={(e) => setDocQuestion(e.target.value)}
                placeholder="Optional: Ask a specific question (e.g., Extract payment milestones, GST breakdown, penalty clauses)…"
                className="w-full flex-1 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[12px] text-[var(--k-t1)] focus:border-[var(--k-cyan)] focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                {fbUser && docResult ? (
                  <Button
                    size="sm"
                    onClick={() =>
                      void saveOutput('document', `Doc: ${docResult.fileName}`, docResult.summary, docResult.model)
                    }
                  >
                    Save to Firestore
                  </Button>
                ) : null}
                <Button
                  variant="primary"
                  onClick={() => void handleAnalyzeDoc()}
                  disabled={!selectedDocFile || docLoading}
                >
                  {docLoading ? <Loader2 size={13} className="animate-spin" /> : <FileSpreadsheet size={13} />}
                  Analyze Document
                </Button>
              </div>
            </div>
          </div>

          {docError ? (
            <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose)]/10 px-3.5 py-2.5 text-[11.5px] text-[var(--k-t1)]">
              {docError}
            </div>
          ) : null}

          {docResult ? (
            <div className="space-y-4 rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[13px] font-bold text-[var(--k-t1)]">{docResult.fileName}</div>
                <Chip tone="cyan">{docResult.model}</Chip>
              </div>
              <p className="text-[12px] leading-relaxed text-[var(--k-t1)]">{docResult.summary}</p>
              {docResult.answerToQuestion && docResult.answerToQuestion !== docResult.summary ? (
                <div className="rounded-xl border border-[var(--k-cyan)]/30 bg-[var(--k-cyan-soft)] p-3 text-[12px]">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--k-cyan)]">
                    Direct Answer
                  </div>
                  <p>{docResult.answerToQuestion}</p>
                </div>
              ) : null}
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--k-t2)]">
                    Key Takeaways
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-[11.5px] text-[var(--k-t2)]">
                    {docResult.keyPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--k-t2)]">
                    Risks &amp; Action Flags
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-[11.5px] text-[var(--k-amber)]">
                    {docResult.risksAndFlags.length > 0 ? (
                      docResult.risksAndFlags.map((r, i) => <li key={i}>{r}</li>)
                    ) : (
                      <li className="text-[var(--k-t3)]">No major risk flags detected.</li>
                    )}
                  </ul>
                </div>
              </div>
              {docResult.structuredFields.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-[var(--k-line)]">
                  <table className="w-full text-left text-[11.5px]">
                    <thead className="bg-[var(--k-panel-solid)] text-[10px] uppercase tracking-[0.1em] text-[var(--k-t3)]">
                      <tr>
                        <th className="px-3 py-2">Extracted Field</th>
                        <th className="px-3 py-2">Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--k-line)]">
                      {docResult.structuredFields.map((f, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2 font-semibold text-[var(--k-t1)]">{f.label}</td>
                          <td className="px-3 py-2 text-[var(--k-t2)]">{f.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ) : null}
        </Panel>
      ) : null}

      {/* 4. Deep Research (deep-research-preview-04-2026) */}
      {mode === 'research' ? (
        <Panel className="space-y-4 p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-bold text-[var(--k-t1)]">Autonomous Deep Research</h3>
              <p className="text-[11.5px] text-[var(--k-t3)]">
                Multi-step background web synthesis powered by <code>deep-research-preview-04-2026</code> (Interactions API).
              </p>
            </div>
            <Chip tone="amber">Paid API Key Required</Chip>
          </div>

          <textarea
            rows={3}
            value={researchPrompt}
            onChange={(e) => setResearchPrompt(e.target.value)}
            placeholder="Enter a deep market, competitive, policy, or supplier research brief…"
            className="w-full rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[12px] text-[var(--k-t1)] focus:border-[var(--k-cyan)] focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-[11.5px] text-[var(--k-t2)]">
              <input
                type="checkbox"
                checked={researchSearchOnly}
                onChange={(e) => setResearchSearchOnly(e.target.checked)}
              />
              Restrict to Google Search snippets only (faster, no deep page scraping)
            </label>
            <div className="flex items-center gap-2">
              {fbUser && researchState?.reportText ? (
                <Button
                  size="sm"
                  onClick={() =>
                    void saveOutput(
                      'research',
                      `Deep Research: ${researchPrompt.slice(0, 80)}`,
                      researchState.reportText,
                      'deep-research-preview-04-2026',
                    )
                  }
                >
                  Save to Firestore
                </Button>
              ) : null}
              <Button variant="primary" onClick={() => void handleStartDeepResearch()} disabled={researchBusy}>
                {researchBusy ? <Loader2 size={13} className="animate-spin" /> : <Globe2 size={13} />}
                {researchBusy ? 'Researching…' : 'Start Deep Research'}
              </Button>
            </div>
          </div>

          {researchError ? (
            <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose)]/10 px-3.5 py-2.5 text-[11.5px] text-[var(--k-t1)]">
              {researchError}
            </div>
          ) : null}

          {researchState ? (
            <div className="space-y-3 rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--k-t2)]">
                  Interaction ID: <code>{researchState.interactionId}</code>
                </span>
                <Chip tone={researchState.status === 'completed' ? 'cyan' : 'violet'}>
                  {researchState.status}
                </Chip>
              </div>
              {researchState.searches.length > 0 ? (
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--k-t3)]">
                    Search Queries Executed
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {researchState.searches.map((q) => (
                      <span
                        key={q}
                        className="rounded-lg border border-[var(--k-line)] bg-[var(--k-panel-solid)] px-2 py-0.5 text-[10.5px] text-[var(--k-t2)]"
                      >
                        {q}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
              {researchState.thoughts.length > 0 ? (
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--k-t3)]">
                    Agent Progress
                  </div>
                  <div className="space-y-1 text-[11px] text-[var(--k-t2)]">
                    {researchState.thoughts.map((t, i) => (
                      <p key={i}>• {t}</p>
                    ))}
                  </div>
                </div>
              ) : null}
              {researchState.reportText ? (
                <div className="max-h-[420px] overflow-y-auto rounded-xl border border-[var(--k-line)] bg-[var(--k-panel-solid)] p-4 text-[12px] leading-relaxed whitespace-pre-wrap text-[var(--k-t1)]">
                  {researchState.reportText}
                </div>
              ) : null}
            </div>
          ) : null}
        </Panel>
      ) : null}

      {/* 5. Smart Search & Match (gemini-embedding-2) */}
      {mode === 'embeddings' ? (
        <Panel className="space-y-4 p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-bold text-[var(--k-t1)]">Smart Semantic Search &amp; Match</h3>
              <p className="text-[11.5px] text-[var(--k-t3)]">
                Multimodal vector matching across {workspaceCorpus.length} live workspace invoices, projects, gates, and materials via <code>gemini-embedding-2</code>.
              </p>
            </div>
            <Chip tone="cyan">Cosine Similarity</Chip>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-[1fr_auto_auto]">
            <input
              type="text"
              value={embedQuery}
              onChange={(e) => setEmbedQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSmartSearch();
                }
              }}
              placeholder="Describe what you're looking for semantically…"
              className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5 text-[12px] text-[var(--k-t1)] focus:border-[var(--k-cyan)] focus:outline-none"
            />
            <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[11.5px] text-[var(--k-t2)] hover:border-[var(--k-cyan)]/40">
              <Upload size={13} />
              <span>{embedMediaFile ? embedMediaFile.name.slice(0, 16) : '+ Image/Audio'}</span>
              <input
                type="file"
                accept="image/*,audio/*"
                onChange={(e) => setEmbedMediaFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>
            <Button variant="primary" onClick={() => void handleSmartSearch()} disabled={embedLoading}>
              {embedLoading ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
              Rank Matches
            </Button>
          </div>

          {embedError ? (
            <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose)]/10 px-3.5 py-2.5 text-[11.5px] text-[var(--k-t1)]">
              {embedError}
            </div>
          ) : null}

          {embedMatches.length > 0 ? (
            <div className="space-y-2">
              {embedMatches.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col gap-1.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Chip tone="violet">{m.category}</Chip>
                      <span className="truncate text-[12.5px] font-semibold text-[var(--k-t1)]">{m.title}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--k-t3)]">{m.snippet}</p>
                  </div>
                  <div className="w-36 shrink-0 space-y-1">
                    <div className="flex justify-between text-[10.5px] font-semibold text-[var(--k-cyan)]">
                      <span>Match</span>
                      <span>{m.scorePercent}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[var(--k-panel-solid)]">
                      <div
                        className="h-full rounded-full bg-[var(--k-cyan)]"
                        style={{ width: `${m.scorePercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </Panel>
      ) : null}

      {/* 6. Live Speech-to-Speech Translation */}
      {mode === 'translate' ? (
        <LiveTranslatePanel
          canSave={Boolean(fbUser)}
          onSaveTranscript={async (title, summary) => {
            await saveOutput('translation', title, summary, 'gemini-4-live-translate');
          }}
        />
      ) : null}
    </div>
  );
};
