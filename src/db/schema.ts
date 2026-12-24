import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const workspacePins = pgTable('workspace_pins', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  service: text('service').notNull(),
  externalId: text('external_id').notNull(),
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  url: text('url'),
  metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const workspaceNotes = pgTable('workspace_notes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  tag: text('tag').default('general').notNull(),
  pinned: boolean('pinned').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const workspaceActivity = pgTable('workspace_activity', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  service: text('service').notNull(),
  action: text('action').notNull(),
  targetLabel: text('target_label').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// ---------------------------------------------------------------------------
// Additive Unified Business OS Tables (Normalized, Indexed, Soft-Deletable)
// ---------------------------------------------------------------------------

export const businessWorkspaces = pgTable(
  'business_workspaces',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    ownerUserId: integer('owner_user_id').references(() => users.id, { onDelete: 'set null' }),
    industry: text('industry').default('Infrastructure & EPC').notNull(),
    currency: text('currency').default('INR').notNull(),
    settings: jsonb('settings').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [index('idx_business_workspaces_owner').on(table.ownerUserId)],
);

export const businessGoals = pgTable(
  'business_goals',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    externalId: text('external_id').notNull(),
    horizon: text('horizon').notNull(), // annual | quarterly | monthly | weekly
    title: text('title').notNull(),
    targetValue: doublePrecision('target_value').default(0).notNull(),
    actualValue: doublePrecision('actual_value').default(0).notNull(),
    targetPaise: bigint('target_paise', { mode: 'bigint' }).default(sql`0`).notNull(),
    actualPaise: bigint('actual_paise', { mode: 'bigint' }).default(sql`0`).notNull(),
    unit: text('unit').default('INR').notNull(),
    status: text('status').default('on_track').notNull(),
    ownerName: text('owner_name').default('Operator').notNull(),
    dueDate: text('due_date'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_business_goals_workspace').on(table.workspaceId),
    index('idx_business_goals_horizon').on(table.workspaceId, table.horizon),
    uniqueIndex('uq_business_goals_ws_ext').on(table.workspaceId, table.externalId),
    check('chk_business_goals_target_nonneg', sql`${table.targetPaise} >= 0`),
    check('chk_business_goals_actual_nonneg', sql`${table.actualPaise} >= 0`),
  ],
);

export const businessPlans = pgTable(
  'business_plans',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    horizon: text('horizon').notNull(), // annual | quarterly | monthly | weekly | daily
    periodLabel: text('period_label').notNull(),
    objective: text('objective').notNull(),
    metrics: jsonb('metrics').$type<Record<string, unknown> | null>(),
    checklist: jsonb('checklist').$type<Array<Record<string, unknown>> | null>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [index('idx_business_plans_workspace_horizon').on(table.workspaceId, table.horizon)],
);

export const businessTasks = pgTable(
  'business_tasks',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    planId: integer('plan_id').references(() => businessPlans.id, { onDelete: 'set null' }),
    externalId: text('external_id').notNull(),
    title: text('title').notNull(),
    category: text('category').default('strategy').notNull(),
    priority: integer('priority').default(2).notNull(),
    whyItMatters: text('why_it_matters'),
    expectedOutcome: text('expected_outcome'),
    ownerName: text('owner_name').default('Operator').notNull(),
    assignedEmail: text('assigned_email'),
    dueDate: text('due_date'),
    completed: boolean('completed').default(false).notNull(),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_business_tasks_workspace').on(table.workspaceId),
    index('idx_business_tasks_completed').on(table.workspaceId, table.completed),
    index('idx_business_tasks_assigned_email').on(table.workspaceId, table.assignedEmail),
    uniqueIndex('uq_business_tasks_ws_ext').on(table.workspaceId, table.externalId),
    check('chk_business_tasks_priority_range', sql`${table.priority} >= 1 AND ${table.priority} <= 3`),
  ],
);

export const businessAccounts = pgTable(
  'business_accounts',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    externalId: text('external_id').notNull(),
    companyName: text('company_name').notNull(),
    industry: text('industry').default('Infrastructure').notNull(),
    segment: text('segment').default('Mid-Market').notNull(),
    location: text('location').default('India').notNull(),
    website: text('website'),
    priority: text('priority').default('high').notNull(),
    accountScore: integer('account_score').default(70).notNull(),
    offerFitScore: integer('offer_fit_score').default(70).notNull(),
    intentScore: integer('intent_score').default(65).notNull(),
    status: text('status').default('active').notNull(),
    research: jsonb('research').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [index('idx_business_accounts_workspace').on(table.workspaceId)],
);

export const businessContacts = pgTable(
  'business_contacts',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    accountId: integer('account_id').references(() => businessAccounts.id, { onDelete: 'cascade' }),
    externalId: text('external_id').notNull(),
    fullName: text('full_name').notNull(),
    roleTitle: text('role_title').notNull(),
    seniority: text('seniority').default('Head / Manager').notNull(),
    buyingRole: text('buying_role').default('influencer').notNull(),
    influence: text('influence').default('medium').notNull(),
    recommendedChannel: text('recommended_channel').default('Email').notNull(),
    relationshipStatus: text('relationship_status').default('researching').notNull(),
    emailStatus: text('email_status').default('unknown').notNull(),
    email: text('email'),
    phoneStatus: text('phone_status').default('unknown').notNull(),
    phone: text('phone'),
    research: jsonb('research').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_business_contacts_workspace').on(table.workspaceId),
    index('idx_business_contacts_account').on(table.accountId),
  ],
);

export const businessDeals = pgTable(
  'business_deals',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    accountId: integer('account_id').references(() => businessAccounts.id, { onDelete: 'set null' }),
    externalId: text('external_id').notNull(),
    companyName: text('company_name').notNull(),
    title: text('title').notNull(),
    segment: text('segment').default('Mid-Market').notNull(),
    stage: text('stage').default('qualified').notNull(),
    valueInr: doublePrecision('value_inr').default(0).notNull(),
    valuePaise: bigint('value_paise', { mode: 'bigint' }).default(sql`0`).notNull(),
    probability: integer('probability').default(30).notNull(),
    momentum: text('momentum').default('steady').notNull(),
    ownerName: text('owner_name').default('Operator').notNull(),
    expectedCloseDate: text('expected_close_date'),
    nextStep: text('next_step'),
    riskFlag: text('risk_flag'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_business_deals_workspace').on(table.workspaceId),
    index('idx_business_deals_stage').on(table.workspaceId, table.stage),
    uniqueIndex('uq_business_deals_ws_ext').on(table.workspaceId, table.externalId),
    check('chk_business_deals_value_nonneg', sql`${table.valuePaise} >= 0`),
    check('chk_business_deals_probability_range', sql`${table.probability} >= 0 AND ${table.probability} <= 100`),
  ],
);

export const businessOutreach = pgTable(
  'business_outreach',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    accountId: integer('account_id').references(() => businessAccounts.id, { onDelete: 'set null' }),
    contactId: integer('contact_id').references(() => businessContacts.id, { onDelete: 'set null' }),
    externalId: text('external_id').notNull(),
    channel: text('channel').default('Email').notNull(),
    tone: text('tone').default('consultative').notNull(),
    objective: text('objective').notNull(),
    messageBody: text('message_body').notNull(),
    status: text('status').default('draft').notNull(),
    approvedBy: text('approved_by'),
    scheduledDate: text('scheduled_date'),
    sentAt: timestamp('sent_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [index('idx_business_outreach_workspace').on(table.workspaceId)],
);

export const businessMeetings = pgTable(
  'business_meetings',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    accountId: integer('account_id').references(() => businessAccounts.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    companyName: text('company_name'),
    rawNotes: text('raw_notes').notNull(),
    summary: text('summary').notNull(),
    decisions: jsonb('decisions').$type<string[] | null>(),
    extractedActions: jsonb('extracted_actions').$type<Array<Record<string, unknown>> | null>(),
    risks: jsonb('risks').$type<string[] | null>(),
    approvalStatus: text('approval_status').default('pending_review').notNull(),
    meetingDate: text('meeting_date'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [index('idx_business_meetings_workspace').on(table.workspaceId)],
);

export const businessKpiSnapshots = pgTable(
  'business_kpi_snapshots',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    periodKey: text('period_key').notNull(),
    cashInr: doublePrecision('cash_inr').default(0).notNull(),
    receivablesInr: doublePrecision('receivables_inr').default(0).notNull(),
    revenueInr: doublePrecision('revenue_inr').default(0).notNull(),
    weightedPipelineInr: doublePrecision('weighted_pipeline_inr').default(0).notNull(),
    cashPaise: bigint('cash_paise', { mode: 'bigint' }).default(sql`0`).notNull(),
    receivablesPaise: bigint('receivables_paise', { mode: 'bigint' }).default(sql`0`).notNull(),
    revenuePaise: bigint('revenue_paise', { mode: 'bigint' }).default(sql`0`).notNull(),
    weightedPipelinePaise: bigint('weighted_pipeline_paise', { mode: 'bigint' }).default(sql`0`).notNull(),
    tasksCompleted: integer('tasks_completed').default(0).notNull(),
    outreachSent: integer('outreach_sent').default(0).notNull(),
    meetingsBooked: integer('meetings_booked').default(0).notNull(),
    snapshot: jsonb('snapshot').$type<Record<string, unknown> | null>(),
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_business_kpi_workspace_period').on(table.workspaceId, table.periodKey),
    check('chk_business_kpi_cash_nonneg', sql`${table.cashPaise} >= 0`),
    check('chk_business_kpi_receivables_nonneg', sql`${table.receivablesPaise} >= 0`),
    check('chk_business_kpi_revenue_nonneg', sql`${table.revenuePaise} >= 0`),
    check('chk_business_kpi_pipeline_nonneg', sql`${table.weightedPipelinePaise} >= 0`),
  ],
);

export const businessAiInsights = pgTable(
  'business_ai_insights',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    kind: text('kind').notNull(), // qa | anomaly | forecast | revision
    title: text('title').notNull(),
    body: text('body').notNull(),
    severity: text('severity').default('info').notNull(),
    confidenceScore: integer('confidence_score').default(75).notNull(),
    epistemicStatus: text('epistemic_status').default('inferred').notNull(),
    evidence: jsonb('evidence').$type<string[] | null>(),
    status: text('status').default('active').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_business_ai_insights_workspace').on(table.workspaceId, table.kind)],
);

export const businessNotifications = pgTable(
  'business_notifications',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    detail: text('detail').notNull(),
    severity: text('severity').default('info').notNull(),
    routeKey: text('route_key').default('flux').notNull(),
    read: boolean('read').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_business_notifications_workspace').on(table.workspaceId, table.read)],
);

export const businessAuditLogs = pgTable(
  'business_audit_logs',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    actor: text('actor').notNull(),
    role: text('role').default('Owner').notNull(),
    category: text('category').notNull(),
    action: text('action').notNull(),
    detail: text('detail').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_business_audit_workspace_created').on(table.workspaceId, table.createdAt)],
);

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    email: text('email').notNull(),
    displayName: text('display_name').notNull(),
    role: text('role').default('staff').notNull(), // owner | manager | staff
    status: text('status').default('pending_approval').notNull(), // active | pending_approval | invited | revoked
    canViewBankBalances: boolean('can_view_bank_balances').default(false).notNull(),
    approvedBy: text('approved_by'),
    approvedAt: timestamp('approved_at'),
    invitedBy: text('invited_by').default('System').notNull(),
    lastActiveAt: timestamp('last_active_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_workspace_members_workspace').on(table.workspaceId),
    uniqueIndex('uq_workspace_members_ws_email').on(table.workspaceId, table.email),
    check('chk_workspace_members_role', sql`${table.role} IN ('owner', 'manager', 'staff')`),
    check('chk_workspace_members_status', sql`${table.status} IN ('active', 'pending_approval', 'invited', 'revoked')`),
  ],
);

export const operationalRecords = pgTable(
  'operational_records',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    domain: text('domain').notNull(), // invoice | project | vehicle | material | gate | person | client | document
    externalId: text('external_id').notNull(),
    status: text('status').default('active').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    assignedEmail: text('assigned_email'),
    updatedBy: text('updated_by').default('Operator').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_operational_records_workspace_domain').on(table.workspaceId, table.domain),
    uniqueIndex('uq_operational_records_ws_domain_ext').on(
      table.workspaceId,
      table.domain,
      table.externalId,
    ),
  ],
);

