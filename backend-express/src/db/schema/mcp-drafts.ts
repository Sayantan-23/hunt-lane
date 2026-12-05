import { pgTable, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core'
import { users } from './users.js'

// Transactional record of completed MCP saves. Kept after a draft is deleted so
// retrying a previous request does not recreate it.
export const mcpDrafts = pgTable('mcp_drafts', {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: varchar('kind', { length: 20 }).notNull(),
  requestId: uuid('request_id').notNull(),
  fingerprint: varchar('fingerprint', { length: 64 }).notNull(),
  documentId: uuid('document_id').notNull(),
}, (t) => [
  uniqueIndex('idx_mcp_drafts_user_kind_request').on(t.userId, t.kind, t.requestId),
])
