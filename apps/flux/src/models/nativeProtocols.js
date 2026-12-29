import { createHash, createHmac } from 'node:crypto';

function sha256Hex(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function hmacSha256(key, value) {
  return createHmac('sha256', key).update(value, 'utf8').digest();
}

export function signBedrockHeaders({ url, body, accessKeyId, secretAccessKey, region, nowMs }) {
  const parsed = new URL(url);
  const amzDate = new Date(nowMs).toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body);
  const canonicalHeaders =
    `content-type:application/json\n` +
    `host:${parsed.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [
    'POST',
    parsed.pathname,
    parsed.search ? parsed.search.slice(1) : '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');
  const credentialScope = `${dateStamp}/${region}/bedrock/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, 'bedrock');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');
  return {
    'content-type': 'application/json',
    'x-amz-date': amzDate,
    'x-amz-content-sha256': payloadHash,
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

export function buildProviderRequest({ name, base, model, apiKey, secretAccessKey, region, messages, temperature, maxTokens, json, nowMs }) {
  if (name === 'bedrock') {
    const targetModel = model;
    const systemMsgs = messages.filter((m) => m.role === 'system').map((m) => ({ text: String(m.content || '') }));
    const chatMsgs = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: [{ text: String(m.content || '') }] }));
    const body = JSON.stringify({
      ...(systemMsgs.length ? { system: systemMsgs } : {}),
      messages: chatMsgs.length ? chatMsgs : [{ role: 'user', content: [{ text: '' }] }],
      inferenceConfig: { maxTokens, temperature },
    });
    const path = `/model/${encodeURIComponent(targetModel)}/converse`;
    const headers = signBedrockHeaders({ url: `${base}${path}`, body, accessKeyId: apiKey, secretAccessKey, region, nowMs });
    return { path, body, headers, bearerKey: '' };
  }
  if (name === 'anthropic') {
    const systemText = messages.filter((m) => m.role === 'system').map((m) => String(m.content || '')).join('\n').trim();
    const chatMsgs = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') }));
    const body = JSON.stringify({
      model,
      max_tokens: maxTokens,
      ...(systemText ? { system: systemText } : {}),
      messages: chatMsgs.length ? chatMsgs : [{ role: 'user', content: '' }],
    });
    return { path: '/messages', body, headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }, bearerKey: '' };
  }
  const body = JSON.stringify({ model, messages, temperature, max_tokens: maxTokens, ...(json ? { response_format: { type: 'json_object' } } : {}) });
  return { path: '/chat/completions', body, headers: {}, bearerKey: apiKey };
}

export function extractGatewayReplyText(providerName, data) {
  if (providerName === 'bedrock') return (data?.output?.message?.content || []).map((c) => c.text || '').join('');
  if (providerName === 'anthropic') return (data?.content || []).map((c) => c.text || '').join('');
  return data?.choices?.[0]?.message?.content;
}

export function buildHealthSnapshot({ name, strategy, circuitState, keys, cooldowns, slotStats, stats, events, nowMs }) {
  let coolingSlots = 0;
  let quarantinedSlots = 0;
  for (const entry of cooldowns.values()) {
    if (entry.until > nowMs) {
      if (entry.quarantined) quarantinedSlots += 1;
      else coolingSlots += 1;
    }
  }
  const latencies = [...slotStats.values()].map((s) => s.emaLatencyMs).filter((v) => v !== null);
  const avgLatencyMs = latencies.length > 0 ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null;
  const total = stats.requests;
  return {
    name, strategy, circuitState,
    keyCount: keys.length, healthySlots: Math.max(0, keys.length - coolingSlots - quarantinedSlots),
    coolingSlots, quarantinedSlots, requests: total, successes: stats.successes, errors: stats.errors,
    rateLimits: stats.rateLimits, rotations: stats.rotations, proactiveRotations: stats.proactiveRotations,
    avgLatencyMs, successRatePct: total > 0 ? Math.round((stats.successes / total) * 100) : null,
    events: events.slice(0, 10),
  };
}
