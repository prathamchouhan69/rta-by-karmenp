import type http from 'node:http';
import type { Duplex } from 'node:stream';
import { Modality, type LiveServerMessage } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import { getLiveTranslateClient, normalizeGeminiError } from './gemini-suite.ts';

const ALLOWED_TARGET_LANGUAGES = new Set([
  'en',
  'hi',
  'mr',
  'gu',
  'ta',
  'te',
  'kn',
  'bn',
  'es',
  'fr',
  'de',
  'ja',
  'zh',
  'ar',
  'pt',
]);

const ALLOWED_PRESET_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

export function attachLiveTranslateWebSocket(server: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    const rawUrl = request.url || '/';
    let pathname = '/';
    try {
      pathname = new URL(rawUrl, 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== '/api/live-translate') {
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', async (clientWs: WebSocket, request: http.IncomingMessage) => {
    const parsedUrl = new URL(request.url || '/api/live-translate', 'http://localhost');
    const rawLang = (parsedUrl.searchParams.get('targetLang') || 'hi').trim().toLowerCase();
    const targetLanguageCode = ALLOWED_TARGET_LANGUAGES.has(rawLang) ? rawLang : 'hi';
    const rawVoice = (parsedUrl.searchParams.get('voice') || '').trim();
    const voiceName = ALLOWED_PRESET_VOICES.has(rawVoice) ? rawVoice : '';

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    let session: Awaited<ReturnType<ReturnType<typeof getLiveTranslateClient>['live']['connect']>> | null = null;
    let closed = false;

    try {
      const liveAi = getLiveTranslateClient();
      const sessionPromise = liveAi.live.connect({
        model: 'gemini-4-live-translate',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode,
            echoTargetLanguage: false,
          },
          ...(voiceName
            ? {
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName } },
                },
              }
            : {}),
        },
        callbacks: {
          onopen: () => {
            safeSend({ type: 'ready', targetLanguageCode, voice: voiceName || 'mirror' });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              safeSend({ type: 'inputTranscript', text: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              safeSend({ type: 'outputTranscript', text: content.outputTranscription.text });
            }
            if (content?.interrupted) {
              safeSend({ type: 'interrupted' });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ type: 'audio', audio: part.inlineData.data });
              }
            }
          },
          onerror: (err: unknown) => {
            const normalized = normalizeGeminiError(err);
            safeSend({ type: 'error', message: normalized.message });
          },
          onclose: () => {
            safeSend({ type: 'closed' });
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });

      session = await sessionPromise;
      if (closed) {
        session.close();
        return;
      }

      clientWs.on('message', (rawData) => {
        if (!session || closed) return;
        try {
          const msg = JSON.parse(rawData.toString()) as { audio?: string; type?: string };
          if (msg.type === 'close') {
            closed = true;
            session.close();
            return;
          }
          if (typeof msg.audio === 'string' && msg.audio.length > 0) {
            session.sendRealtimeInput({
              audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          }
        } catch {
          // Ignore malformed audio frames
        }
      });

      clientWs.on('close', () => {
        closed = true;
        try {
          session?.close();
        } catch {
          // Ignore close race
        }
      });
    } catch (error) {
      const normalized = normalizeGeminiError(error);
      safeSend({ type: 'error', message: normalized.message });
      clientWs.close();
    }
  });

  return wss;
}
