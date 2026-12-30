import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUp,
  Check,
  Eraser,
  Languages,
  MessageSquareText,
  Mic,
  MicOff,
  Paperclip,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { getFirebaseIdToken } from '../../../lib/firebase';
import { cx } from '../../format';
import { Button, Chip, Panel } from '../../ui';
import { FluxPowerDrawer, type PowerTab } from './FluxPowerDrawer';

type AssistantLanguage = 'auto' | 'en' | 'hi';

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language: AssistantLanguage;
  provider?: string;
  providerName?: string;
  model?: string;
  fallbackUsed?: boolean;
  createdAt: string;
}

interface QuotaStatus {
  dateKey: string;
  resetAt: string;
  userUsed: number;
  userLimit: number;
  userRemaining: number | null;
  globalUsed: number;
  globalLimit: number;
  globalRemaining: number;
  ownerBypass: boolean;
  maxInputTokens: number;
  maxOutputTokens: number;
  configuredProviders: number;
}

interface SlashCommandItem {
  command: string;
  label: string;
  prompt: string;
  language: AssistantLanguage;
}

interface InlineActionPreview {
  id: string;
  approvalToken: string;
  targetSystem: 'karm' | 'zoho';
  operation: 'create' | 'edit' | 'delete';
  resourceKind: string;
  summary: string;
  status: 'preview' | 'executed' | 'undone' | 'cancelled';
}

interface AttachmentPayload {
  name: string;
  kind: 'csv' | 'txt' | 'md' | 'json';
  content: string;
}

interface FreeAssistantPanelProps {
  notify?: (message: string, tone?: 'info' | 'warning' | 'success') => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

const STARTERS: Record<'en' | 'hi', Array<{ label: string; prompt: string }>> = {
  en: [
    { label: 'Draft quotation message', prompt: 'Draft a polite WhatsApp quotation follow-up message for steel supply delivery next week.' },
    { label: 'Explain clearly', prompt: 'Explain the difference between a purchase order and a proforma invoice in simple terms.' },
    { label: 'Help with code', prompt: 'Write a clean TypeScript function to format Indian numbers with lakh/crore commas.' },
    { label: 'Create a task', prompt: '/task Follow up on overdue GST invoice tomorrow morning' },
  ],
  hi: [
    { label: 'कोटेशन संदेश लिखें', prompt: 'अगले सप्ताह स्टील सप्लाई डिलीवरी के लिए एक विनम्र व्हाट्सएप कोटेशन फॉलो-अप संदेश लिखें।' },
    { label: 'सरल व्याख्या', prompt: 'परचेज़ ऑर्डर और प्रोफॉर्मा इनवॉइस के बीच का अंतर सरल हिंदी में समझाएं।' },
    { label: 'कोड मदद', prompt: 'भारतीय संख्याओं (लाख/करोड़ अल्पविराम) को फॉर्मेट करने के लिए एक TypeScript फ़ंक्शन लिखें।' },
    { label: 'नया कार्य जोड़ें', prompt: '/task कल सुबह बकाया भुगतान का फॉलो-अप करें' },
  ],
};

function formatIstResetTime(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        day: 'numeric',
        month: 'short',
      }).format(new Date(iso)) + ' IST'
    );
  } catch {
    return 'midnight IST';
  }
}

async function assistantHeaders(hasJson = false): Promise<Headers> {
  const token = await getFirebaseIdToken();
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (hasJson) headers.set('Content-Type', 'application/json');
  headers.set('X-Device-Id', 'pwa-web');
  return headers;
}

function parseInlineActionCommand(text: string): {
  targetSystem: 'karm' | 'zoho';
  operation: 'create' | 'edit' | 'delete';
  resourceKind: 'task' | 'goal' | 'note' | 'zoho_draft';
  title: string;
  summary: string;
} | null {
  const trimmed = text.trim();
  const match = /^\/(task|goal|note|zoho)\s+(.+)$/i.exec(trimmed);
  if (!match) return null;
  const cmd = match[1]!.toLowerCase();
  const rest = match[2]!.trim();
  if (rest.length < 2) return null;
  if (cmd === 'zoho') {
    return {
      targetSystem: 'zoho',
      operation: 'create',
      resourceKind: 'zoho_draft',
      title: rest.slice(0, 180),
      summary: `Preview Zoho draft request: ${rest.slice(0, 160)}`,
    };
  }
  const kind = cmd as 'task' | 'goal' | 'note';
  return {
    targetSystem: 'karm',
    operation: 'create',
    resourceKind: kind,
    title: rest.slice(0, 180),
    summary: `Create ${kind}: ${rest.slice(0, 160)}`,
  };
}