export const karmApprovalRequests = pgTable(
  'karm_approval_requests',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    requestKey: text('request_key').notNull(),
    actionType: text('action_type').notNull(), // staff_draft_create | invoice_send | invoice_void | zoho_record_delete | file_delete
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    requestFingerprint: text('request_fingerprint').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    previewSummary: text('preview_summary').notNull(),
    requesterEmail: text('requester_email').notNull(),
    requesterRole: text('requester_role').notNull(),
    requiredApproverRole: text('required_approver_role').notNull(), // manager | owner
    status: text('status').default('pending').notNull(), // pending | approved | rejected | executed | failed
    approvedByEmail: text('approved_by_email'),
    approvedAt: timestamp('approved_at'),
    rejectedReason: text('rejected_reason'),
    executedAt: timestamp('executed_at'),
    executionResult: text('execution_result'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_karm_approvals_ws_status').on(table.workspaceId, table.status),
    uniqueIndex('uq_karm_approvals_ws_req_key').on(table.workspaceId, table.requestKey),
    check('chk_karm_approvals_status', sql`${table.status} IN ('pending', 'approved', 'rejected', 'executed', 'failed')`),
    check('chk_karm_approvals_req_role', sql`${table.requiredApproverRole} IN ('manager', 'owner')`),
  ],
);

