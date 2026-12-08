import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Languages, Mic, MicOff, Save, Volume2 } from 'lucide-react';
import { Button, Chip, Panel } from '../../ui';

const TARGET_LANGUAGES = [
  'Hindi',
  'English',
  'Marathi',
  'Gujarati',
  'Tamil',
  'Telugu',
  'Spanish',
  'French',
  'German',
  'Arabic',
  'Japanese',
  'Mandarin Chinese',
];

const PRESET_VOICES = [
  { id: '', label: 'Auto voice' },
  { id: 'Puck', label: 'Puck' },
  { id: 'Charon', label: 'Charon' },
  { id: 'Kore', label: 'Kore' },
  { id: 'Fenrir', label: 'Fenrir' },
  { id: 'Aoede', label: 'Aoede' },
];

function float32ToInt16Base64(input: Float32Array): string {
  const pcm16 = new Int16Array(input.length);
  for (let i = 0; i < input.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, input[i] ?? 0));
    pcm16[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i += 1) {
    float32[i] = (pcm16[i] ?? 0) / 32768;
  }
  return float32;
}

interface TranscriptTurn {
  id: string;
  direction: 'input' | 'output';
  text: string;
}

export interface LiveTranslatePanelProps {
  onSaveTranscript?: (title: string, summary: string) => Promise<void>;
  canSave?: boolean;
}

