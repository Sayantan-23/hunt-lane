import { GoogleGenAI, type GenerateContentResponse } from '@google/genai'
import type { z } from 'zod'
import { getEnv } from '@/config/env.js'
import { AppError } from '@/shared/errors.js'
import { logger } from '@/shared/logger.js'
import { mapProviderError } from './ai-provider-errors.js'
import { parseStructuredOutput } from './ai-structured-output.js'

let client: GoogleGenAI | null = null

function getClient(): GoogleGenAI {
  const key = getEnv().GEMINI_API_KEY
  if (!key) throw new AppError('SERVICE_UNAVAILABLE', 'AI features are not configured')
  // Without an explicit timeout a hung provider call rides undici's 5-minute
  // headers timeout while the proxy/browser has long given up — bound it so
  // failures surface quickly as our envelope.
  if (!client) client = new GoogleGenAI({ apiKey: key, httpOptions: { timeout: 60_000 } })
  return client
}

function isAiEnabled(): boolean {
  return Boolean(getEnv().GEMINI_API_KEY)
}

// Wraps the SDK call so provider errors surface as our envelope (see
// mapProviderError). When the primary model fails transiently — timeout or
// 503 overload, the only classes mapProviderError turns into
// SERVICE_UNAVAILABLE — the same request is retried once on
// GEMINI_FALLBACK_MODEL (if set and different). 429/quota is account-level
// and auth/generic errors would fail identically on any model, so those
// surface immediately. getClient() stays outside the try so its
// SERVICE_UNAVAILABLE ("not configured") propagates before any attempt.
async function callModel(
  prompt: string,
  config?: { responseMimeType: string },
): Promise<GenerateContentResponse> {
  const client = getClient()
  const env = getEnv()
  const attempt = (model: string) =>
    client.models.generateContent({ model, contents: prompt, ...(config ? { config } : {}) })

  try {
    return await attempt(env.GEMINI_MODEL)
  } catch (err) {
    if (err instanceof AppError) throw err
    const mapped = mapProviderError(err)
    const fallback = env.GEMINI_FALLBACK_MODEL
    if (mapped.code !== 'SERVICE_UNAVAILABLE' || !fallback || fallback === env.GEMINI_MODEL) {
      throw mapped
    }
    logger.warn(
      { primaryModel: env.GEMINI_MODEL, fallbackModel: fallback },
      'gemini primary model failed transiently, retrying on fallback',
    )
    try {
      return await attempt(fallback)
    } catch (fallbackErr) {
      if (fallbackErr instanceof AppError) throw fallbackErr
      // The fallback attempt's own mapping wins — its failure class is the
      // freshest signal for the user (e.g. overloaded primary + timed-out fallback).
      throw mapProviderError(fallbackErr)
    }
  }
}

async function generateText(prompt: string): Promise<string> {
  const res = await callModel(prompt)
  const text = res.text
  if (!text) throw new AppError('INTERNAL_ERROR', 'AI returned an empty response')
  return text
}

async function generateStructured<T>(prompt: string, schema: z.ZodType<T, z.ZodTypeDef, unknown>): Promise<T> {
  return parseStructuredOutput(prompt, schema, async (currentPrompt) => {
    const response = await callModel(currentPrompt, { responseMimeType: 'application/json' })
    return response.text ?? ''
  })
}

export { sanitizeModelJson } from './ai-structured-output.js'

export const geminiService = { isAiEnabled, generateText, generateStructured }
