import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { db, isPostgresConfigured } from './index.ts';
import {
  businessAiInsights,
  businessAuditLogs,
  businessDeals,
  businessGoals,
  businessKpiSnapshots,
  businessMeetings,
  businessNotifications,
  businessTasks,
  businessWorkspaces,
  operationalRecords,
  workspaceMembers,
} from './schema.ts';
import {
  canModifyOrRevokeMember,
  normalizeMemberRole,
  type MemberRole,
  type OperationalDomain,
} from '../lib/operations-engine.ts';
import { inrToPaiseBigIntStrict } from '../lib/paise-validation.ts';

export { isPostgresConfigured };

async function runDbQuery<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    console.error('Business OS database query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function ensureBusinessWorkspace(slug = 'karm-enterprises', name = 'Karm Enterprises', ownerUserId?: number) {
  return runDbQuery(async () => {
    const existing = await db
      .select()
      .from(businessWorkspaces)
      .where(and(eq(businessWorkspaces.slug, slug), isNull(businessWorkspaces.deletedAt)))
      .limit(1);
    if (existing[0]) return existing[0];

    const inserted = await db
      .insert(businessWorkspaces)
      .values({
        slug,
        name,
        ownerUserId: ownerUserId ?? null,
        industry: 'Infrastructure & EPC',
        currency: 'INR',
      })
      .returning();
    const row = inserted[0];
    if (!row) throw new Error('Failed to create business workspace');
    return row;
  });
}

export interface MeetingRecordInput {
  title: string;
  companyName?: string | null;
  rawNotes: string;
  summary: string;
  decisions: string[];
  extractedActions: Array<Record<string, unknown>>;
  risks: string[];
  meetingDate?: string | null;
}

export async function listBusinessMeetings(workspaceId: number) {
  return runDbQuery(() =>
    db
      .select()
      .from(businessMeetings)
      .where(and(eq(businessMeetings.workspaceId, workspaceId), isNull(businessMeetings.deletedAt)))
      .orderBy(desc(businessMeetings.createdAt))
      .limit(30),
  );
}

export async function createBusinessMeeting(workspaceId: number, input: MeetingRecordInput, actor = 'Operator') {
  return runDbQuery(() =>
    db.transaction(async (tx) => {
      const [created] = await tx
        .insert(businessMeetings)
        .values({
          workspaceId,
          title: input.title,
          companyName: input.companyName ?? null,
          rawNotes: input.rawNotes,
          summary: input.summary,
          decisions: input.decisions,
          extractedActions: input.extractedActions,
          risks: input.risks,
          approvalStatus: 'pending_review',
          meetingDate: input.meetingDate ?? new Date().toISOString().slice(0, 10),
        })
        .returning();

      if (!created) throw new Error('Failed to insert business meeting');

      await tx.insert(businessAuditLogs).values({
        workspaceId,
        actor,
        role: 'Owner',
        category: 'meeting',
        action: 'Meeting intelligence extracted',
        detail: `${input.title} (${input.extractedActions.length} staged actions)`,
        metadata: { meetingId: created.id },
      });

      return created;
    }),
  );
}

export async function approveBusinessMeeting(workspaceId: number, meetingId: number, actor = 'Operator') {
  return runDbQuery(() =>
    db.transaction(async (tx) => {
      const [updated] = await tx
        .update(businessMeetings)
        .set({ approvalStatus: 'approved', updatedAt: new Date() })
        .where(and(eq(businessMeetings.id, meetingId), eq(businessMeetings.workspaceId, workspaceId)))
        .returning();

      if (updated) {
        await tx.insert(businessAuditLogs).values({
          workspaceId,
          actor,
          role: 'Owner',
          category: 'meeting',
          action: 'Meeting actions approved',
          detail: updated.title,
          metadata: { meetingId },
        });
      }
      return updated ?? null;
    }),
  );
}