export const karmFiles = pgTable(
  'karm_files',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    extension: text('extension').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'bigint' }).notNull(),
    linkedRecordType: text('linked_record_type').notNull(),
    linkedRecordId: text('linked_record_id').notNull(),
    driveFileId: text('drive_file_id'),
    zohoAttachmentId: text('zoho_attachment_id'),
    uploadStatus: text('upload_status').default('complete').notNull(), // complete | partial_orphan | deleted
    orphanWarning: text('orphan_warning'),
    uploadedByEmail: text('uploaded_by_email').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_karm_files_ws_record').on(table.workspaceId, table.linkedRecordType, table.linkedRecordId),
    check('chk_karm_files_size_range', sql`${table.sizeBytes} > 0 AND ${table.sizeBytes} <= 10485760`),
    check('chk_karm_files_status', sql`${table.uploadStatus} IN ('complete', 'partial_orphan', 'deleted')`),
  ],
);

export const karmBackupStatus = pgTable(
  'karm_backup_status',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    lastAttemptAt: timestamp('last_attempt_at').defaultNow().notNull(),
    lastVerifiedAt: timestamp('last_verified_at'),
    lastVerifiedBackupId: text('last_verified_backup_id'),
    lastRecordCount: integer('last_record_count').default(0).notNull(),
    ownerWarningActive: boolean('owner_warning_active').default(false).notNull(),
    ownerWarningMessage: text('owner_warning_message'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_karm_backup_status_ws').on(table.workspaceId)],
);

export const aiUsageLogs = pgTable(
  'ai_usage_logs',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    costTier: text('cost_tier').notNull(),
    latencyMs: integer('latency_ms').default(0).notNull(),
    redactionCount: integer('redaction_count').default(0).notNull(),
    promptLength: integer('prompt_length').default(0).notNull(),
    succeeded: boolean('succeeded').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_ai_usage_logs_ws_created').on(table.workspaceId, table.createdAt)],
);

export const aiProviderQuotas = pgTable(
  'ai_provider_quotas',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => businessWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    provider: text('provider').notNull(), // gemini | groq | openrouter | omniroute | cerebras | cloudflare | sambanova | cohere | nvidia_nim | agent_slot_1..4
    slotId: text('slot_id').default('slot_1').notNull(), // slot_1, slot_2, ... (never raw API key)
    keyFingerprint: text('key_fingerprint').default('unconfigured').notNull(), // masked non-reversible label only
    providerCategory: text('provider_category').default('free_forever').notNull(), // free_forever | free_trial | gateway_router | agent_bridge
    supportsCommercialUse: boolean('supports_commercial_use').default(true).notNull(),
    dataTrainingWarning: boolean('data_training_warning').default(false).notNull(),
    devPrototypeOnly: boolean('dev_prototype_only').default(false).notNull(),
    requestsUsedDaily: integer('requests_used_daily').default(0).notNull(),
    requestsLimitDaily: integer('requests_limit_daily').default(50).notNull(),
    dailyResetAt: timestamp('daily_reset_at').notNull(),
    requestsUsedWeekly: integer('requests_used_weekly').default(0).notNull(),
    requestsLimitWeekly: integer('requests_limit_weekly').default(350).notNull(),
    weeklyResetAt: timestamp('weekly_reset_at').notNull(),
    requestsUsedMonthly: integer('requests_used_monthly').default(0).notNull(),
    requestsLimitMonthly: integer('requests_limit_monthly').default(1000).notNull(),
    monthlyResetAt: timestamp('monthly_reset_at').notNull(),
    tokensUsedDaily: integer('tokens_used_daily').default(0).notNull(),
    tokensLimitDaily: integer('tokens_limit_daily').default(100000).notNull(),
    cooldownUntil: timestamp('cooldown_until'),
    disabledReason: text('disabled_reason'), // e.g., INVALID_KEY on 401/403
    status: text('status').default('ok').notNull(), // ok | cooldown | exhausted | disabled | uncertain
    lastError: text('last_error'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_ai_provider_quotas_ws_prov_slot').on(
      table.workspaceId,
      table.provider,
      table.slotId,
    ),
    index('idx_ai_provider_quotas_ws_cat').on(table.workspaceId, table.providerCategory),
    check('chk_ai_provider_quotas_req_daily_nonneg', sql`${table.requestsUsedDaily} >= 0`),
    check('chk_ai_provider_quotas_req_weekly_nonneg', sql`${table.requestsUsedWeekly} >= 0`),
    check('chk_ai_provider_quotas_req_monthly_nonneg', sql`${table.requestsUsedMonthly} >= 0`),
    check('chk_ai_provider_quotas_tok_daily_nonneg', sql`${table.tokensUsedDaily} >= 0`),
    check(
      'chk_ai_provider_quotas_category',
      sql`${table.providerCategory} IN ('free_forever', 'free_trial', 'gateway_router', 'agent_bridge')`,
    ),
    check(
      'chk_ai_provider_quotas_status',
      sql`${table.status} IN ('ok', 'cooldown', 'exhausted', 'disabled', 'uncertain')`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Drizzle Relations (Existing + Additive Business OS)
// ---------------------------------------------------------------------------

export const usersRelations = relations(users, ({ many }) => ({
  pins: many(workspacePins),
  notes: many(workspaceNotes),
  activities: many(workspaceActivity),
  workspaces: many(businessWorkspaces),
}));

export const workspacePinsRelations = relations(workspacePins, ({ one }) => ({
  user: one(users, {
    fields: [workspacePins.userId],
    references: [users.id],
  }),
}));

export const workspaceNotesRelations = relations(workspaceNotes, ({ one }) => ({
  user: one(users, {
    fields: [workspaceNotes.userId],
    references: [users.id],
  }),
}));

export const workspaceActivityRelations = relations(workspaceActivity, ({ one }) => ({
  user: one(users, {
    fields: [workspaceActivity.userId],
    references: [users.id],
  }),
}));

export const businessWorkspacesRelations = relations(businessWorkspaces, ({ one, many }) => ({
  owner: one(users, {
    fields: [businessWorkspaces.ownerUserId],
    references: [users.id],
  }),
  goals: many(businessGoals),
  plans: many(businessPlans),
  tasks: many(businessTasks),
  accounts: many(businessAccounts),
  contacts: many(businessContacts),
  deals: many(businessDeals),
  outreach: many(businessOutreach),
  meetings: many(businessMeetings),
  kpiSnapshots: many(businessKpiSnapshots),
  aiInsights: many(businessAiInsights),
  notifications: many(businessNotifications),
  auditLogs: many(businessAuditLogs),
  members: many(workspaceMembers),
  operationalRecords: many(operationalRecords),
}));

export const businessAccountsRelations = relations(businessAccounts, ({ one, many }) => ({
  workspace: one(businessWorkspaces, {
    fields: [businessAccounts.workspaceId],
    references: [businessWorkspaces.id],
  }),
  contacts: many(businessContacts),
  deals: many(businessDeals),
  meetings: many(businessMeetings),
}));

export const businessContactsRelations = relations(businessContacts, ({ one }) => ({
  workspace: one(businessWorkspaces, {
    fields: [businessContacts.workspaceId],
    references: [businessWorkspaces.id],
  }),
  account: one(businessAccounts, {
    fields: [businessContacts.accountId],
    references: [businessAccounts.id],
  }),
}));

export const businessDealsRelations = relations(businessDeals, ({ one }) => ({
  workspace: one(businessWorkspaces, {
    fields: [businessDeals.workspaceId],
    references: [businessWorkspaces.id],
  }),
  account: one(businessAccounts, {
    fields: [businessDeals.accountId],
    references: [businessAccounts.id],
  }),
}));

export const businessMeetingsRelations = relations(businessMeetings, ({ one }) => ({
  workspace: one(businessWorkspaces, {
    fields: [businessMeetings.workspaceId],
    references: [businessWorkspaces.id],
  }),
  account: one(businessAccounts, {
    fields: [businessMeetings.accountId],
    references: [businessAccounts.id],
  }),
}));

