// P5: Playbook memory — learns only after 3 identical corrections, blocks D3, flags contradictions, requires G1 approval.
import { newId } from '../util/ids.js';
import { redactText } from '../util/redact.js';
import { addDays, istDate } from '../util/time.js';

const httpErr = (status, code, message) => Object.assign(new Error(message), { status, code });

export class PlaybookMemory {
  constructor({ store, audit, flags, now = () => new Date() }) {
    this.corrections = store.collection('playbook_corrections');
    this.proposals = store.collection('playbook_proposals');
    this.rules = store.collection('playbook_rules');
    this.audit = audit;
    this.flags = flags;
    this.now = now;
  }

  recordCorrection({ scope, key, value, source = 'owner-correction', actor }) {
    this.flags.requireFlag('playbook_memory');
    const cleanKey = String(key || '').trim();
    const cleanVal = String(value || '').trim();
    if (!cleanKey || !cleanVal) throw httpErr(422, 'MISSING_FIELD', 'key and value are required');

    const red = redactText(`${cleanKey} ${cleanVal}`);
    if (red.found.length > 0) {
      throw httpErr(422, 'D3_BLOCKED', `Sensitive data (${red.found.join(', ')}) cannot be stored in Playbook memory.`);
    }

    const bucketId = `${String(scope || 'general').toLowerCase()}::${cleanKey.toLowerCase()}::${cleanVal.toLowerCase()}`;
    const existing = this.corrections.get(bucketId) || {
      id: bucketId,
      scope: String(scope || 'general').toLowerCase(),
      key: cleanKey,
      value: cleanVal,
      count: 0,
      sources: [],
      updatedAt: this.now().toISOString(),
    };
    existing.count += 1;
    existing.sources.push({ source, actor: actor.id || actor, at: this.now().toISOString() });
    existing.updatedAt = this.now().toISOString();
    this.corrections.put(bucketId, existing);

    let proposal = null;
    if (existing.count >= 3) {
      const contradictions = this.rules
        .all()
        .filter((r) => r.scope === existing.scope && r.key.toLowerCase() === cleanKey.toLowerCase() && r.value.toLowerCase() !== cleanVal.toLowerCase());
      const propId = `pbp_${existing.id.replace(/[^a-z0-9]+/gi, '_').slice(0, 32)}`;
      proposal = this.proposals.get(propId) || {
        id: propId,
        scope: existing.scope,
        key: cleanKey,
        value: cleanVal,
        provenance: existing.sources.slice(-3),
        confidence: existing.count >= 5 ? 'high' : 'medium',
        expiresOn: addDays(istDate(this.now()), 90),
        status: 'pending_g1',
        contradictsRuleIds: contradictions.map((c) => c.id),
        createdAt: this.now().toISOString(),
      };
      this.proposals.put(propId, proposal);
      this.audit.append({ actor: actor.id || actor, action: 'playbook.proposed', data: { id: propId, scope: existing.scope, contradictions: proposal.contradictsRuleIds.length } });
    }
    return { recorded: true, count: existing.count, proposalCreated: Boolean(proposal), proposal };
  }

  approveProposal(proposalId, actor) {
    this.flags.requireFlag('playbook_memory');
    const p = this.proposals.get(proposalId);
    if (!p) throw httpErr(404, 'NOT_FOUND', 'Playbook proposal not found');
    p.status = 'approved';
    p.approvedBy = actor.id || actor;
    p.approvedAt = this.now().toISOString();
    this.proposals.put(proposalId, p);
    const rule = {
      id: newId('pbr'),
      scope: p.scope,
      key: p.key,
      value: p.value,
      provenance: p.provenance,
      confidence: p.confidence,
      expiresOn: p.expiresOn,
      contradictsRuleIds: p.contradictsRuleIds,
      approvedBy: p.approvedBy,
      approvedAt: p.approvedAt,
    };
    this.rules.put(rule.id, rule);
    this.audit.append({ actor: actor.id || actor, action: 'playbook.approved', data: { id: rule.id, scope: rule.scope } });
    return rule;
  }

  list() {
    return {
      rules: this.rules.all(),
      proposals: this.proposals.all(),
      correctionBuckets: this.corrections.all(),
    };
  }

  exportAll() {
    return {
      exportedAt: this.now().toISOString(),
      rules: this.rules.all(),
      proposals: this.proposals.all(),
    };
  }

  forgetAll(actor) {
    const counts = { rules: this.rules.size, proposals: this.proposals.size, corrections: this.corrections.size };
    for (const [k] of this.rules.entries()) this.rules.del(k);
    for (const [k] of this.proposals.entries()) this.proposals.del(k);
    for (const [k] of this.corrections.entries()) this.corrections.del(k);
    this.audit.append({ actor: actor.id || actor, action: 'playbook.forget_all', data: counts });
    return { cleared: true, counts };
  }
}