export async function recordAiInsight(
  workspaceId: number,
  input: {
    kind: 'qa' | 'anomaly' | 'forecast' | 'revision';
    title: string;
    body: string;
    severity?: string;
    confidenceScore?: number;
    epistemicStatus?: string;
    evidence?: string[];
  },
) {
  return runDbQuery(async () => {
    const [row] = await db
      .insert(businessAiInsights)
      .values({
        workspaceId,
        kind: input.kind,
        title: input.title,
        body: input.body,
        severity: input.severity ?? 'info',
        confidenceScore: input.confidenceScore ?? 78,
        epistemicStatus: input.epistemicStatus ?? 'inferred',
        evidence: input.evidence ?? [],
        status: 'active',
      })
      .returning();
    return row;
  });
}

export async function listBusinessOverviewFromDb(workspaceId: number) {
  return runDbQuery(async () => {
    const [goals, tasks, deals, meetings, insights, notifications, audits, kpis] = await Promise.all([
      db
        .select()
        .from(businessGoals)
        .where(and(eq(businessGoals.workspaceId, workspaceId), isNull(businessGoals.deletedAt)))
        .orderBy(desc(businessGoals.updatedAt))
        .limit(20),
      db
        .select()
        .from(businessTasks)
        .where(and(eq(businessTasks.workspaceId, workspaceId), isNull(businessTasks.deletedAt)))
        .orderBy(desc(businessTasks.updatedAt))
        .limit(40),
      db
        .select()
        .from(businessDeals)
        .where(and(eq(businessDeals.workspaceId, workspaceId), isNull(businessDeals.deletedAt)))
        .orderBy(desc(businessDeals.updatedAt))
        .limit(40),
      db
        .select()
        .from(businessMeetings)
        .where(and(eq(businessMeetings.workspaceId, workspaceId), isNull(businessMeetings.deletedAt)))
        .orderBy(desc(businessMeetings.createdAt))
        .limit(20),
      db
        .select()
        .from(businessAiInsights)
        .where(eq(businessAiInsights.workspaceId, workspaceId))
        .orderBy(desc(businessAiInsights.createdAt))
        .limit(20),
      db
        .select()
        .from(businessNotifications)
        .where(eq(businessNotifications.workspaceId, workspaceId))
        .orderBy(desc(businessNotifications.createdAt))
        .limit(20),
      db
        .select()
        .from(businessAuditLogs)
        .where(eq(businessAuditLogs.workspaceId, workspaceId))
        .orderBy(desc(businessAuditLogs.createdAt))
        .limit(30),
      db
        .select()
        .from(businessKpiSnapshots)
        .where(eq(businessKpiSnapshots.workspaceId, workspaceId))
        .orderBy(desc(businessKpiSnapshots.recordedAt))
        .limit(12),
    ]);

    return { goals, tasks, deals, meetings, insights, notifications, audits, kpis };
  });
}

