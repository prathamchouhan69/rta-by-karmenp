// Environment-only configuration. Secrets never leave this module except through the objects built from it.
const num = (v, d) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) ? n : d; };
const flag = (v, d = false) => (v == null || v === '' ? d : /^(1|true|yes|on)$/i.test(String(v).trim()));
const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const isPlaceholder = (v, envKey) => {
  const t = String(v || '').trim();
  return !t || t.startsWith('replace-') || t === `MY_${envKey}` || t.startsWith(`MY_${envKey}_`);
};
const collectProviderKeys = (env, primaryEnvKey, extraEnvKeys = []) => {
  const out = [];
  const seen = new Set();
  const push = (raw, keyName) => {
    const t = String(raw || '').trim();
    if (!t || isPlaceholder(t, keyName) || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  };
  push(env[primaryEnvKey], primaryEnvKey);
  for (let i = 2; i <= 10; i++) push(env[`${primaryEnvKey}_${i}`], `${primaryEnvKey}_${i}`);
  if (env[`${primaryEnvKey}S`]) {
    for (const part of String(env[`${primaryEnvKey}S`]).split(/[,\s]+/)) push(part, primaryEnvKey);
  }
  for (const extra of extraEnvKeys) push(env[extra], extra);
  return Object.freeze(out);
};
const providerEntry = (env, baseEnvKey, defaultBase, keyEnvKey, extraKeyEnvs = []) => {
  const keys = collectProviderKeys(env, keyEnvKey, extraKeyEnvs);
  return Object.freeze({ base: env[baseEnvKey] || defaultBase, key: keys[0] || '', keys });
};

// Canonical 10-provider and unified 13-provider priorities (Flux provider names). Unconfigured providers are skipped cleanly.
export const TEN_PROVIDER_PRIORITY = Object.freeze([
  'openrouter', 'groq', 'google', 'cerebras', 'cloudflare', 'nvidia', 'sambanova', 'mistral', 'anthropic', 'bedrock',
]);
export const THIRTEEN_PROVIDER_PRIORITY = Object.freeze([
  'openrouter', 'groq', 'google', 'zai', 'cloudflare', 'sambanova', 'cerebras', 'nvidia', 'cohere', 'mistral', 'anthropic', 'bedrock', 'omniroute',
]);
const domainList = (v) => {
  const domains = list(v).map((domain) => domain.toLowerCase());
  const invalid = domains.filter((domain) => !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain));
  if (invalid.length) throw new Error('FLUX_BROWSER_ALLOWED_DOMAINS must contain exact public DNS hostnames (no wildcards, IPs, ports or paths)');
  if (domains.some((domain) => /\.(local|internal|test|example|invalid|localhost|onion|arpa)$/.test(domain) || /(^|\.)example\.(com|net|org)$/.test(domain))) {
    throw new Error('FLUX_BROWSER_ALLOWED_DOMAINS cannot include reserved or local hostnames');
  }
  return [...new Set(domains)];
};

