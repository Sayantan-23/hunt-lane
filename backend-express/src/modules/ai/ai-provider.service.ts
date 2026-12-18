import { z } from 'zod'
import { getEnv } from '@/config/env.js'
import type { AiProviderConnectionRow } from '@/db/schema/ai-provider-connections.js'
import { AppError } from '@/shared/errors.js'
import { complete, DEFAULT_AI_MODELS, type ProviderCredentials } from './ai-provider.adapter.js'
import { decryptApiKey, encryptApiKey, personalKeysAvailable } from './ai-provider.crypto.js'
import { aiProviderRepository } from './ai-provider.repository.js'
import type { ConnectAiProviderInput } from './ai-provider.schema.js'
import { parseStructuredOutput } from './ai-structured-output.js'
import { geminiService } from './gemini.service.js'

function connectionState(row: AiProviderConnectionRow | null) {
  const configurable = personalKeysAvailable()
  const serverAvailable = geminiService.isAiEnabled()
  if (row?.encryptedKey) return {
    source: 'personal' as const,
    configurable,
    serverAvailable,
    provider: row.provider,
    model: row.model ?? DEFAULT_AI_MODELS[row.provider],
    modelOverride: row.model,
  }
  if (!row && serverAvailable) return {
    source: 'instance' as const,
    configurable,
    serverAvailable,
    provider: 'gemini' as const,
    model: getEnv().GEMINI_MODEL,
    modelOverride: null,
  }
  return { source: 'none' as const, configurable, serverAvailable, provider: null, model: null, modelOverride: null }
}

async function getConnection(userId: string) {
  return connectionState(await aiProviderRepository.get(userId))
}

async function connect(userId: string, { provider, apiKey }: ConnectAiProviderInput) {
  const row = await aiProviderRepository.connect(userId, provider, encryptApiKey(userId, provider, apiKey))
  return connectionState(row)
}

async function disconnect(userId: string) {
  await aiProviderRepository.disconnect(userId)
  return getConnection(userId)
}

// Deleting the row also drops a stored personal key: the server key replaces it.
async function useServerDefault(userId: string) {
  if (!geminiService.isAiEnabled()) throw new AppError('SERVICE_UNAVAILABLE', 'This installation has no server AI key')
  await aiProviderRepository.clear(userId)
  return getConnection(userId)
}

function credentialsFromRow(row: AiProviderConnectionRow | null): ProviderCredentials {
  if (!row?.encryptedKey) throw new AppError('SERVICE_UNAVAILABLE', 'Connect an AI provider to continue')
  return {
    provider: row.provider,
    model: row.model ?? DEFAULT_AI_MODELS[row.provider],
    apiKey: decryptApiKey(row.userId, row.provider, row.encryptedKey),
  }
}

const TestResponse = z.object({ ok: z.literal(true) })

async function verifyConnection(credentials: ProviderCredentials) {
  const raw = await complete(credentials, 'Return this JSON object: {"ok":true}', { json: true, maxTokens: 256 })
  let response: unknown
  try {
    response = JSON.parse(raw)
  } catch {
    throw new AppError('VALIDATION_ERROR', 'This model did not return the expected JSON. Try another model.')
  }
  if (!TestResponse.safeParse(response).success) {
    throw new AppError('VALIDATION_ERROR', 'This model did not return the expected JSON. Try another model.')
  }
}

async function testConnection(userId: string, input?: ConnectAiProviderInput) {
  const credentials = input
    ? { ...input, model: DEFAULT_AI_MODELS[input.provider] }
    : credentialsFromRow(await aiProviderRepository.get(userId))
  await verifyConnection(credentials)
}

async function changeModel(userId: string, model: string | null) {
  const row = await aiProviderRepository.get(userId)
  if (!row?.encryptedKey) throw new AppError('SERVICE_UNAVAILABLE', 'Connect an AI provider to continue')
  const credentials = credentialsFromRow(row)
  await verifyConnection({ ...credentials, model: model ?? DEFAULT_AI_MODELS[row.provider] })
  const updated = await aiProviderRepository.setModel(userId, row.encryptedKey, model)
  if (!updated) throw new AppError('CONFLICT', 'Your connection changed. Reload the settings and try again.')
  return connectionState(updated)
}

async function isAiEnabled(userId?: string): Promise<boolean> {
  const row = userId ? await aiProviderRepository.get(userId) : null
  return row ? Boolean(row.encryptedKey && personalKeysAvailable()) : geminiService.isAiEnabled()
}

async function generateText(userId: string, prompt: string): Promise<string> {
  const row = await aiProviderRepository.get(userId)
  return row ? complete(credentialsFromRow(row), prompt) : geminiService.generateText(prompt)
}

async function generateStructured<T>(
  userId: string,
  prompt: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
): Promise<T> {
  const row = await aiProviderRepository.get(userId)
  if (!row) return geminiService.generateStructured(prompt, schema)
  const credentials = credentialsFromRow(row)
  return parseStructuredOutput(prompt, schema, (currentPrompt) => complete(credentials, currentPrompt, { json: true }))
}

export const aiProviderService = { getConnection, connect, disconnect, useServerDefault, testConnection, changeModel }
export const aiService = { isAiEnabled, generateText, generateStructured }
