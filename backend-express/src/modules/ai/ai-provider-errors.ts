import { AppError } from '@/shared/errors.js'

// Walks the error `cause` chain looking for timeout/abort markers: undici
// HeadersTimeoutError, fetch AbortError, the SDK's own timeout, and the
// provider's server-side deadline (the SDK forwards httpOptions.timeout as a
// server deadline, so a slow generation comes back as HTTP 504 DEADLINE_EXCEEDED).
function isTimeoutError(err: unknown): boolean {
  let current: unknown = err
  for (let depth = 0; current && depth < 5; depth++) {
    const { name, code, status, message } = current as {
      name?: string
      code?: string
      status?: unknown
      message?: string
    }
    if (
      name === 'AbortError' ||
      name === 'HeadersTimeoutError' ||
      name === 'TimeoutError' ||
      code === 'UND_ERR_HEADERS_TIMEOUT' ||
      status === 504 ||
      /timed?\s?out|timeout|DEADLINE_EXCEEDED|deadline expired/i.test(message ?? '')
    ) {
      return true
    }
    current = (current as { cause?: unknown }).cause
  }
  return false
}

// Map provider failures without retaining response bodies that may include user data.
export function mapProviderError(err: unknown): AppError {
  if (err instanceof AppError) return err
  const status = (err as { status?: unknown } | null)?.status
  const message = err instanceof Error ? err.message : ''
  if (status === 401 || status === 403) {
    return new AppError('VALIDATION_ERROR', 'The API key is invalid or lacks permission to use this model')
  }
  if (status === 404 || status === 400 || status === 422) {
    return new AppError('VALIDATION_ERROR', 'This model is unavailable or does not support this request')
  }
  if (status === 402 || status === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(message)) {
    return new AppError('RATE_LIMITED', 'The AI service is busy or out of quota. Please try again shortly.')
  }
  if (isTimeoutError(err)) {
    return new AppError('SERVICE_UNAVAILABLE', 'The AI request timed out. Please try again.')
  }
  if (status === 503 || status === 529 || /\bUNAVAILABLE\b|overloaded|high demand/i.test(message)) {
    return new AppError('SERVICE_UNAVAILABLE', 'The AI model is currently overloaded. Please try again in a moment.')
  }
  return new AppError('INTERNAL_ERROR', 'AI service request failed')
}