export async function syncSnapshotToPostgres(
  workspaceId: number,
  payload: {
    actor: string;
    actorRole?: string | undefined;
    tasks?:
      | Array<{
          externalId: string;
          title: string;
          category?: string | undefined;
          priority?: number | undefined;
          completed?: boolean | undefined;
          assignedEmail?: string | undefined;
          dueDate?: string | undefined;
        }>
      | undefined;
    deals?:
      | Array<{
          externalId: string;
          companyName: string;
          title: string;
          segment?: string | undefined;
          stage: string;
          valueInr: number;
          probability: number;
          momentum?: string | undefined;
          nextStep?: string | undefined;
        }>
      | undefined;
    kpi?:
      | {
          periodKey: string;
          cashInr: number;
          receivablesInr: number;
          revenueInr: number;
          weightedPipelineInr: number;
          tasksCompleted: number;
          outreachSent: number;
          meetingsBooked: number;
        }
      | undefined;
  },
) {
  return runDbQuery(() =>
    db.transaction(async (tx) => {
      if (payload.kpi) {
        const cashPaise = inrToPaiseBigIntStrict(payload.kpi.cashInr, { fieldName: 'kpi.cashInr' });
        const receivablesPaise = inrToPaiseBigIntStrict(payload.kpi.receivablesInr, {
          fieldName: 'kpi.receivablesInr',
        });
        const revenuePaise = inrToPaiseBigIntStrict(payload.kpi.revenueInr, {
          fieldName: 'kpi.revenueInr',
        });
        const weightedPipelinePaise = inrToPaiseBigIntStrict(payload.kpi.weightedPipelineInr, {
          fieldName: 'kpi.weightedPipelineInr',
        });
        await tx.insert(businessKpiSnapshots).values({
          workspaceId,
          ...payload.kpi,
          cashPaise,
          receivablesPaise,
          revenuePaise,
          weightedPipelinePaise,
        });
      }

      if (payload.tasks && payload.tasks.length > 0) {
        for (const t of payload.tasks.slice(0, 40)) {
          const existing = await tx
            .select({ id: businessTasks.id })
            .from(businessTasks)
            .where(and(eq(businessTasks.workspaceId, workspaceId), eq(businessTasks.externalId, t.externalId)))
            .limit(1);
          if (existing[0]) {
            await tx
              .update(businessTasks)
              .set({
                title: t.title,
                completed: Boolean(t.completed),
                ...(t.assignedEmail !== undefined ? { assignedEmail: t.assignedEmail.trim().toLowerCase() || null } : {}),
                completedAt: t.completed ? new Date() : null,
                updatedAt: new Date(),
              })
              .where(eq(businessTasks.id, existing[0].id));
          } else {
            await tx.insert(businessTasks).values({
              workspaceId,
              externalId: t.externalId,
              title: t.title,
              category: t.category ?? 'strategy',
              priority: t.priority ?? 2,
              completed: Boolean(t.completed),
              assignedEmail: t.assignedEmail ? t.assignedEmail.trim().toLowerCase() : null,
              dueDate: t.dueDate ?? null,
            });
          }
        }
      }

      if (payload.deals && payload.deals.length > 0) {
        for (const d of payload.deals.slice(0, 40)) {
          const valuePaise = inrToPaiseBigIntStrict(d.valueInr, { fieldName: `deal.${d.externalId}.valueInr` });
          const existing = await tx
            .select({ id: businessDeals.id })
            .from(businessDeals)
            .where(and(eq(businessDeals.workspaceId, workspaceId), eq(businessDeals.externalId, d.externalId)))
            .limit(1);
          if (existing[0]) {
            await tx
              .update(businessDeals)
              .set({
                stage: d.stage,
                valueInr: d.valueInr,
                valuePaise,
                probability: d.probability,
                momentum: d.momentum ?? 'steady',
                nextStep: d.nextStep ?? null,
                updatedAt: new Date(),
              })
              .where(eq(businessDeals.id, existing[0].id));
          } else {
            await tx.insert(businessDeals).values({
              workspaceId,
              externalId: d.externalId,
              companyName: d.companyName,
              title: d.title,
              segment: d.segment ?? 'Mid-Market',
              stage: d.stage,
              valueInr: d.valueInr,
              valuePaise,
              probability: d.probability,
              momentum: d.momentum ?? 'steady',
              nextStep: d.nextStep ?? null,
            });
          }
        }
      }

      await tx.insert(businessAuditLogs).values({
        workspaceId,
        actor: payload.actor || 'Operator',
        role: payload.actorRole || 'Owner',
        category: 'sync',
        action: 'Workspace snapshot synced to PostgreSQL',
        detail: `${payload.tasks?.length ?? 0} tasks, ${payload.deals?.length ?? 0} deals synced (integer-paise validated)`,
      });

      return { syncedAt: new Date().toISOString() };
    }),
  );
}

// ---------------------------------------------------------------------------
// Operational Records Persistence (Invoices, Projects, Fleet, Materials, Gates, People, Clients, Documents)
// ---------------------------------------------------------------------------

export async function listOperationalRecords(workspaceId: number, domain?: OperationalDomain) {
  return runDbQuery(() => {
    const conditions = [
      eq(operationalRecords.workspaceId, workspaceId),
      isNull(operationalRecords.deletedAt),
    ];
    if (domain) conditions.push(eq(operationalRecords.domain, domain));
    return db
      .select()
      .from(operationalRecords)
      .where(and(...conditions))
      .orderBy(desc(operationalRecords.updatedAt))
      .limit(500);
  });
}

