CREATE TABLE "business_accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"external_id" text NOT NULL,
	"company_name" text NOT NULL,
	"industry" text DEFAULT 'Infrastructure' NOT NULL,
	"segment" text DEFAULT 'Mid-Market' NOT NULL,
	"location" text DEFAULT 'India' NOT NULL,
	"website" text,
	"priority" text DEFAULT 'high' NOT NULL,
	"account_score" integer DEFAULT 70 NOT NULL,
	"offer_fit_score" integer DEFAULT 70 NOT NULL,
	"intent_score" integer DEFAULT 65 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"research" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "business_ai_insights" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"severity" text DEFAULT 'info' NOT NULL,
	"confidence_score" integer DEFAULT 75 NOT NULL,
	"epistemic_status" text DEFAULT 'inferred' NOT NULL,
	"evidence" jsonb,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"actor" text NOT NULL,
	"role" text DEFAULT 'Owner' NOT NULL,
	"category" text NOT NULL,
	"action" text NOT NULL,
	"detail" text NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_contacts" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"account_id" integer,
	"external_id" text NOT NULL,
	"full_name" text NOT NULL,
	"role_title" text NOT NULL,
	"seniority" text DEFAULT 'Head / Manager' NOT NULL,
	"buying_role" text DEFAULT 'influencer' NOT NULL,
	"influence" text DEFAULT 'medium' NOT NULL,
	"recommended_channel" text DEFAULT 'Email' NOT NULL,
	"relationship_status" text DEFAULT 'researching' NOT NULL,
	"email_status" text DEFAULT 'unknown' NOT NULL,
	"email" text,
	"phone_status" text DEFAULT 'unknown' NOT NULL,
	"phone" text,
	"research" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "business_deals" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"account_id" integer,
	"external_id" text NOT NULL,
	"company_name" text NOT NULL,
	"title" text NOT NULL,
	"segment" text DEFAULT 'Mid-Market' NOT NULL,
	"stage" text DEFAULT 'qualified' NOT NULL,
	"value_inr" double precision DEFAULT 0 NOT NULL,
	"value_paise" bigint DEFAULT 0 NOT NULL,
	"probability" integer DEFAULT 30 NOT NULL,
	"momentum" text DEFAULT 'steady' NOT NULL,
	"owner_name" text DEFAULT 'Operator' NOT NULL,
	"expected_close_date" text,
	"next_step" text,
	"risk_flag" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	CONSTRAINT "chk_business_deals_value_nonneg" CHECK ("business_deals"."value_paise" >= 0),
	CONSTRAINT "chk_business_deals_probability_range" CHECK ("business_deals"."probability" >= 0 AND "business_deals"."probability" <= 100)
);
--> statement-breakpoint
CREATE TABLE "business_goals" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"external_id" text NOT NULL,
	"horizon" text NOT NULL,
	"title" text NOT NULL,
	"target_value" double precision DEFAULT 0 NOT NULL,
	"actual_value" double precision DEFAULT 0 NOT NULL,
	"target_paise" bigint DEFAULT 0 NOT NULL,
	"actual_paise" bigint DEFAULT 0 NOT NULL,
	"unit" text DEFAULT 'INR' NOT NULL,
	"status" text DEFAULT 'on_track' NOT NULL,
	"owner_name" text DEFAULT 'Operator' NOT NULL,
	"due_date" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	CONSTRAINT "chk_business_goals_target_nonneg" CHECK ("business_goals"."target_paise" >= 0),
	CONSTRAINT "chk_business_goals_actual_nonneg" CHECK ("business_goals"."actual_paise" >= 0)
);
--> statement-breakpoint
CREATE TABLE "business_kpi_snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"period_key" text NOT NULL,
	"cash_inr" double precision DEFAULT 0 NOT NULL,
	"receivables_inr" double precision DEFAULT 0 NOT NULL,
	"revenue_inr" double precision DEFAULT 0 NOT NULL,
	"weighted_pipeline_inr" double precision DEFAULT 0 NOT NULL,
	"cash_paise" bigint DEFAULT 0 NOT NULL,
	"receivables_paise" bigint DEFAULT 0 NOT NULL,
	"revenue_paise" bigint DEFAULT 0 NOT NULL,
	"weighted_pipeline_paise" bigint DEFAULT 0 NOT NULL,
	"tasks_completed" integer DEFAULT 0 NOT NULL,
	"outreach_sent" integer DEFAULT 0 NOT NULL,
	"meetings_booked" integer DEFAULT 0 NOT NULL,
	"snapshot" jsonb,
	"recorded_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_business_kpi_cash_nonneg" CHECK ("business_kpi_snapshots"."cash_paise" >= 0),
	CONSTRAINT "chk_business_kpi_receivables_nonneg" CHECK ("business_kpi_snapshots"."receivables_paise" >= 0),
	CONSTRAINT "chk_business_kpi_revenue_nonneg" CHECK ("business_kpi_snapshots"."revenue_paise" >= 0),
	CONSTRAINT "chk_business_kpi_pipeline_nonneg" CHECK ("business_kpi_snapshots"."weighted_pipeline_paise" >= 0)
);
--> statement-breakpoint
CREATE TABLE "business_meetings" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"account_id" integer,
	"title" text NOT NULL,
	"company_name" text,
	"raw_notes" text NOT NULL,
	"summary" text NOT NULL,
	"decisions" jsonb,
	"extracted_actions" jsonb,
	"risks" jsonb,
	"approval_status" text DEFAULT 'pending_review' NOT NULL,
	"meeting_date" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "business_notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"title" text NOT NULL,
	"detail" text NOT NULL,
	"severity" text DEFAULT 'info' NOT NULL,
	"route_key" text DEFAULT 'flux' NOT NULL,
	"read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_outreach" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"account_id" integer,
	"contact_id" integer,
	"external_id" text NOT NULL,
	"channel" text DEFAULT 'Email' NOT NULL,
	"tone" text DEFAULT 'consultative' NOT NULL,
	"objective" text NOT NULL,
	"message_body" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"approved_by" text,
	"scheduled_date" text,
	"sent_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "business_plans" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"horizon" text NOT NULL,
	"period_label" text NOT NULL,
	"objective" text NOT NULL,
	"metrics" jsonb,
	"checklist" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "business_tasks" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"plan_id" integer,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"category" text DEFAULT 'strategy' NOT NULL,
	"priority" integer DEFAULT 2 NOT NULL,
	"why_it_matters" text,
	"expected_outcome" text,
	"owner_name" text DEFAULT 'Operator' NOT NULL,
	"assigned_email" text,
	"due_date" text,
	"completed" boolean DEFAULT false NOT NULL,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	CONSTRAINT "chk_business_tasks_priority_range" CHECK ("business_tasks"."priority" >= 1 AND "business_tasks"."priority" <= 3)
);
--> statement-breakpoint
CREATE TABLE "business_workspaces" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"owner_user_id" integer,
	"industry" text DEFAULT 'Infrastructure & EPC' NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"settings" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	CONSTRAINT "business_workspaces_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "operational_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"domain" text NOT NULL,
	"external_id" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"payload" jsonb NOT NULL,
	"assigned_email" text,
	"updated_by" text DEFAULT 'Operator' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"email" text NOT NULL,
	"display_name" text,
	"photo_url" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
