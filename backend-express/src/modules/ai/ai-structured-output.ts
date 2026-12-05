import type { z } from 'zod'
import { AppError } from '@/shared/errors.js'

// Strips the `null`s that smaller models (e.g. the flash-lite fallback) love
// to emit for fields they have no value for: recursively deletes object
// properties whose value is null and filters null/undefined entries out of
// arrays. WHY this is loss-free for our AI schemas: every intentionally-
// nullable field (MonthYear.month, startDate/endDate) is declared
// `.nullable().default(null)`, so deleting a null key lets Zod's default
// restore the exact same null — while `.optional()` fields (phone, tagline,
// period, grade, employmentType, …) reject an explicit null outright, which
// is precisely the failure mode this absorbs.
export function sanitizeModelJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.filter((entry) => entry !== null && entry !== undefined).map(sanitizeModelJson)
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>
    for (const [key, prop] of Object.entries(value)) {
      if (prop === null || key === '__proto__') continue
      out[key] = sanitizeModelJson(prop)
    }
    return out
  }
  return value
}

const MAX_FEEDBACK_ISSUES = 10

export async function parseStructuredOutput<T>(
  prompt: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  complete: (prompt: string) => Promise<string>,
): Promise<T> {
  let currentPrompt = prompt
  let failure = new AppError('VALIDATION_ERROR', 'AI returned malformed JSON')
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await complete(currentPrompt)
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      failure = new AppError('VALIDATION_ERROR', 'AI returned malformed JSON')
      currentPrompt = `${prompt}\n\nYour previous response was not valid JSON. Return ONLY the corrected JSON object, no commentary.`
      continue
    }
    const result = schema.safeParse(sanitizeModelJson(parsed))
    if (result.success) return result.data
    const issues = result.error.issues
      .slice(0, MAX_FEEDBACK_ISSUES)
      .map((issue) => `${issue.path.join('.')}: ${issue.code}`)
    failure = new AppError('VALIDATION_ERROR', 'AI output did not match the expected shape')
    currentPrompt = `${prompt}\n\nYour previous response failed validation with these problems:\n${issues.join('\n')}\nReturn ONLY the corrected JSON object.`
  }
  throw failure
}
