// P4: Versioned declarative policy engine with deny-by-default safety and dry-run previews.
import { redactText } from '../util/redact.js';
import { istDate } from '../util/time.js';

const httpErr = (status, code, message) => Object.assign(new Error(message), { status, code });

export const STARTER_RULES = Object.freeze([
  {
    id: 'pol_require_approval_write_send',
    name: 'No write or external send without approval',
    enabled: true,
    severity: 'critical',
    description: 'Every Zoho write (G2/G3) and external message send (G4) requires a valid single-use human approval.',
  },
  {
    id: 'pol_no_paid_call_unapproved',
    name: 'No paid model call without single-call approval',
    enabled: true,
    severity: 'critical',
    description: 'Free-only mode is enforced by default; paid calls require explicit single-call approval.',
  },
  {
    id: 'pol_floor_margin',
    name: 'No quote below configured floor margin',
    enabled: true,
    severity: 'high',
    description: 'Quotes below the owner-configured floor margin percentage are blocked until owner override.',
  },
  {
    id: 'pol_no_duplicate_invoice_ref',
    name: 'No duplicate invoice reference',
    enabled: true,
    severity: 'high',
    description: 'Proposals carrying an already-seen customer/vendor invoice reference are denied.',
  },
  {
    id: 'pol_quiet_hours_reminders',
    name: 'No reminder during quiet hours (22:00-07:00 IST)',
    enabled: true,
    severity: 'medium',
    description: 'Non-critical outbound reminders are held during quiet hours.',
  },
  {
    id: 'pol_no_d3_leak',
    name: 'Block D3 sensitive data from models and memory',
    enabled: true,
    severity: 'critical',
    description: 'PAN, Aadhaar, IFSC, account numbers, cards, and secrets cannot enter prompts, logs, or memory.',
  },
]);

export function isQuietHoursIst(date = new Date()) {
  const ist = new Date(date.getTime() + 330 * 60000);
  const hour = ist.getUTCHours();
  return hour >= 22 || hour < 7;
}

export class PolicyEngine {
  constructor({ store, audit, now = () => new Date() }) {
    this.col = store.collection('agentic_policies');
    this.audit = audit;
    this.now = now;
  }

  getBundle() {
    const saved = this.col.get('active');
    if (saved) return saved;
    const starter = {
      version: 1,
      floorMarginPct: null,
      knownInvoiceRefs: [],
      rules: structuredClone(STARTER_RULES),
      updatedAt: this.now().toISOString(),
      updatedBy: 'system-starter',
    };
    this.col.put('active', starter);
    return starter;
  }

  updateBundle({ rules, floorMarginPct, knownInvoiceRefs }, actor = 'owner') {
    const cur = this.getBundle();
    if (rules !== undefined) {
      if (!Array.isArray(rules) || rules.length === 0) {
        throw httpErr(422, 'INVALID_RULES', 'rules must be a non-empty array');
      }
      for (const r of rules) {
        if (!r || typeof r.id !== 'string' || typeof r.name !== 'string' || typeof r.enabled !== 'boolean') {
          throw httpErr(422, 'INVALID_RULE', 'Each rule requires string id, string name, and boolean enabled');
        }
      }
    }
    const next = {
      version: cur.version + 1,
      floorMarginPct: floorMarginPct === undefined ? cur.floorMarginPct : floorMarginPct === null ? null : Number(floorMarginPct),
      knownInvoiceRefs: Array.isArray(knownInvoiceRefs) ? knownInvoiceRefs.map((x) => String(x).trim()).filter(Boolean) : cur.knownInvoiceRefs,
      rules: rules ? rules.map((r) => ({ id: r.id, name: r.name, enabled: r.enabled, severity: r.severity || 'medium', description: String(r.description || '').slice(0, 240) })) : cur.rules,
      updatedAt: this.now().toISOString(),
      updatedBy: actor.id || actor,
    };
    this.col.put('active', next);
    this.audit.append({ actor: actor.id || actor, action: 'policy.updated', data: { version: next.version, ruleCount: next.rules.length } });
    return next;
  }