export const LiveTranslatePanel: React.FC<LiveTranslatePanelProps> = ({ onSaveTranscript, canSave }) => {
  const [targetLang, setTargetLang] = useState('Hindi');
  const [voice, setVoice] = useState('');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [saving, setSaving] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const isLiveRef = useRef(false);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  const clearScheduledAudio = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        /* already stopped */
      }
    }
    activeSourcesRef.current = [];
    if (playbackCtxRef.current) {
      nextStartTimeRef.current = playbackCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const stopSession = useCallback(() => {
    isLiveRef.current = false;
    clearScheduledAudio();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        /* ignore */
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (playbackCtxRef.current) {
      void playbackCtxRef.current.close().catch(() => {});
      playbackCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        /* ignore */
      }
      wsRef.current = null;
    }

    setStatus('idle');
  }, [clearScheduledAudio]);

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession]);

  const schedulePlayback = useCallback((base64Pcm: string) => {
    let ctx = playbackCtxRef.current;
    if (!ctx) {
      ctx = new AudioContext({ sampleRate: 24000 });
      playbackCtxRef.current = ctx;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const samples = base64Pcm16ToFloat32(base64Pcm);
    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
  }, []);

  const startSession = async () => {
    setErrorMsg(null);
    setStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const playbackCtx = new AudioContext({ sampleRate: 24000 });
      playbackCtxRef.current = playbackCtx;
      nextStartTimeRef.current = playbackCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({ targetLang });
      if (voice) qs.set('voice', voice);
      const ws = new WebSocket(`${proto}//${window.location.host}/api/live-translate?${qs.toString()}`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            data?: string;
            text?: string;
            message?: string;
          };
          if (msg.type === 'ready') {
            isLiveRef.current = true;
            setStatus('live');
            const inputCtx = new AudioContext({ sampleRate: 16000 });
            inputCtxRef.current = inputCtx;
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;
            processor.onaudioprocess = (audioEvent) => {
              if (!isLiveRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
                return;
              }
              const channelData = audioEvent.inputBuffer.getChannelData(0);
              const base64 = float32ToInt16Base64(channelData);
              wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
            };
            source.connect(processor);
            processor.connect(inputCtx.destination);
          } else if (msg.type === 'audio' && msg.data) {
            schedulePlayback(msg.data);
          } else if (msg.type === 'interrupted') {
            clearScheduledAudio();
          } else if (msg.type === 'input_transcript' && msg.text) {
            setTurns((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.direction === 'input') {
                return [...prev.slice(0, -1), { ...last, text: `${last.text}${msg.text}` }];
              }
              return [...prev, { id: `in-${Date.now()}-${prev.length}`, direction: 'input', text: msg.text! }];
            });
          } else if (msg.type === 'output_transcript' && msg.text) {
            setTurns((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.direction === 'output') {
                return [...prev.slice(0, -1), { ...last, text: `${last.text}${msg.text}` }];
              }
              return [...prev, { id: `out-${Date.now()}-${prev.length}`, direction: 'output', text: msg.text! }];
            });
          } else if (msg.type === 'error') {
            setErrorMsg(msg.message || 'Live translation session error.');
            setStatus('error');
            stopSession();
          }
        } catch {
          /* ignore non-JSON frames */
        }
      };

      ws.onerror = () => {
        setErrorMsg('WebSocket connection to Live Translation failed.');
        setStatus('error');
      };

      ws.onclose = () => {
        if (isLiveRef.current) {
          stopSession();
        }
      };
    } catch (err) {
      stopSession();
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Microphone permission is required for Live Speech-to-Speech Translation.',
      );
      setStatus('error');
    }
  };

  const handleSave = async () => {
    if (!onSaveTranscript || turns.length === 0) return;
    setSaving(true);
    try {
      const formatted = turns
        .map((t) => `${t.direction === 'input' ? 'Speaker' : `Translated (${targetLang})`}: ${t.text}`)
        .join('\n');
      await onSaveTranscript(`Live Translation (${targetLang})`, formatted);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel className="space-y-4 p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--k-cyan)]/30 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]">
            <Languages size={16} />
          </span>
          <div>
            <h3 className="text-[14px] font-bold text-[var(--k-t1)]">Live Speech-to-Speech Translation</h3>
            <p className="text-[11px] text-[var(--k-t3)]">
              Real-time bidirectional voice interpreter powered by <code>gemini-4-live-translate</code> (16 kHz mic → 24 kHz audio).
            </p>
          </div>
        </div>
        <Chip tone={status === 'live' ? 'cyan' : status === 'error' ? 'rose' : 'violet'}>
          {status === 'live' ? 'Live Mic Streaming' : status === 'connecting' ? 'Connecting…' : 'Ready'}
        </Chip>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-[11px] text-[var(--k-t2)]">
          <span className="font-semibold">Translate speech into</span>
          <select
            value={targetLang}
            disabled={status === 'live' || status === 'connecting'}
            onChange={(e) => setTargetLang(e.target.value)}
            className="w-full rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[12px] text-[var(--k-t1)]"
          >
            {TARGET_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-[11px] text-[var(--k-t2)]">
          <span className="font-semibold">Output Voice (Optional)</span>
          <select
            value={voice}
            disabled={status === 'live' || status === 'connecting'}
            onChange={(e) => setVoice(e.target.value)}
            className="w-full rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[12px] text-[var(--k-t1)]"
          >
            {PRESET_VOICES.map((v) => (
              <option key={v.id || 'auto'} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end gap-2">
          {status === 'live' || status === 'connecting' ? (
            <Button variant="primary" onClick={stopSession} className="w-full justify-center">
              <MicOff size={14} /> Stop Translation
            </Button>
          ) : (
            <Button variant="primary" onClick={() => void startSession()} className="w-full justify-center">
              <Mic size={14} /> Start Live Mic
            </Button>
          )}
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose)]/10 px-3.5 py-2.5 text-[11.5px] text-[var(--k-t1)]">
          {errorMsg}
        </div>
      ) : null}

      <div className="space-y-2 rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--k-t2)]">
            <Volume2 size={13} className="text-[var(--k-cyan)]" /> Live Transcript Stream
          </span>
          <div className="flex items-center gap-2">
            {turns.length > 0 ? (
              <Button size="sm" onClick={() => setTurns([])}>
                Clear
              </Button>
            ) : null}
            {canSave && turns.length > 0 ? (
              <Button size="sm" onClick={() => void handleSave()} disabled={saving}>
                <Save size={12} /> {saving ? 'Saving…' : 'Save to Firestore'}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="max-h-[260px] space-y-2 overflow-y-auto pt-1">
          {turns.length === 0 ? (
            <p className="py-6 text-center text-[11.5px] text-[var(--k-t3)]">
              Click <strong>Start Live Mic</strong> and speak naturally. Source and translated transcripts appear here alongside live spoken audio playback.
            </p>
          ) : (
            turns.map((turn) => (
              <div
                key={turn.id}
                className={`rounded-xl border px-3 py-2 text-[12px] ${
                  turn.direction === 'output'
                    ? 'border-[var(--k-cyan)]/30 bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                    : 'border-[var(--k-line)] bg-[var(--k-panel-solid)] text-[var(--k-t2)]'
                }`}
              >
                <div className="mb-0.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--k-t3)]">
                  {turn.direction === 'input' ? 'Heard Speech' : `Translated (${targetLang})`}
                </div>
                <p className="leading-relaxed">{turn.text}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </Panel>
  );
};
