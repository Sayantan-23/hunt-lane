import { pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from './users.js'

export const AI_PROVIDERS = ['gemini', 'openrouter', 'openai', 'anthropic'] as const
export const aiProvider = pgEnum('ai_provider', AI_PROVIDERS)

export const aiProviderConnections = pgTable('ai_provider_connections', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  provider: aiProvider('provider').notNull(),
  // Retain the row after disconnect to remember that instance billing is disabled.
  encryptedKey: text('encrypted_key'),
  model: text('model'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type AiProviderConnectionRow = typeof aiProviderConnections.$inferSelect