  evaluate(action = {}, { simulateCorrupt = false } = {}) {
    if (simulateCorrupt) {
      return {
        allow: false,
        verdict: 'deny',
        reason: 'Policy bundle unreadable or missing — deny-by-default engaged.',
        matchedRules: ['deny_by_default'],
        policyVersion: null,
        evaluatedAt: this.now().toISOString(),
      };
    }
    let bundle;
    try {
      bundle = this.getBundle();
      if (!bundle || !Array.isArray(bundle.rules)) throw new Error('missing rules');
    } catch {
      return {
        allow: false,
        verdict: 'deny',
        reason: 'Policy engine unavailable — deny-by-default engaged.',
        matchedRules: ['deny_by_default'],
        policyVersion: null,
        evaluatedAt: this.now().toISOString(),
      };
    }

    const active = new Map(bundle.rules.filter((r) => r.enabled).map((r) => [r.id, r]));
    const reasons = [];
    const matched = [];
    const isCritical = action.severity === 'critical';
    const payloadStr = JSON.stringify(action.payload || action || {});

    if (active.has('pol_no_d3_leak')) {
      const scan = redactText(payloadStr);
      if (scan.found.length > 0 && action.destination !== 'redacted-local') {
        matched.push('pol_no_d3_leak');
        reasons.push(`Blocked D3 sensitive data types: ${scan.found.join(', ')}.`);
      }
    }

    if (active.has('pol_require_approval_write_send')) {
      const needsApproval = ['write', 'external', 'send'].includes(action.riskClass) || /^zoho\.|send|email|whatsapp/i.test(String(action.kind || ''));
      if (needsApproval && !action.approved) {
        matched.push('pol_require_approval_write_send');
        reasons.push('Requires valid single-use human approval before writing or sending.');
      }
    }

    if (active.has('pol_no_paid_call_unapproved') && action.paidModel && !action.paidCallApproved) {
      matched.push('pol_no_paid_call_unapproved');
      reasons.push('Paid model call blocked under free-only policy without single-call approval.');
    }

    if (active.has('pol_floor_margin') && action.marginPct != null) {
      if (bundle.floorMarginPct == null) {
        matched.push('pol_floor_margin');
        reasons.push('Owner floor margin is not configured yet — quote held for review.');
      } else if (Number(action.marginPct) < Number(bundle.floorMarginPct)) {
        matched.push('pol_floor_margin');
        reasons.push(`Margin ${action.marginPct}% is below floor ${bundle.floorMarginPct}%.`);
      }
    }

    if (active.has('pol_no_duplicate_invoice_ref') && action.invoiceRef) {
      const ref = String(action.invoiceRef).trim().toLowerCase();
      if ((bundle.knownInvoiceRefs || []).some((x) => x.toLowerCase() === ref)) {
        matched.push('pol_no_duplicate_invoice_ref');
        reasons.push(`Duplicate invoice reference detected: ${action.invoiceRef}.`);
      }
    }

    if (active.has('pol_quiet_hours_reminders') && action.isReminder && !isCritical) {
      const ts = action.at ? new Date(action.at) : this.now();
      if (isQuietHoursIst(ts)) {
        matched.push('pol_quiet_hours_reminders');
        reasons.push('Non-critical reminder held during quiet hours (22:00-07:00 IST).');
      }
    }

    return {
      allow: reasons.length === 0,
      verdict: reasons.length === 0 ? 'allow' : 'deny',
      reasons,
      matchedRules: matched,
      policyVersion: bundle.version,
      dateIst: istDate(this.now()),
      evaluatedAt: this.now().toISOString(),
    };
  }

  dryRunProposal(proposal, opts = {}) {
    if (!proposal) throw httpErr(404, 'NOT_FOUND', 'Proposal not found');
    const decision = this.evaluate(
      {
        kind: proposal.kind,
        riskClass: proposal.gate === 'G4' ? 'external' : proposal.gate === 'G2' || proposal.gate === 'G3' ? 'write' : 'draft',
        approved: proposal.status === 'approved',
        payload: proposal.payload,
        invoiceRef: proposal.payload?.invoiceRef || proposal.payload?.reference_number || null,
        marginPct: proposal.payload?.marginPct ?? null,
        isReminder: /remind|collection/i.test(String(proposal.kind || '')),
        paidModel: Boolean(proposal.payload?.paidModel),
        paidCallApproved: Boolean(proposal.payload?.paidCallApproved),
        ...opts,
      },
      { simulateCorrupt: Boolean(opts.simulateCorrupt) },
    );
    return {
      proposalId: proposal.id,
      dryRun: true,
      executed: false,
      wouldRun: decision.allow,
      gateRequired: proposal.gate,
      fieldsChanged: Object.keys(proposal.payload || {}),
      decision,
      note: 'Dry-run only. No Zoho record, message, or ledger value was modified.',
    };
  }
}