export async function upsertOperationalRecord(
  workspaceId: number,
  input: {
    domain: OperationalDomain;
    externalId: string;
    status?: string;
    payload: Record<string, unknown>;
    actor: string;
  },
) {
  return runDbQuery(() =>
    db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(operationalRecords)
        .where(
          and(
            eq(operationalRecords.workspaceId, workspaceId),
            eq(operationalRecords.domain, input.domain),
            eq(operationalRecords.externalId, input.externalId),
          ),
        )
        .limit(1);

      let record;
      if (existing[0]) {
        const [updated] = await tx
          .update(operationalRecords)
          .set({
            status: input.status ?? existing[0].status,
            payload: input.payload,
            updatedBy: input.actor,
            deletedAt: null,
            updatedAt: new Date(),
          })
          .where(eq(operationalRecords.id, existing[0].id))
          .returning();
        record = updated;
      } else {
        const [inserted] = await tx
          .insert(operationalRecords)
          .values({
            workspaceId,
            domain: input.domain,
            externalId: input.externalId,
            status: input.status ?? 'active',
            payload: input.payload,
            updatedBy: input.actor,
          })
          .returning();
        record = inserted;
      }

      await tx.insert(businessAuditLogs).values({
        workspaceId,
        actor: input.actor,
        role: 'Owner',
        category: input.domain,
        action: existing[0] ? `Updated ${input.domain} record` : `Created ${input.domain} record`,
        detail: `${input.domain}:${input.externalId}`,
        metadata: { domain: input.domain, externalId: input.externalId, status: input.status ?? 'active' },
      });

      return record;
    }),
  );
}

export async function softDeleteOperationalRecord(
  workspaceId: number,
  domain: OperationalDomain,
  externalId: string,
  actor = 'Operator',
) {
  return runDbQuery(() =>
    db.transaction(async (tx) => {
      const [updated] = await tx
        .update(operationalRecords)
        .set({ deletedAt: new Date(), updatedAt: new Date(), updatedBy: actor })
        .where(
          and(
            eq(operationalRecords.workspaceId, workspaceId),
            eq(operationalRecords.domain, domain),
            eq(operationalRecords.externalId, externalId),
          ),
        )
        .returning();

      if (updated) {
        await tx.insert(businessAuditLogs).values({
          workspaceId,
          actor,
          role: 'Owner',
          category: domain,
          action: `Archived ${domain} record`,
          detail: `${domain}:${externalId}`,
        });
      }
      return updated ?? null;
    }),
  );
}

// ---------------------------------------------------------------------------
// Multi-User Role-Based Access Control (workspace_members)
// ---------------------------------------------------------------------------

const DEFAULT_OWNER_EMAILS: string[] = (() => {
  const parsed = (process.env.KARM_OWNER_EMAIL ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length > 0
    ? parsed
    : ['prathamchouhan73@gmail.com', 'karmenterprises69@gmail.com'];
})();

export async function listWorkspaceMembers(workspaceId: number) {
  return runDbQuery(async () => {
    const existing = await db
      .select()
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, workspaceId), isNull(workspaceMembers.deletedAt)))
      .orderBy(asc(workspaceMembers.createdAt));

    if (existing.length > 0) return existing;

    // Auto-bootstrap initial owners so RBAC always has active owners
    const owners = await db
      .insert(workspaceMembers)
      .values(
        DEFAULT_OWNER_EMAILS.map((email) => ({
          workspaceId,
          email,
          displayName: email === 'karmenterprises69@gmail.com' ? 'Karm Enterprises' : 'Pratham Chouhan',
          role: 'owner',
          status: 'active',
          invitedBy: 'System Bootstrap',
          lastActiveAt: new Date(),
        })),
      )
      .returning();

    return owners;
  });
}

export async function getWorkspaceMemberByEmail(workspaceId: number, email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;
  return runDbQuery(async () => {
    const rows = await db
      .select()
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.email, normalizedEmail),
          eq(workspaceMembers.status, 'active'),
          isNull(workspaceMembers.deletedAt),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  });
}

