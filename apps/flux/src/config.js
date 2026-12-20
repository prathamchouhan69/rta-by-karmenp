// Environment-only configuration. Secrets never leave this module except through the objects built from it.
const num = (v, d) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) ? n : d; };
const flag = (v, d = false) => (v == null || v === '' ? d : /^(1|true|yes|on)$/i.test(String(v).trim()));
const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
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
  const complete = (c) => c.clientId && c.clientSecret && c.refreshToken;
  const writeEnabled = flag(env.ZOHO_WRITE_ENABLED);
  const write = creds('WRITE');
  if (writeEnabled && !complete(write)) errors.push('ZOHO_WRITE_ENABLED is on but the separate ZOHO_WRITE_* credentials are incomplete');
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
      read: Object.freeze(creds('READ')), readConfigured: !!(env.ZOHO_ORG_ID && complete(creds('READ'))),
      write: Object.freeze(write), writeEnabled: writeEnabled && complete(write),
    }),
    providers: Object.freeze({
      openrouter: Object.freeze({ base: env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1', key: env.OPENROUTER_API_KEY || '' }),
      omniroute: Object.freeze({ base: env.OMNIROUTE_BASE_URL || '', key: env.OMNIROUTE_API_KEY || '' }),
      groq: Object.freeze({ base: env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1', key: env.GROQ_API_KEY || '' }),
      google: Object.freeze({ base: env.GOOGLE_AI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta', key: env.GOOGLE_AI_API_KEY || '' }),
      mistral: Object.freeze({ base: env.MISTRAL_BASE_URL || 'https://api.mistral.ai/v1', key: env.MISTRAL_API_KEY || '' }),
      deepseek: Object.freeze({ base: env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1', key: env.DEEPSEEK_API_KEY || '' }),
      together: Object.freeze({ base: env.TOGETHER_AI_BASE_URL || 'https://api.together.xyz/v1', key: env.TOGETHER_AI_API_KEY || '' }),
      cerebras: Object.freeze({ base: env.CEREBRAS_BASE_URL || 'https://api.cerebras.ai/v1', key: env.CEREBRAS_API_KEY || '' }),
      cohere: Object.freeze({ base: env.COHERE_BASE_URL || 'https://api.cohere.ai/compatibility/v1', key: env.COHERE_API_KEY || '' }),
      openai: Object.freeze({ base: env.OPENAI_BASE_URL || 'https://api.openai.com/v1', key: env.OPENAI_API_KEY || '' }),
      anthropic: Object.freeze({ base: env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com/v1', key: env.ANTHROPIC_API_KEY || '' }),
      xai: Object.freeze({ base: env.XAI_BASE_URL || 'https://api.x.ai/v1', key: env.XAI_API_KEY || '' }),
      perplexity: Object.freeze({ base: env.PERPLEXITY_BASE_URL || 'https://api.perplexity.ai', key: env.PERPLEXITY_API_KEY || '' }),
      fireworks: Object.freeze({ base: env.FIREWORKS_BASE_URL || 'https://api.fireworks.ai/inference/v1', key: env.FIREWORKS_API_KEY || '' }),
      sambanova: Object.freeze({ base: env.SAMBANOVA_BASE_URL || 'https://api.sambanova.ai/v1', key: env.SAMBANOVA_API_KEY || '' }),
      nvidia: Object.freeze({ base: env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1', key: env.NVIDIA_API_KEY || '' }),
      huggingface: Object.freeze({ base: env.HF_BASE_URL || 'https://router.huggingface.co/v1', key: env.HF_TOKEN || '' }),
      moonshot: Object.freeze({ base: env.MOONSHOT_BASE_URL || 'https://api.moonshot.ai/v1', key: env.MOONSHOT_API_KEY || '' }),
      dashscope: Object.freeze({ base: env.DASHSCOPE_BASE_URL || 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', key: env.DASHSCOPE_API_KEY || '' }),
      siliconflow: Object.freeze({ base: env.SILICONFLOW_BASE_URL || 'https://api.siliconflow.com/v1', key: env.SILICONFLOW_API_KEY || '' }),
      novita: Object.freeze({ base: env.NOVITA_BASE_URL || 'https://api.novita.ai/v3/openai', key: env.NOVITA_API_KEY || '' }),
      ai21: Object.freeze({ base: env.AI21_BASE_URL || 'https://api.ai21.com/studio/v1', key: env.AI21_API_KEY || '' }),
      deepinfra: Object.freeze({ base: env.DEEPINFRA_BASE_URL || 'https://api.deepinfra.com/v1/openai', key: env.DEEPINFRA_API_KEY || '' }),
      sarvam: Object.freeze({ base: env.SARVAM_BASE_URL || 'https://api.sarvam.ai/v1', key: env.SARVAM_API_KEY || '' }),
    }),
    costPolicy,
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