export function loadConfig(env = process.env) {
  const errors = [];
  const secret = (k) => {
    const v = env[k] || '';
    if (v.length < 32) errors.push(`${k} must be set to a random value of at least 32 characters`);
    return v;
  };
  const authSecret = secret('FLUX_AUTH_SECRET');
  const approvalSecret = secret('FLUX_APPROVAL_SECRET');
  const auditKey = secret('FLUX_AUDIT_KEY');
  if (new Set([authSecret, approvalSecret, auditKey]).size < 3) errors.push('FLUX_AUTH_SECRET, FLUX_APPROVAL_SECRET and FLUX_AUDIT_KEY must all be different');

  const dc = env.ZOHO_DC || 'in';
  const creds = (p) => ({ clientId: env[`ZOHO_${p}_CLIENT_ID`] || '', clientSecret: env[`ZOHO_${p}_CLIENT_SECRET`] || '', refreshToken: env[`ZOHO_${p}_REFRESH_TOKEN`] || '' });
  const baseCreds = { clientId: env.ZOHO_CLIENT_ID || '', clientSecret: env.ZOHO_CLIENT_SECRET || '', refreshToken: env.ZOHO_REFRESH_TOKEN || '' };
  const complete = (c) => c.clientId && c.clientSecret && c.refreshToken;
  const readCreds = creds('READ');
  const read = {
    clientId: readCreds.clientId || baseCreds.clientId || '',
    clientSecret: readCreds.clientSecret || baseCreds.clientSecret || '',
    refreshToken: readCreds.refreshToken || baseCreds.refreshToken || '',
  };
  const writeCreds = creds('WRITE');
  const write = {
    clientId: writeCreds.clientId || baseCreds.clientId || read.clientId || '',
    clientSecret: writeCreds.clientSecret || baseCreds.clientSecret || read.clientSecret || '',
    refreshToken: writeCreds.refreshToken || baseCreds.refreshToken || read.refreshToken || '',
  };
  // Writes default to ON whenever Zoho org + credentials exist; set ZOHO_WRITE_ENABLED=false to opt out.
  // ZOHO_WRITE_* keys are optional overrides; by default writes reuse the Zoho OAuth credentials.
  const writeEnabled = flag(env.ZOHO_WRITE_ENABLED, Boolean(env.ZOHO_ORG_ID && complete(write)));
  if (writeEnabled && !complete(write)) errors.push('ZOHO_WRITE_ENABLED is on but Zoho write credentials are incomplete');
  if (writeEnabled && !env.ZOHO_ORG_ID) errors.push('ZOHO_ORG_ID is required for Zoho writes');

  const costPolicy = env.FLUX_COST_POLICY || 'free-only';
  if (!['free-only', 'paid-per-use'].includes(costPolicy)) errors.push('FLUX_COST_POLICY must be free-only or paid-per-use');

  if (errors.length) throw new Error('Invalid configuration:\n- ' + errors.join('\n- '));
  return Object.freeze({
    port: num(env.PORT, 8788),
    ownerId: env.FLUX_OWNER_ID || 'owner',
    dataDir: env.FLUX_DATA_DIR === 'memory' ? null : env.FLUX_DATA_DIR || './data',
    authSecret, approvalSecret, auditKey,
    allowedOrigins: list(env.FLUX_ALLOWED_ORIGINS),
    zoho: Object.freeze({
      orgId: env.ZOHO_ORG_ID || '',
      accountsBase: env.ZOHO_ACCOUNTS_BASE || `https://accounts.zoho.${dc}`,
      apiBase: env.ZOHO_API_BASE || `https://www.zohoapis.${dc}/books/v3`,
      read: Object.freeze(read), readConfigured: !!(env.ZOHO_ORG_ID && complete(read)),
      write: Object.freeze(write), writeEnabled: writeEnabled && Boolean(complete(write)),
    }),
    providers: Object.freeze({
      openrouter: providerEntry(env, 'OPENROUTER_BASE_URL', 'https://openrouter.ai/api/v1', 'OPENROUTER_API_KEY'),
      omniroute: providerEntry(env, 'OMNIROUTE_BASE_URL', '', 'OMNIROUTE_API_KEY'),
      groq: providerEntry(env, 'GROQ_BASE_URL', 'https://api.groq.com/openai/v1', 'GROQ_API_KEY'),
      google: providerEntry(env, 'GOOGLE_AI_BASE_URL', 'https://generativelanguage.googleapis.com/v1beta', 'GOOGLE_AI_API_KEY', ['GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3', 'GEMINI_API_KEY_4', 'GEMINI_API_KEYS']),
      zai: providerEntry(env, 'ZAI_BASE_URL', 'https://api.z.ai/api/paas/v4', 'ZAI_API_KEY'),
      mistral: providerEntry(env, 'MISTRAL_BASE_URL', 'https://api.mistral.ai/v1', 'MISTRAL_API_KEY'),
      deepseek: providerEntry(env, 'DEEPSEEK_BASE_URL', 'https://api.deepseek.com/v1', 'DEEPSEEK_API_KEY'),
      together: providerEntry(env, 'TOGETHER_AI_BASE_URL', 'https://api.together.xyz/v1', 'TOGETHER_AI_API_KEY'),
      cerebras: providerEntry(env, 'CEREBRAS_BASE_URL', 'https://api.cerebras.ai/v1', 'CEREBRAS_API_KEY'),
      cohere: providerEntry(env, 'COHERE_BASE_URL', 'https://api.cohere.ai/compatibility/v1', 'COHERE_API_KEY'),
      openai: providerEntry(env, 'OPENAI_BASE_URL', 'https://api.openai.com/v1', 'OPENAI_API_KEY'),
      anthropic: providerEntry(env, 'ANTHROPIC_BASE_URL', 'https://api.anthropic.com/v1', 'ANTHROPIC_API_KEY'),
      xai: providerEntry(env, 'XAI_BASE_URL', 'https://api.x.ai/v1', 'XAI_API_KEY'),
      perplexity: providerEntry(env, 'PERPLEXITY_BASE_URL', 'https://api.perplexity.ai', 'PERPLEXITY_API_KEY'),
      fireworks: providerEntry(env, 'FIREWORKS_BASE_URL', 'https://api.fireworks.ai/inference/v1', 'FIREWORKS_API_KEY'),
      sambanova: providerEntry(env, 'SAMBANOVA_BASE_URL', 'https://api.sambanova.ai/v1', 'SAMBANOVA_API_KEY'),
      nvidia: providerEntry(env, 'NVIDIA_BASE_URL', 'https://integrate.api.nvidia.com/v1', 'NVIDIA_API_KEY', ['NVIDIA_NIM_API_KEYS', 'NVIDIA_NIM_API_KEY']),
      cloudflare: providerEntry(env, 'CLOUDFLARE_BASE_URL', `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID || ''}/ai/v1`, 'CLOUDFLARE_API_TOKEN'),
      // Amazon Bedrock (SigV4) is served by src/lib/ten-provider-router.ts (both 10- and 13-provider pools).
      huggingface: providerEntry(env, 'HF_BASE_URL', 'https://router.huggingface.co/v1', 'HF_TOKEN'),
      moonshot: providerEntry(env, 'MOONSHOT_BASE_URL', 'https://api.moonshot.ai/v1', 'MOONSHOT_API_KEY'),
      dashscope: providerEntry(env, 'DASHSCOPE_BASE_URL', 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', 'DASHSCOPE_API_KEY'),
      siliconflow: providerEntry(env, 'SILICONFLOW_BASE_URL', 'https://api.siliconflow.com/v1', 'SILICONFLOW_API_KEY'),
      novita: providerEntry(env, 'NOVITA_BASE_URL', 'https://api.novita.ai/v3/openai', 'NOVITA_API_KEY'),
      ai21: providerEntry(env, 'AI21_BASE_URL', 'https://api.ai21.com/studio/v1', 'AI21_API_KEY'),
      deepinfra: providerEntry(env, 'DEEPINFRA_BASE_URL', 'https://api.deepinfra.com/v1/openai', 'DEEPINFRA_API_KEY'),
      sarvam: providerEntry(env, 'SARVAM_BASE_URL', 'https://api.sarvam.ai/v1', 'SARVAM_API_KEY'),
    }),
    costPolicy,
    allowTrialProviders: (env.NODE_ENV || '').toLowerCase() !== 'production' || flag(env.ALLOW_TRIAL_PROVIDERS, false),
    providerPriority: env.FLUX_PROVIDER_MODE === '10' ? TEN_PROVIDER_PRIORITY : THIRTEEN_PROVIDER_PRIORITY,
    tenProviderPriority: TEN_PROVIDER_PRIORITY,
    thirteenProviderPriority: THIRTEEN_PROVIDER_PRIORITY,
    freeDailyCap: env.FLUX_FREE_DAILY_CAP ? num(env.FLUX_FREE_DAILY_CAP, null) : null,
    briefingReserve: num(env.FLUX_BRIEFING_RESERVE, 5),
    briefingEnabled: flag(env.FLUX_BRIEFING_ENABLED, true),
    briefingHour: num(env.FLUX_BRIEFING_HOUR_IST, 8),
    browserAllowedDomains: Object.freeze(domainList(env.FLUX_BROWSER_ALLOWED_DOMAINS)),
  });
}

// Safe to log or return from /health: says what is configured, never what the secrets are.
export function describeConfig(c) {
  const activeProviders = Object.values(c.providers).filter((p) => !!p.key || (p.base && !p.base.startsWith('https://openrouter.ai') && p === c.providers.omniroute)).length;
  return {
    zohoRead: c.zoho.readConfigured, zohoWrite: c.zoho.writeEnabled, zohoApi: c.zoho.apiBase,
    openrouter: !!c.providers.openrouter.key, omniroute: !!c.providers.omniroute.base,
    providersConfigured: activeProviders,
    costPolicy: c.costPolicy, briefing: c.briefingEnabled, persistent: !!c.dataDir,
    browserRead: c.browserAllowedDomains.length > 0,
  };
}