export async function inviteWorkspaceMember(
  workspaceId: number,
  input: { email: string; displayName: string; role: MemberRole; invitedBy: string },
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const canonicalRole = normalizeMemberRole(input.role);
  return runDbQuery(() =>
    db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspaceId),
            eq(workspaceMembers.email, normalizedEmail),
          ),
        )
        .limit(1);

      let member;
      if (existing[0]) {
        const [updated] = await tx
          .update(workspaceMembers)
          .set({
            displayName: input.displayName.trim(),
            role: canonicalRole,
            status: 'active',
            deletedAt: null,
            updatedAt: new Date(),
          })
          .where(eq(workspaceMembers.id, existing[0].id))
          .returning();
        member = updated;
      } else {
        const [inserted] = await tx
          .insert(workspaceMembers)
          .values({
            workspaceId,
            email: normalizedEmail,
            displayName: input.displayName.trim(),
            role: canonicalRole,
            status: 'active',
            invitedBy: input.invitedBy,
            lastActiveAt: new Date(),
          })
          .returning();
        member = inserted;
      }

      await tx.insert(businessAuditLogs).values({
        workspaceId,
        actor: input.invitedBy,
        role: 'Owner',
        category: 'rbac',
        action: existing[0] ? 'Updated workspace member access' : 'Added workspace team member',
        detail: `${normalizedEmail} (${canonicalRole})`,
      });

      return member;
    }),
  );
}

export async function updateWorkspaceMember(
  workspaceId: number,
  memberId: number,
  patch: { role?: MemberRole | undefined; status?: 'active' | 'invited' | 'revoked' | undefined; actor: string },
) {
  const canonicalRole = patch.role ? normalizeMemberRole(patch.role) : undefined;
  return runDbQuery(() =>
    db.transaction(async (tx) => {
      const currentMembers = await tx
        .select()
        .from(workspaceMembers)
        .where(and(eq(workspaceMembers.workspaceId, workspaceId), isNull(workspaceMembers.deletedAt)));

      const guard = canModifyOrRevokeMember(currentMembers, memberId, canonicalRole, patch.status);
      if (!guard.ok) {
        return { ok: false as const, error: guard.reason || 'Operation not allowed.' };
      }

      const [updated] = await tx
        .update(workspaceMembers)
        .set({
          ...(canonicalRole ? { role: canonicalRole } : {}),
          ...(patch.status ? { status: patch.status } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(workspaceMembers.id, memberId), eq(workspaceMembers.workspaceId, workspaceId)))
        .returning();

      if (updated) {
        await tx.insert(businessAuditLogs).values({
          workspaceId,
          actor: patch.actor,
          role: 'Owner',
          category: 'rbac',
          action: 'Changed member role/status',
          detail: `${updated.email} -> ${updated.role} (${updated.status})`,
        });
      }

      return { ok: true as const, member: updated ?? null };
    }),
  );
}

export async function removeWorkspaceMember(workspaceId: number, memberId: number, actor = 'Owner') {
  return runDbQuery(() =>
    db.transaction(async (tx) => {
      const currentMembers = await tx
        .select()
        .from(workspaceMembers)
        .where(and(eq(workspaceMembers.workspaceId, workspaceId), isNull(workspaceMembers.deletedAt)));

      const guard = canModifyOrRevokeMember(currentMembers, memberId);
      if (!guard.ok) {
        return { ok: false as const, error: guard.reason || 'Operation not allowed.' };
      }

      const [removed] = await tx
        .update(workspaceMembers)
        .set({ status: 'revoked', deletedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(workspaceMembers.id, memberId), eq(workspaceMembers.workspaceId, workspaceId)))
        .returning();

      if (removed) {
        await tx.insert(businessAuditLogs).values({
          workspaceId,
          actor,
          role: 'Owner',
          category: 'rbac',
          action: 'Revoked workspace member',
          detail: removed.email,
        });
      }

      return { ok: true as const, removed: removed ?? null };
    }),
  );
}