CREATE TABLE "workspace_activity" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"service" text NOT NULL,
	"action" text NOT NULL,
	"target_label" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "workspace_members" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"role" text DEFAULT 'staff' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"invited_by" text DEFAULT 'System' NOT NULL,
	"last_active_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	CONSTRAINT "chk_workspace_members_role" CHECK ("workspace_members"."role" IN ('owner', 'manager', 'staff')),
	CONSTRAINT "chk_workspace_members_status" CHECK ("workspace_members"."status" IN ('active', 'invited', 'revoked'))
);
--> statement-breakpoint
CREATE TABLE "workspace_notes" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"tag" text DEFAULT 'general' NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "workspace_pins" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"service" text NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"subtitle" text,
	"url" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "business_accounts" ADD CONSTRAINT "business_accounts_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_ai_insights" ADD CONSTRAINT "business_ai_insights_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_audit_logs" ADD CONSTRAINT "business_audit_logs_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_contacts" ADD CONSTRAINT "business_contacts_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_contacts" ADD CONSTRAINT "business_contacts_account_id_business_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."business_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_deals" ADD CONSTRAINT "business_deals_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_deals" ADD CONSTRAINT "business_deals_account_id_business_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."business_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_goals" ADD CONSTRAINT "business_goals_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_kpi_snapshots" ADD CONSTRAINT "business_kpi_snapshots_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_meetings" ADD CONSTRAINT "business_meetings_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_meetings" ADD CONSTRAINT "business_meetings_account_id_business_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."business_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_notifications" ADD CONSTRAINT "business_notifications_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_outreach" ADD CONSTRAINT "business_outreach_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_outreach" ADD CONSTRAINT "business_outreach_account_id_business_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."business_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_outreach" ADD CONSTRAINT "business_outreach_contact_id_business_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."business_contacts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_plans" ADD CONSTRAINT "business_plans_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_tasks" ADD CONSTRAINT "business_tasks_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_tasks" ADD CONSTRAINT "business_tasks_plan_id_business_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."business_plans"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_workspaces" ADD CONSTRAINT "business_workspaces_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operational_records" ADD CONSTRAINT "operational_records_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_activity" ADD CONSTRAINT "workspace_activity_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_workspace_id_business_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."business_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_notes" ADD CONSTRAINT "workspace_notes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_pins" ADD CONSTRAINT "workspace_pins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_business_accounts_workspace" ON "business_accounts" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_business_ai_insights_workspace" ON "business_ai_insights" USING btree ("workspace_id","kind");--> statement-breakpoint
