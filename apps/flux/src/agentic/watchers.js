// P2: Deterministic watchers and 7-field insight alerts with cooldown, quiet hours, and daily cap.
import { newId } from '../util/ids.js';
import { istDate } from '../util/time.js';
import { isQuietHoursIst } from './policies.js';

export const DAILY_ALERT_CAP = 8;

export const BUILT_IN_WATCHERS = Object.freeze([
  { id: 'watch_overdue_invoice', name: 'Overdue invoice threshold', severity: 'high', cooldownHours: 24, enabled: true },
  { id: 'watch_unbilled_challan', name: 'Unbilled challan > 7 days', severity: 'medium', cooldownHours: 24, enabled: true },
  { id: 'watch_tender_deadline', name: 'Tender closing within 72h', severity: 'critical', cooldownHours: 6, enabled: true },
  { id: 'watch_fleet_doc_expiry', name: 'Truck document expiry < 30 days', severity: 'high', cooldownHours: 48, enabled: true },
  { id: 'watch_gst_deadline', name: 'Owner-confirmed GST due date', severity: 'critical', cooldownHours: 24, enabled: true },
  { id: 'watch_low_cash', name: 'Cash runway alert', severity: 'critical', cooldownHours: 12, enabled: true },
  { id: 'watch_price_spike', name: 'Material rate spike', severity: 'medium', cooldownHours: 24, enabled: true },
  { id: 'watch_stale_rfq', name: 'Stale vendor RFQ', severity: 'low', cooldownHours: 48, enabled: true },
  { id: 'watch_stale_lead', name: 'Inactive sales lead', severity: 'low', cooldownHours: 48, enabled: true },
  { id: 'watch_missing_gstin', name: 'Missing GSTIN / HSN', severity: 'medium', cooldownHours: 24, enabled: true },
]);

export function buildInsightAlert({ watcherId, severity, title, evidence, source, whyNow, suggestedAction, confidence, missingData }) {
  return {
    id: newId('alrt'),
    watcherId,
    severity: ['critical', 'high', 'medium', 'low'].includes(severity) ? severity : 'medium',
    title: String(title || 'Watcher alert').slice(0, 140),
    evidence: String(evidence || 'No evidence recorded').slice(0, 280),
    source: String(source || 'Deterministic watcher').slice(0, 120),
    whyNow: String(whyNow || 'Threshold crossed').slice(0, 180),
    suggestedAction: String(suggestedAction || 'Review and confirm next step').slice(0, 220),
    confidence: ['high', 'medium', 'low'].includes(confidence) ? confidence : 'medium',
    missingData: Array.isArray(missingData) ? missingData.map(String) : missingData ? [String(missingData)] : [],
    status: 'open',
  };
}

export class WatchersEngine {
  constructor({ store, audit, flags, now = () => new Date() }) {
    this.rulesCol = store.collection('agentic_watchers');
    this.alertsCol = store.collection('agentic_alerts');
    this.audit = audit;
    this.flags = flags;
    this.now = now;
  }

  listRules() {
    const saved = this.rulesCol.all();
    if (saved.length) return saved;
    for (const r of BUILT_IN_WATCHERS) this.rulesCol.put(r.id, r);
    return structuredClone(BUILT_IN_WATCHERS);
  }

  listAlerts(status = null) {
    const all = this.alertsCol.all().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return status ? all.filter((a) => a.status === status) : all;
  }

  #countToday(day) {
    return this.alertsCol.all().filter((a) => a.dateIst === day).length;
  }

  #inCooldown(watcherId, dedupKey, cooldownHours) {
    const cutoff = this.now().getTime() - cooldownHours * 3600000;
    return this.alertsCol.all().some(
      (a) => a.watcherId === watcherId && a.dedupKey === dedupKey && Date.parse(a.createdAt) >= cutoff,
    );
  }

  tick(events = [], { dryRun = false, actor = 'watcher-tick' } = {}) {
    if (!dryRun) {
      this.flags.requireFlag('watchers');
      this.flags.assertNotPaused('watchers');
    }
    const rules = new Map(this.listRules().map((r) => [r.id, r]));
    const nowDt = this.now();
    const day = istDate(nowDt);
    const quiet = isQuietHoursIst(nowDt);
    let todayCount = this.#countToday(day);
    const created = [];
    const suppressed = [];

    for (const ev of events) {
      const rule = rules.get(ev.watcherId);
      if (!rule || !rule.enabled) {
        suppressed.push({ watcherId: ev.watcherId, reason: 'rule_disabled_or_unknown' });
        continue;
      }
      const severity = ev.severity || rule.severity;
      const dedupKey = String(ev.dedupKey || `${ev.watcherId}:${ev.title || ''}`).slice(0, 120);
      if (quiet && severity !== 'critical') {
        suppressed.push({ watcherId: ev.watcherId, dedupKey, reason: 'quiet_hours_ist' });
        continue;
      }
      if (this.#inCooldown(ev.watcherId, dedupKey, rule.cooldownHours || 24)) {
        suppressed.push({ watcherId: ev.watcherId, dedupKey, reason: 'cooldown_dedup' });
        continue;
      }
      if (todayCount >= DAILY_ALERT_CAP) {
        suppressed.push({ watcherId: ev.watcherId, dedupKey, reason: 'daily_cap_reached' });
        continue;
      }
      const alert = {
        ...buildInsightAlert({ ...ev, severity }),
        dedupKey,
        dateIst: day,
        dryRun,
        createdAt: nowDt.toISOString(),
      };
      if (!dryRun) {
        this.alertsCol.put(alert.id, alert);
        this.audit.append({ actor: actor.id || actor, action: 'watcher.alert_created', data: { id: alert.id, watcherId: alert.watcherId, severity: alert.severity } });
      }
      created.push(alert);
      todayCount += 1;
    }

    return {
      ok: true,
      dryRun,
      tickIntervalMin: 5,
      quietHoursIst: quiet,
      dailyCap: DAILY_ALERT_CAP,
      created,
      suppressed,
    };
  }

  dismissAlert(id, actor) {
    const a = this.alertsCol.get(id);
    if (!a) throw Object.assign(new Error('Alert not found'), { status: 404, code: 'NOT_FOUND' });
    a.status = 'dismissed';
    a.dismissedBy = actor.id || actor;
    a.dismissedAt = this.now().toISOString();
    this.alertsCol.put(id, a);
    this.audit.append({ actor: actor.id || actor, action: 'watcher.alert_dismissed', data: { id } });
    return a;
  }
}
