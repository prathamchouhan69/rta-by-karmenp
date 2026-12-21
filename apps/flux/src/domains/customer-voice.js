// D11: Customer 360, Credit Guard & Lead Pipeline (comparison-only credit check, consent-gated greetings).
// D12: Voice & Field Mode EN/HI (Devanagari/spoken numbers, transcript confirm, tap required for money amounts).
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function buildCustomer360({
  customer = '',
  creditLimit = null,
  currentOutstanding = null,
  avgDelayDays = 0,
  disputesCount = 0,
  leadStage = 'qualified',
  whatsappConsent = false,
}) {
  const withinCredit = creditLimit != null && currentOutstanding != null
    ? Number(currentOutstanding) <= Number(creditLimit)
    : null;
  const healthScore = Math.max(0, Math.min(100, Math.round(100 - Number(avgDelayDays || 0) * 1.5 - Number(disputesCount || 0) * 15 - (withinCredit === false ? 20 : 0))));
  const validStages = ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost'];
  return {
    ok: true,
    domain: 'D11_customer360',
    customer,
    creditCheck: {
      creditLimitVerbatim: creditLimit != null ? String(creditLimit) : 'Not set',
      outstandingVerbatim: currentOutstanding != null ? String(currentOutstanding) : 'Not supplied',
      comparisonOnly: true,
      withinLimit: withinCredit,
    },
    estimate: true,
    relationshipHealthScore: healthScore,
    formula: 'clamp(0..100, 100 - avgDelayDays x 1.5 - disputes x 15 - creditBreachPenalty(20))',
    pipelineStage: validStages.includes(leadStage) ? leadStage : 'qualified',
    greetingAllowed: Boolean(whatsappConsent),
    greetingNote: whatsappConsent ? 'Draft greeting permitted; still requires G4 manual send.' : 'Greeting blocked — explicit customer consent not recorded.',
    gateRequired: 'G4',
  };
}

const DEVANAGARI_DIGITS = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };
const SPOKEN_UNITS = [
  [/(\d+(?:\.\d+)?)\s*(?:crore|cr|करोड़)/gi, (n) => n * 10000000],
  [/(\d+(?:\.\d+)?)\s*(?:lakh|lac|लाख)/gi, (n) => n * 100000],
  [/(\d+(?:\.\d+)?)\s*(?:thousand|hazaar|hazar|हज़ार|हजार)/gi, (n) => n * 1000],
];

export function parseVoiceFieldTranscript({ transcript = '', lang = 'en', backgroundRecording = false }) {
  if (backgroundRecording) {
    return { ok: false, error: 'Background recording is forbidden in Voice & Field Mode. Use push-to-talk only.' };
  }
  const normalizedDigits = String(transcript || '').replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] || d);
  const parsedAmounts = [];
  for (const [re, mult] of SPOKEN_UNITS) {
    let m;
    while ((m = re.exec(normalizedDigits)) !== null) {
      parsedAmounts.push({ raw: m[0], numericEstimate: r2(mult(Number(m[1]))), requiresTapConfirm: true });
    }
  }
  if (!parsedAmounts.length) {
    const plain = normalizedDigits.match(/\b\d+(?:,\d{2,3})*(?:\.\d+)?\b/g) || [];
    for (const p of plain) {
      parsedAmounts.push({ raw: p, numericEstimate: Number(p.replace(/,/g, '')), requiresTapConfirm: true });
    }
  }

  return {
    ok: true,
    domain: 'D12_voice_field',
    lang: lang === 'hi' ? 'hi' : 'en',
    mode: 'push_to_talk_only',
    backgroundRecording: false,
    transcriptVerbatim: String(transcript || ''),
    normalizedDigits,
    parsedAmounts,
    confirmTranscriptRequired: true,
    tapRequiredForMoney: parsedAmounts.length > 0,
    offlineQueueReady: true,
    note: 'Tap-to-confirm is required for every spoken money amount before drafting any document.',
  };
}
