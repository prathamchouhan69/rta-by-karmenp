export type LiveTopic =
  | 'alerts'
  | 'approvals'
  | 'missions'
  | 'briefing'
  | 'invoices'
  | 'collections'
  | 'trips'
  | 'leads'
  | 'plan'
  | 'incidents'
  | 'anomalies'
  | 'deviations'
  | 'docs'
  | 'inbox'
  | 'ladder'
  | 'health'
  | 'zoho';

export type LiveRole = 'owner' | 'accountant' | 'staff' | 'viewer';

export interface LiveEvent<T = unknown> {
  id: number;
  topic: LiveTopic;
  kind: 'created' | 'updated' | 'deleted' | 'status' | 'snapshot';
  serverTs: string;
  serverMs: number;
  source: 'flux' | 'zoho' | 'system' | 'agent';
  payload: T;
}

const ROLE_TOPICS: Record<LiveRole, Set<LiveTopic>> = {
  owner: new Set<LiveTopic>([
    'alerts', 'approvals', 'missions', 'briefing', 'invoices', 'collections',
    'trips', 'leads', 'plan', 'incidents', 'anomalies', 'deviations',
    'docs', 'inbox', 'ladder', 'health', 'zoho',
  ]),
  accountant: new Set<LiveTopic>([
    'alerts', 'approvals', 'briefing', 'invoices', 'collections',
    'anomalies', 'deviations', 'docs', 'ladder', 'health', 'zoho',
  ]),
  staff: new Set<LiveTopic>([
    'alerts', 'missions', 'trips', 'leads', 'plan', 'docs', 'inbox', 'ladder', 'health',
  ]),
  viewer: new Set<LiveTopic>([
    'briefing', 'ladder', 'health',
  ]),
};

export function roleCanReadTopic(role: LiveRole, topic: LiveTopic): boolean {
  return ROLE_TOPICS[role]?.has(topic) ?? false;
}

export function normalizeRole(raw: unknown): LiveRole {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'owner' || s === 'accountant' || s === 'staff' || s === 'viewer') return s;
  return 'owner';
}

type Subscriber = (event: LiveEvent) => void;

export class LiveEventBus {
  private seq = 0;
  private readonly bufferSize: number;
  private readonly ring: LiveEvent[] = [];
  private readonly subscribers = new Set<{
    fn: Subscriber;
    role: LiveRole;
    topics: Set<LiveTopic> | null;
  }>();
  private readonly nowFn: () => number;

  constructor(options?: { bufferSize?: number; now?: () => number }) {
    this.bufferSize = Math.max(50, options?.bufferSize ?? 500);
    this.nowFn = options?.now ?? (() => Date.now());
  }

  public getLastEventId(): number {
    return this.seq;
  }

  public publish<T>(input: {
    topic: LiveTopic;
    kind: LiveEvent['kind'];
    source: LiveEvent['source'];
    payload: T;
  }): LiveEvent<T> {
    const serverMs = this.nowFn();
    this.seq += 1;
    const event: LiveEvent<T> = {
      id: this.seq,
      topic: input.topic,
      kind: input.kind,
      serverTs: new Date(serverMs).toISOString(),
      serverMs,
      source: input.source,
      payload: input.payload,
    };
    this.ring.push(event);
    if (this.ring.length > this.bufferSize) {
      this.ring.splice(0, this.ring.length - this.bufferSize);
    }

    for (const sub of this.subscribers) {
      if (!roleCanReadTopic(sub.role, event.topic)) continue;
      if (sub.topics && !sub.topics.has(event.topic)) continue;
      try {
        sub.fn(event);
      } catch {
        // Never allow one broken subscriber to disrupt others
      }
    }
    return event;
  }

  public getSince(lastEventId: number, role: LiveRole, topics?: LiveTopic[]): LiveEvent[] {
    const topicSet = topics && topics.length > 0 ? new Set(topics) : null;
    return this.ring.filter((ev) => {
      if (ev.id <= lastEventId) return false;
      if (!roleCanReadTopic(role, ev.topic)) return false;
      if (topicSet && !topicSet.has(ev.topic)) return false;
      return true;
    });
  }

  public hasGap(lastEventId: number): boolean {
    if (lastEventId <= 0 || this.ring.length === 0) return false;
    return lastEventId < this.ring[0]!.id - 1;
  }

  public subscribe(
    role: LiveRole,
    topics: LiveTopic[] | null,
    fn: Subscriber,
  ): () => void {
    const entry = {
      fn,
      role,
      topics: topics && topics.length > 0 ? new Set(topics) : null,
    };
    this.subscribers.add(entry);
    return () => {
      this.subscribers.delete(entry);
    };
  }

  public getStats() {
    return {
      lastEventId: this.seq,
      bufferedCount: this.ring.length,
      bufferSize: this.bufferSize,
      subscriberCount: this.subscribers.size,
      serverTs: new Date(this.nowFn()).toISOString(),
    };
  }
}

export function estimateClockOffsetMs(serverMs: number, clientReceiveMs: number, rttMs = 0): number {
  return Math.round(serverMs - (clientReceiveMs - rttMs / 2));
}

export function formatFreshnessAge(ageMs: number, lang: 'en' | 'hi' = 'en'): string {
  const sec = Math.max(0, Math.floor(ageMs / 1000));
  if (sec < 5) return lang === 'hi' ? 'अभी-अभी' : 'just now';
  if (sec < 60) return lang === 'hi' ? `${sec} सेकंड पहले` : `${sec} s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return lang === 'hi' ? `${min} मिनट पहले` : `${min} min ago`;
  const hr = Math.floor(min / 60);
  return lang === 'hi' ? `${hr} घंटे पहले` : `${hr} hr ago`;
}

let singletonBus: LiveEventBus | null = null;
export function getLiveEventBus(): LiveEventBus {
  if (!singletonBus) singletonBus = new LiveEventBus();
  return singletonBus;
}
