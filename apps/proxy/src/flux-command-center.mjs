import { randomUUID } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

const GEMINI_MODEL = 'gemini-4-hydrogen';
const MAX_STATE_BYTES = 1_500_000;

function safeUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function stripJsonFences(text) {
  const trimmed = String(text || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function clampString(val, max = 500) {
  return String(val ?? '').trim().slice(0, max);
}

export function registerFluxCommandCenterRoutes(app, { store, failure, readBody }) {
  app.get('/api/v1/flux/command-center/state', async (c) => {
    const record = await store.get('flux_command_state', 'default');
    const auditRes = await store.list('flux_command_audit', { per_page: 100 });
    return c.json({
      ok: true,
      data: {
        state: record?.payload ?? null,
        updatedAt: record?.updatedAt ?? null,
        serverAudit: auditRes.flux_command_audit ?? [],
        aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      },
    });
  });

  app.put('/api/v1/flux/command-center/state', async (c) => {
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const payload = body.value?.state;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return failure(c, 400, 'INVALID_STATE', 'Command Center state must be a JSON object.');
    }
    const serialized = JSON.stringify(payload);
    if (serialized.length > MAX_STATE_BYTES) {
      return failure(c, 413, 'STATE_TOO_LARGE', 'Command Center state exceeds maximum allowed size.');
    }
    const now = new Date().toISOString();
    const existing = await store.get('flux_command_state', 'default');
    const record = {
      id: 'default',
      version: Number(payload.version || 1),
      updatedAt: now,
      payload,
    };
    if (existing) {
      await store.update('flux_command_state', 'default', record);
    } else {
      await store.create('flux_command_state', record);
    }
    await store.recordAudit({
      action: 'flux_command_state_saved',
      resource: 'flux_command_state',
      resource_id: 'default',
      result: 'success',
    });
    return c.json({
      ok: true,
      data: {
        updatedAt: now,
        aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      },
    });
  });

  app.post('/api/v1/flux/command-center/research', async (c) => {
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const v = body.value || {};
    const companyName = clampString(v.companyName, 160);
    const domain = clampString(v.domain, 160);
    const location = clampString(v.location, 120);
    const industry = clampString(v.industry, 120);
    const contactName = clampString(v.contactName, 120);
    const contactRole = clampString(v.contactRole, 120);

    if (!companyName) {
      return failure(c, 400, 'MISSING_COMPANY', 'Company name is required for research.');
    }

    const ai = getAiClient();
    const now = new Date().toISOString();
    if (!ai) {
      return c.json({
        ok: true,
        data: {
          aiConfigured: false,
          lastResearchedAt: now,
          message: 'Live web research requires a server-side GEMINI_API_KEY. Existing verified workspace facts remain intact; no facts were fabricated.',
          verifiedFacts: [],
          inferredInsights: [],
          unknownInfo: [
            `Live public web check pending for ${companyName} (server research key not configured).`,
            'Direct contact email and direct phone must be verified manually before outreach.',
          ],
          sources: [],
          confidenceScore: null,
        },
      });
    }

    const prompt = [
      'You are an institutional B2B research analyst for Flux Business Command Center.',
      `Research target organization: "${companyName}"${domain ? ` (website: ${domain})` : ''}${location ? `, Location: ${location}` : ''}${industry ? `, Industry: ${industry}` : ''}.`,
      contactName ? `Also verify public role context for stakeholder: "${contactName}" (${contactRole || 'role unverified'}).` : '',
      'STRICT EPISTEMIC RULES (NON-NEGOTIABLE):',
      '1. NEVER invent or guess email addresses, phone numbers, revenue figures, headcount, or executive names.',
      '2. Only place claims directly backed by Google Search results into "verifiedFacts". Include sourceTitle and sourceUrl.',
      '3. Place reasonable strategic hypotheses, likely pain points, or entry-point angles into "inferredInsights".',
      '4. Place missing or unconfirmable details (such as private budgets, unconfirmed emails, internal procurement cycles) into "unknownInfo".',
      'Return ONLY a valid JSON object matching this exact schema:',
      '{',
      '  "summary": "2-sentence factual overview",',
      '  "verifiedFacts": [{ "claim": "...", "sourceTitle": "...", "sourceUrl": "https://..." }],',
      '  "inferredInsights": [{ "insight": "...", "rationale": "..." }],',
      '  "unknownInfo": ["..."],',
      '  "recommendedEntryAngle": "...",',
      '  "confidenceScore": 0-100',
      '}',
    ].filter(Boolean).join('\n');

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const rawText = response?.text || '';
      const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const groundedSources = chunks
        .map((chunk) => ({
          title: clampString(chunk?.web?.title || 'Web source', 140),
          url: safeUrl(chunk?.web?.uri || ''),
        }))
        .filter((s) => Boolean(s.url));

      let parsed = null;
      try {
        parsed = JSON.parse(stripJsonFences(rawText));
      } catch {
        parsed = null;
      }

      const verifiedFacts = Array.isArray(parsed?.verifiedFacts)
        ? parsed.verifiedFacts
            .map((item, idx) => ({
              id: `vf-${randomUUID().slice(0, 8)}`,
              claim: clampString(item?.claim, 320),
              sourceTitle: clampString(item?.sourceTitle || groundedSources[idx]?.title || 'Public Web Source', 140),
              sourceUrl: safeUrl(item?.sourceUrl || groundedSources[idx]?.url || ''),
              verifiedAt: now,
              epistemic: 'verified',
            }))
            .filter((f) => f.claim.length > 0)
            .slice(0, 8)
        : [];

      const inferredInsights = Array.isArray(parsed?.inferredInsights)
        ? parsed.inferredInsights
            .map((item) => ({
              id: `inf-${randomUUID().slice(0, 8)}`,
              insight: clampString(item?.insight, 300),
              rationale: clampString(item?.rationale, 240),
              epistemic: 'inferred',
            }))
            .filter((i) => i.insight.length > 0)
            .slice(0, 6)
        : [];

      const unknownInfo = Array.isArray(parsed?.unknownInfo)
        ? parsed.unknownInfo
            .map((item) => clampString(item, 220))
            .filter(Boolean)
            .slice(0, 6)
        : ['Direct contact email, private phone number, and internal tender budget remain unverified.'];

      const confidenceRaw = Number(parsed?.confidenceScore);
      const confidenceScore = Number.isFinite(confidenceRaw)
        ? Math.max(25, Math.min(95, Math.round(confidenceRaw)))
        : groundedSources.length > 0
          ? 74
          : 48;

      await store.recordAudit({
        action: 'flux_command_research_run',
        resource: 'flux_command_research',
        resource_id: companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40),
        result: 'success',
      });

      return c.json({
        ok: true,
        data: {
          aiConfigured: true,
          lastResearchedAt: now,
          summary: clampString(parsed?.summary || '', 420),
          recommendedEntryAngle: clampString(parsed?.recommendedEntryAngle || '', 300),
          verifiedFacts,
          inferredInsights,
          unknownInfo,
          sources: groundedSources.slice(0, 8),
          confidenceScore,
        },
      });
    } catch (error) {
      return failure(c, 502, 'RESEARCH_UPSTREAM_FAILED', `Live research call failed: ${error?.message || 'upstream error'}`);
    }
  });

  app.post('/api/v1/flux/command-center/outreach/generate', async (c) => {
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const v = body.value || {};
    const companyName = clampString(v.companyName, 140);
    const contactName = clampString(v.contactName, 120);
    const contactRole = clampString(v.contactRole, 120);
    const tone = clampString(v.tone || 'consultative', 40);
    const channel = clampString(v.channel || 'Email', 40);
    const verifiedFacts = Array.isArray(v.verifiedFacts) ? v.verifiedFacts.slice(0, 5).map((f) => clampString(f, 220)) : [];
    const offerSummary = clampString(v.offerSummary, 300);

    if (!companyName || !contactName) {
      return failure(c, 400, 'MISSING_TARGET', 'Company name and contact name are required.');
    }

    const ai = getAiClient();
    if (!ai) {
      return c.json({
        ok: true,
        data: {
          aiConfigured: false,
          message: 'Server AI refinement unavailable (GEMINI_API_KEY not set); deterministic tailored template remains active.',
        },
      });
    }

    const prompt = [
      'Write a concise, respectful, non-generic B2B outreach message for Flux Business Command Center.',
      `Target Company: ${companyName}`,
      `Recipient: ${contactName} (${contactRole || 'Stakeholder'})`,
      `Channel: ${channel}`,
      `Tone: ${tone}`,
      offerSummary ? `Sender Offer: ${offerSummary}` : '',
      verifiedFacts.length ? `Verified Facts ONLY:\n- ${verifiedFacts.join('\n- ')}` : 'No additional public facts verified — do NOT invent project names, metrics, or mutual contacts.',
      'Return ONLY JSON: { "subject": "...", "openingAngle": "...", "primaryMessage": "...", "followUpMessage": "...", "cta": "..." }',
    ].filter(Boolean).join('\n');

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
      });
      const parsed = JSON.parse(stripJsonFences(response?.text || '{}'));
      return c.json({
        ok: true,
        data: {
          aiConfigured: true,
          subject: clampString(parsed?.subject, 160),
          openingAngle: clampString(parsed?.openingAngle, 260),
          primaryMessage: clampString(parsed?.primaryMessage, 1400),
          followUpMessage: clampString(parsed?.followUpMessage, 900),
          cta: clampString(parsed?.cta, 220),
        },
      });
    } catch (error) {
      return failure(c, 502, 'OUTREACH_AI_FAILED', `AI outreach refinement failed: ${error?.message || 'parse error'}`);
    }
  });

  app.post('/api/v1/flux/command-center/outreach/approve', async (c) => {
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const v = body.value || {};
    if (v.confirmed !== true) {
      return failure(c, 428, 'CONFIRMATION_REQUIRED', 'Explicit human approval (confirmed: true) is required before logging outbound communication.');
    }
    const accountId = clampString(v.accountId, 80);
    const accountName = clampString(v.accountName, 140);
    const contactName = clampString(v.contactName, 120);
    const channel = clampString(v.channel, 60);
    const tone = clampString(v.tone, 40);
    const actor = clampString(v.actor || 'Pratham Chouhan', 80);
    const summary = clampString(v.summary, 280);

    if (!accountName || !contactName || !channel) {
      return failure(c, 400, 'INVALID_OUTREACH', 'Account, contact, and channel are required for outreach approval.');
    }

    const entry = {
      id: `fcc-aud-${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      actor,
      action: 'outreach_approved',
      entityType: 'outreach',
      entityId: accountId || accountName,
      summary: summary || `Approved ${tone} ${channel} touch to ${contactName} (${accountName})`,
      overrideConflict: Boolean(v.overrideConflict),
    };

    await store.create('flux_command_audit', entry);
    await store.recordAudit({
      action: 'flux_command_outreach_approved',
      resource: 'flux_command_outreach',
      resource_id: entry.id,
      result: 'success',
    });

    return c.json({ ok: true, data: entry });
  });
}