export const FreeAssistantPanel: React.FC<FreeAssistantPanelProps> = ({ notify }) => {
  const [language, setLanguage] = useState<AssistantLanguage>('auto');
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [status, setStatus] = useState<QuotaStatus | null>(null);
  const [slashCommands, setSlashCommands] = useState<SlashCommandItem[]>([]);
  const [inlinePreviews, setInlinePreviews] = useState<InlineActionPreview[]>([]);
  const [attachment, setAttachment] = useState<AttachmentPayload | null>(null);
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [loading, setLoading] = useState(true);
  const [listening, setListening] = useState(false);
  const [limitError, setLimitError] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<PowerTab>('records');

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const loadWorkspaceMeta = useCallback(async () => {
    try {
      const headers = await assistantHeaders(false);
      const res = await fetch('/api/flux-workspace/meta', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as {
        builtinCommands?: SlashCommandItem[];
        customCommands?: Array<{ title: string; data: Record<string, unknown> }>;
      };
      const builtins = data.builtinCommands ?? [];
      const customs: SlashCommandItem[] = (data.customCommands ?? []).map((r) => ({
        command: String(r.data.command || `/${r.title.toLowerCase().replace(/\s+/g, '-')}`),
        label: r.title,
        prompt: String(r.data.prompt || r.title),
        language: (r.data.language as AssistantLanguage) || 'auto',
      }));
      setSlashCommands([...builtins, ...customs]);
    } catch {
      /* offline */
    }
  }, []);

  const loadHistoryAndStatus = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await assistantHeaders(false);
      const res = await fetch('/api/free-assistant/history', { headers });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorBanner(body.error || 'Sign in to use the Flux Assistant.');
        return;
      }
      const data = (await res.json()) as {
        messages?: AssistantMessage[];
        status?: QuotaStatus;
      };
      if (data.messages) setMessages(data.messages);
      if (data.status) setStatus(data.status);
      setErrorBanner(null);
    } catch {
      setErrorBanner('Unable to reach the assistant right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistoryAndStatus();
    void loadWorkspaceMeta();
    return () => {
      abortRef.current?.abort();
      recognitionRef.current?.stop();
    };
  }, [loadHistoryAndStatus, loadWorkspaceMeta]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, inlinePreviews, streaming]);

  const stopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      notify?.('Voice input is not supported in this browser. Try Safari on iPhone or Chrome.', 'warning');
      return;
    }
    const recognition = new SpeechCtor();
    recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript ?? '';
      if (spoken) setDraft((prev) => (prev ? `${prev} ${spoken}` : spoken));
    };
    recognition.onerror = () => {
      setListening(false);
      notify?.('Could not capture voice input.', 'warning');
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 120_000) {
      notify?.('Attach a text or CSV file smaller than 120 KB.', 'warning');
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'txt';
    const kind: AttachmentPayload['kind'] =
      ext === 'csv' ? 'csv' : ext === 'json' ? 'json' : ext === 'md' ? 'md' : 'txt';
    const content = (await file.text()).slice(0, 12_000);
    setAttachment({ name: file.name.slice(0, 100), kind, content });
    notify?.(`Attached ${file.name} (sanitized before AI send).`, 'success');
  };

  const triggerActionPreview = async (parsed: NonNullable<ReturnType<typeof parseInlineActionCommand>>) => {
    try {
      const headers = await assistantHeaders(true);
      const res = await fetch('/api/flux-workspace/actions/preview', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          targetSystem: parsed.targetSystem,
          operation: parsed.operation,
          resourceKind: parsed.resourceKind,
          title: parsed.title,
          summary: parsed.summary,
          data: { source: 'flux-assistant-chat' },
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorBanner(err.error || 'Could not create action preview.');
        return;
      }
      const data = (await res.json()) as {
        action: { id: string; targetSystem: 'karm' | 'zoho'; operation: 'create' | 'edit' | 'delete'; resourceKind: string; summary: string; status: 'preview' };
        approvalToken: string;
      };
      setInlinePreviews((prev) => [
        ...prev,
        {
          id: data.action.id,
          approvalToken: data.approvalToken,
          targetSystem: data.action.targetSystem,
          operation: data.action.operation,
          resourceKind: data.action.resourceKind,
          summary: data.action.summary,
          status: 'preview',
        },
      ]);
      setDraft('');
      notify?.('Action preview ready — confirm to execute.', 'info');
    } catch {
      setErrorBanner('Could not connect to action workspace.');
    }
  };

  const decideAction = async (item: InlineActionPreview, decision: 'confirm' | 'cancel' | 'undo') => {
    const headers = await assistantHeaders(decision === 'confirm');
    const res = await fetch(`/api/flux-workspace/actions/${item.id}/${decision}`, {
      method: 'POST',
      headers,
      ...(decision === 'confirm'
        ? { body: JSON.stringify({ approvalToken: item.approvalToken, confirmed: true }) }
        : {}),
    });
    if (!res.ok) {
      notify?.(`Could not ${decision} action.`, 'warning');
      return;
    }
    setInlinePreviews((prev) =>
      prev.map((a) =>
        a.id === item.id
          ? {
              ...a,
              status: decision === 'confirm' ? 'executed' : decision === 'undo' ? 'undone' : 'cancelled',
            }
          : a,
      ),
    );
    notify?.(
      decision === 'confirm'
        ? item.targetSystem === 'zoho'
          ? 'Zoho draft approval recorded (draft-only).'
          : 'Action executed and logged.'
        : decision === 'undo'
          ? 'Action undone.'
          : 'Action cancelled.',
      decision === 'cancel' ? 'info' : 'success',
    );
  };

  const clearChat = async () => {
    stopStream();
    try {
      const headers = await assistantHeaders(false);
      const res = await fetch('/api/free-assistant/history', { method: 'DELETE', headers });
      if (res.ok) {
        const data = (await res.json()) as { status?: QuotaStatus };
        setMessages([]);
        setInlinePreviews([]);
        setLimitError(null);
        setErrorBanner(null);
        if (data.status) setStatus(data.status);
        notify?.('Assistant conversation cleared.', 'info');
      }
    } catch {
      notify?.('Could not clear conversation.', 'warning');
    }
  };

  const sendMessage = async (rawText?: string) => {
    const text = (rawText ?? draft).trim();
    if (!text || streaming) return;

    // Intercept /task, /goal, /note, /zoho into safe inline preview cards with confirmation & undo.
    const actionCmd = parseInlineActionCommand(text);
    if (actionCmd) {
      await triggerActionPreview(actionCmd);
      return;
    }

    const activeAttachment = attachment;
    setDraft('');
    setAttachment(null);
    setLimitError(null);
    setErrorBanner(null);

    const tempUserId = `u_tmp_${Date.now()}`;
    const tempAssistantId = `a_tmp_${Date.now()}`;
    const nowIso = new Date().toISOString();

    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        role: 'user',
        text: activeAttachment ? `${text}\n[Attachment: ${activeAttachment.name}]` : text,
        language,
        createdAt: nowIso,
      },
      { id: tempAssistantId, role: 'assistant', text: '', language, createdAt: nowIso },
    ]);
    setStreaming(true);

    const ctl = new AbortController();
    abortRef.current = ctl;

    try {
      const headers = await assistantHeaders(true);
      const res = await fetch('/api/free-assistant/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: text,
          language,
          ...(activeAttachment ? { attachment: activeAttachment } : {}),
        }),
        signal: ctl.signal,
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string; status?: QuotaStatus };
        if (body.status) setStatus(body.status);
        setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
        if (res.status === 429) {
          setLimitError(body.error || 'Daily free message limit reached. Resets at midnight IST.');
        } else {
          setErrorBanner(body.error || 'Assistant could not answer this message.');
        }
        return;
      }

      if (!res.body) throw new Error('Streaming unavailable');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = 'message';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trimEnd();
          if (!line) continue;
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
            continue;
          }
          if (!line.startsWith('data:')) continue;
          let payload: Record<string, unknown> = {};
          try {
            payload = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (currentEvent === 'meta') {
            if (payload.status) setStatus(payload.status as QuotaStatus);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? {
                      ...m,
                      provider: String(payload.provider ?? ''),
                      providerName: String(payload.providerName ?? ''),
                      model: String(payload.model ?? ''),
                      fallbackUsed: Boolean(payload.fallbackUsed),
                    }
                  : m,
              ),
            );
          } else if (currentEvent === 'delta') {
            const deltaText = String(payload.text ?? '');
            if (deltaText) {
              setMessages((prev) =>
                prev.map((m) => (m.id === tempAssistantId ? { ...m, text: m.text + deltaText } : m)),
              );
            }
          } else if (currentEvent === 'done') {
            if (payload.status) setStatus(payload.status as QuotaStatus);
            const finalMsg = payload.message as AssistantMessage | undefined;
            if (finalMsg) {
              setMessages((prev) => prev.map((m) => (m.id === tempAssistantId ? finalMsg : m)));
            }
          } else if (currentEvent === 'error') {
            if (payload.status) setStatus(payload.status as QuotaStatus);
            setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
            setErrorBanner(String(payload.error ?? 'Assistant encountered an error.'));
          }
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        notify?.('Response stopped.', 'warning');
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId || m.text.length > 0));
        setErrorBanner('Connection interrupted while streaming response.');
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const openDrawer = (targetTab: PowerTab) => {
    setDrawerTab(targetTab);
    setDrawerOpen(true);
  };

  const userLimitReached = Boolean(
    status && (status.globalRemaining <= 0 || (!status.ownerBypass && (status.userRemaining ?? 1) <= 0)),
  );
  const starterGroup = language === 'hi' ? STARTERS.hi : STARTERS.en;

  return (
    <>
      <Panel className="flex min-h-[620px] flex-col overflow-hidden !p-0">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--k-line)] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--k-cyan)]/25 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]">
              <MessageSquareText size={16} />
            </span>
            <div>
              <div className="text-[13.5px] font-semibold text-[var(--k-t1)]">Flux Assistant</div>
              <div className="text-[11px] text-[var(--k-t3)]">
                Voice · Slash commands · CSV Q&amp;A · Confirmed CRUD · EN / हिंदी
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-0.5">
              <Languages size={12} className="ml-1.5 mr-0.5 text-[var(--k-t4)]" />
              {(['auto', 'en', 'hi'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  className={cx(
                    'min-h-[34px] rounded-md px-2 text-[11px] font-medium transition-colors',
                    language === code
                      ? 'bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                      : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]',
                  )}
                >
                  {code === 'auto' ? 'Auto' : code === 'en' ? 'EN' : 'हिंदी'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => openDrawer('providers')}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 text-[11px] font-medium text-[var(--k-t2)] hover:border-[var(--k-cyan)]/40 hover:text-[var(--k-t1)]"
            >
              <Activity size={13} />
              <span className="hidden sm:inline">AI Health</span>
            </button>

            <button
              type="button"
              onClick={() => openDrawer('records')}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 text-[11px] font-medium text-[var(--k-t2)] hover:border-[var(--k-cyan)]/40 hover:text-[var(--k-t1)]"
            >
              <SlidersHorizontal size={13} />
              <span className="hidden sm:inline">Console</span>
            </button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => void clearChat()}
              disabled={streaming || (messages.length === 0 && inlinePreviews.length === 0)}
            >
              <Eraser size={13} />
              <span className="hidden sm:inline">Clear</span>
            </Button>
          </div>
        </div>

        {/* Quota strip */}
        {status ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--k-line)] bg-[var(--k-inset)]/60 px-4 py-2 text-[11px] text-[var(--k-t3)]">
            <div className="k-mono flex flex-wrap items-center gap-3">
              <span>
                {status.ownerBypass
                  ? `Owner unlimited · ${status.userUsed} used`
                  : `${status.userRemaining ?? 0}/${status.userLimit} left today`}
              </span>
              <span className="text-[var(--k-t4)]">·</span>
              <span>Pool: {status.globalRemaining}/{status.globalLimit}</span>
            </div>
            <span className="k-mono text-[10.5px] text-[var(--k-t4)]">
              Resets {formatIstResetTime(status.resetAt)}
            </span>
          </div>
        ) : null}

        {/* Slash Commands Bar */}
        {slashCommands.length > 0 ? (
          <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--k-line)] bg-[var(--k-inset)]/35 px-3 py-1.5">
            {slashCommands.map((cmd) => (
              <button
                key={cmd.command}
                type="button"
                onClick={() => {
                  if (['/task', '/goal', '/note'].includes(cmd.command)) {
                    setDraft(`${cmd.command} `);
                  } else {
                    if (cmd.language !== 'auto') setLanguage(cmd.language);
                    void sendMessage(cmd.prompt);
                  }
                }}
                className="k-mono shrink-0 min-h-[32px] rounded-md border border-[var(--k-line)] bg-[var(--k-bg)] px-2 text-[10.5px] text-[var(--k-t2)] hover:border-[var(--k-cyan)]/45 hover:text-[var(--k-cyan)]"
              >
                {cmd.command}
              </button>
            ))}
          </div>
        ) : null}

        {/* Limit / Error Banners */}
        {limitError ? (
          <div role="alert" className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-[12px] text-amber-200">
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-400" />
            <span>{limitError}</span>
          </div>
        ) : null}
        {errorBanner ? (
          <div role="alert" className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-[12px] text-rose-200">
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-rose-400" />
            <span>{errorBanner}</span>
          </div>
        ) : null}

        {/* Messages & Inline Action Previews */}
        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {loading ? (
            <div className="flex h-full items-center justify-center text-[12.5px] text-[var(--k-t3)]">
              Loading conversation…
            </div>
          ) : messages.length === 0 && inlinePreviews.length === 0 ? (
            <div className="mx-auto flex max-w-xl flex-col items-center py-6 text-center">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--k-cyan)]/25 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]">
                <Sparkles size={18} />
              </div>
              <h3 className="text-[15px] font-semibold text-[var(--k-t1)]">
                {language === 'hi' ? 'आज मैं आपकी क्या मदद करूँ?' : 'How can I help today?'}
              </h3>
              <p className="mt-1 text-[12.5px] text-[var(--k-t3)]">
                Use voice input, attach CSV/notes, or type <span className="k-mono">/task</span>,{' '}
                <span className="k-mono">/goal</span>, <span className="k-mono">/note</span>, or{' '}
                <span className="k-mono">/zoho</span> for confirmed action previews with Undo.
              </p>
              <div className="mt-5 grid w-full gap-2 sm:grid-cols-2">
                {starterGroup.map((starter) => (
                  <button
                    key={starter.label}
                    type="button"
                    disabled={userLimitReached || streaming}
                    onClick={() => void sendMessage(starter.prompt)}
                    className="min-h-[54px] rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 text-left transition-colors hover:border-[var(--k-cyan)]/40 disabled:opacity-50"
                  >
                    <div className="text-[12px] font-medium text-[var(--k-t1)]">{starter.label}</div>
                    <div className="mt-0.5 line-clamp-2 text-[11px] text-[var(--k-t3)]">{starter.prompt}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div key={msg.id} className={cx('flex flex-col', isUser ? 'items-end' : 'items-start')}>
                    <div
                      className={cx(
                        'max-w-[88%] whitespace-pre-wrap break-words rounded-xl border px-3.5 py-2.5 text-[13px] leading-relaxed',
                        isUser
                          ? 'border-[var(--k-cyan)]/35 bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                          : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t1)]',
                      )}
                    >
                      {msg.text || (streaming && !isUser ? 'Thinking…' : '')}
                    </div>
                    {!isUser && msg.providerName ? (
                      <div className="k-mono mt-1 px-1 text-[10px] text-[var(--k-t4)]">
                        {msg.providerName}
                        {msg.model ? ` · ${msg.model}` : ''}
                        {msg.fallbackUsed ? ' · failover' : ''}
                      </div>
                    ) : null}
                  </div>
                );
              })}

              {inlinePreviews.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[var(--k-cyan)]/35 bg-[var(--k-cyan-soft)]/30 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck size={14} className="text-[var(--k-cyan)]" />
                      <Chip tone={item.targetSystem === 'zoho' ? 'amber' : 'cyan'}>
                        {item.targetSystem === 'zoho' ? 'Zoho Draft Approval' : `KARM ${item.operation}`}
                      </Chip>
                      <Chip tone={item.status === 'executed' ? 'violet' : 'neutral'}>{item.status}</Chip>
                    </div>
                    <button
                      type="button"
                      onClick={() => openDrawer('actions')}
                      className="text-[11px] text-[var(--k-cyan)] underline"
                    >
                      Audit Log
                    </button>
                  </div>
                  <div className="mt-2 text-[13px] font-medium text-[var(--k-t1)]">{item.summary}</div>
                  {item.targetSystem === 'zoho' ? (
                    <div className="mt-1 text-[11px] text-[var(--k-t3)]">
                      Zoho writes stay draft-only and require explicit owner approval before execution.
                    </div>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {item.status === 'preview' ? (
                      <>
                        <Button size="sm" variant="primary" onClick={() => void decideAction(item, 'confirm')}>
                          <Check size={13} /> Confirm &amp; Run
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => void decideAction(item, 'cancel')}>
                          Cancel
                        </Button>
                      </>
                    ) : item.status === 'executed' && item.targetSystem === 'karm' ? (
                      <Button size="sm" variant="ghost" onClick={() => void decideAction(item, 'undo')}>
                        <RotateCcw size={13} /> Undo
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Attachment chip */}
        {attachment ? (
          <div className="flex items-center justify-between border-t border-[var(--k-line)] bg-[var(--k-inset)]/60 px-3 py-1.5 text-[11.5px]">
            <span className="truncate text-[var(--k-t2)]">
              Attached: <strong>{attachment.name}</strong> ({attachment.kind.toUpperCase()} · {attachment.content.length} chars)
            </span>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              aria-label="Remove attachment"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--k-t3)] hover:text-[var(--k-t1)]"
            >
              <X size={13} />
            </button>
          </div>
        ) : null}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="border-t border-[var(--k-line)] bg-[var(--k-surface)]/80 p-3"
        >
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt,.md,.json,text/csv,text/plain,application/json"
            onChange={(e) => void handleFilePick(e)}
            className="hidden"
          />
          <div className="flex items-end gap-1.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Attach CSV or text document"
              title="Attach CSV / TXT / MD / JSON"
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:border-[var(--k-cyan)]/40 hover:text-[var(--k-t1)]"
            >
              <Paperclip size={16} />
            </button>

            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              title={listening ? 'Listening… tap to stop' : 'Voice input (EN / HI)'}
              className={cx(
                'flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border transition-colors',
                listening
                  ? 'border-rose-400/60 bg-rose-500/20 text-rose-300'
                  : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:border-[var(--k-cyan)]/40 hover:text-[var(--k-t1)]',
              )}
            >
              {listening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>

            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              rows={1}
              disabled={userLimitReached && !streaming}
              placeholder={
                userLimitReached
                  ? 'Daily limit reached — resets midnight IST'
                  : language === 'hi'
                    ? 'बोलें, लिखें या /task इस्तेमाल करें…'
                    : 'Ask, speak, attach CSV, or type /task…'
              }
              aria-label="Message Flux Assistant"
              className="min-h-[44px] flex-1 resize-none rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 text-[16px] text-[var(--k-t1)] placeholder:text-[var(--k-t4)] focus:border-[var(--k-cyan)]/50 focus:outline-none disabled:opacity-60 sm:text-[13px]"
            />

            {streaming ? (
              <Button type="button" variant="ghost" size="sm" onClick={stopStream} className="min-h-[44px]">
                <Square size={14} />
                <span className="hidden sm:inline">Stop</span>
              </Button>
            ) : (
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!draft.trim() || userLimitReached}
                className="min-h-[44px]"
              >
                <ArrowUp size={15} />
                <span className="hidden sm:inline">Send</span>
              </Button>
            )}
          </div>
        </form>
      </Panel>

      <FluxPowerDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        onClose={() => setDrawerOpen(false)}
        onRecordsChanged={() => void loadWorkspaceMeta()}
        {...(notify ? { notify } : {})}
      />
    </>
  );
};
