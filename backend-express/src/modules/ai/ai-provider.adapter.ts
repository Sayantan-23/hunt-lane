import { GoogleGenAI } from '@google/genai'
import { AppError } from '@/shared/errors.js'
import { mapProviderError } from './ai-provider-errors.js'
import type { AiProvider } from './ai-provider.schema.js'

export const DEFAULT_AI_MODELS: Record<AiProvider, string> = {
  gemini: 'gemini-3.5-flash',
  openrouter: 'openai/gpt-4.1-mini',
  openai: 'gpt-4.1-mini',
  anthropic: 'claude-sonnet-4-6',
}

export interface ProviderCredentials {
  provider: AiProvider
  model: string
  apiKey: string
}

interface CompletionOptions {
  json?: boolean
  maxTokens?: number
}

const TIMEOUT_MS = 60_000

async function postJson<T>(url: string, headers: Record<string, string>, body: object): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw Object.assign(new Error('Provider request failed'), { status: response.status })
  return await response.json() as T
}

export async function complete(
  { provider, model, apiKey }: ProviderCredentials,
  prompt: string,
  options: CompletionOptions = {},
): Promise<string> {
  const messages = [{ role: 'user', content: prompt }]
  const { json, maxTokens } = options
  let text: string | null | undefined
  try {
    if (provider === 'gemini') {
      const client = new GoogleGenAI({ apiKey, httpOptions: { timeout: TIMEOUT_MS } })
      const config = {
        ...(json ? { responseMimeType: 'application/json' } : {}),
        ...(maxTokens ? { maxOutputTokens: maxTokens } : {}),
      }
      const response = await client.models.generateContent({ model, contents: prompt, config })
      text = response.text
    } else if (provider === 'anthropic') {
      const response = await postJson<{ content?: Array<{ type: string; text?: string }> }>(
        'https://api.anthropic.com/v1/messages',
        { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        {
          model,
          messages,
          max_tokens: maxTokens ?? 8192,
          ...(json ? { system: 'Return only a JSON object without Markdown fences or commentary.' } : {}),
        },
      )
      text = response.content?.filter((block) => block.type === 'text').map((block) => block.text).join('')
    } else {
      const url = provider === 'openrouter'
        ? 'https://openrouter.ai/api/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions'
      const response = await postJson<{
        choices?: Array<{ message?: { content?: string | null }; error?: { code?: number } }>
        error?: { code?: number }
      }>(url, { Authorization: `Bearer ${apiKey}` }, {
        model,
        messages,
        ...(maxTokens ? { max_completion_tokens: maxTokens } : {}),
        ...(json ? { response_format: { type: 'json_object' } } : {}),
        ...(json && provider === 'openrouter' ? { provider: { require_parameters: true } } : {}),
      })
      const providerError = response.error ?? response.choices?.[0]?.error
      if (providerError) throw Object.assign(new Error('Provider request failed'), { status: providerError.code })
      text = response.choices?.[0]?.message?.content
    }
  } catch (err) {
    throw mapProviderError(err)
  }
  // Let structured output parsing handle an empty model response with its retry.
  if (!text && !json) throw new AppError('INTERNAL_ERROR', 'AI returned an empty response')
  return text ?? ''
}
