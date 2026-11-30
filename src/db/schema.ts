import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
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

export const usersRelations = relations(users, ({ many }) => ({
  pins: many(workspacePins),
  notes: many(workspaceNotes),
  activities: many(workspaceActivity),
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
