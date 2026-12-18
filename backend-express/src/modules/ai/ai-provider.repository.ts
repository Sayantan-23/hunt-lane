import { and, eq } from 'drizzle-orm'
import { getDb } from '@/db/client.js'
import { AppError } from '@/shared/errors.js'
import { aiProviderConnections } from '@/db/schema/ai-provider-connections.js'
import type { AiProvider } from './ai-provider.schema.js'

async function get(userId: string) {
  const [row] = await getDb().select().from(aiProviderConnections).where(eq(aiProviderConnections.userId, userId))
  return row ?? null
}

async function connect(userId: string, provider: AiProvider, encryptedKey: string) {
  const [row] = await getDb().insert(aiProviderConnections).values({ userId, provider, encryptedKey })
    .onConflictDoUpdate({
      target: aiProviderConnections.userId,
      set: { provider, encryptedKey, model: null, updatedAt: new Date() },
    })
    .returning()
  if (!row) throw new AppError('INTERNAL_ERROR', 'AI connection could not be saved')
  return row
}

async function disconnect(userId: string) {
  // The disconnected row also opts out when someone dismisses instance AI.
  await getDb().insert(aiProviderConnections).values({ userId, provider: 'gemini' })
    .onConflictDoUpdate({
      target: aiProviderConnections.userId,
      set: { encryptedKey: null, model: null, updatedAt: new Date() },
    })
}

async function clear(userId: string) {
  await getDb().delete(aiProviderConnections).where(eq(aiProviderConnections.userId, userId))
}

async function setModel(userId: string, encryptedKey: string, model: string | null) {
  const [row] = await getDb().update(aiProviderConnections).set({ model, updatedAt: new Date() })
    .where(and(eq(aiProviderConnections.userId, userId), eq(aiProviderConnections.encryptedKey, encryptedKey)))
    .returning()
  return row ?? null
}

export const aiProviderRepository = { get, connect, disconnect, clear, setModel }