CREATE INDEX "idx_business_audit_workspace_created" ON "business_audit_logs" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_business_contacts_workspace" ON "business_contacts" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_business_contacts_account" ON "business_contacts" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "idx_business_deals_workspace" ON "business_deals" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_business_deals_stage" ON "business_deals" USING btree ("workspace_id","stage");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_business_deals_ws_ext" ON "business_deals" USING btree ("workspace_id","external_id");--> statement-breakpoint
CREATE INDEX "idx_business_goals_workspace" ON "business_goals" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_business_goals_horizon" ON "business_goals" USING btree ("workspace_id","horizon");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_business_goals_ws_ext" ON "business_goals" USING btree ("workspace_id","external_id");--> statement-breakpoint
CREATE INDEX "idx_business_kpi_workspace_period" ON "business_kpi_snapshots" USING btree ("workspace_id","period_key");--> statement-breakpoint
CREATE INDEX "idx_business_meetings_workspace" ON "business_meetings" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_business_notifications_workspace" ON "business_notifications" USING btree ("workspace_id","read");--> statement-breakpoint
CREATE INDEX "idx_business_outreach_workspace" ON "business_outreach" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_business_plans_workspace_horizon" ON "business_plans" USING btree ("workspace_id","horizon");--> statement-breakpoint
CREATE INDEX "idx_business_tasks_workspace" ON "business_tasks" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_business_tasks_completed" ON "business_tasks" USING btree ("workspace_id","completed");--> statement-breakpoint
CREATE INDEX "idx_business_tasks_assigned_email" ON "business_tasks" USING btree ("workspace_id","assigned_email");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_business_tasks_ws_ext" ON "business_tasks" USING btree ("workspace_id","external_id");--> statement-breakpoint
CREATE INDEX "idx_business_workspaces_owner" ON "business_workspaces" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "idx_operational_records_workspace_domain" ON "operational_records" USING btree ("workspace_id","domain");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_operational_records_ws_domain_ext" ON "operational_records" USING btree ("workspace_id","domain","external_id");--> statement-breakpoint
CREATE INDEX "idx_workspace_members_workspace" ON "workspace_members" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_workspace_members_ws_email" ON "workspace_members" USING btree ("workspace_id","email");