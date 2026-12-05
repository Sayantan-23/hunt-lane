import { afterEach, describe, expect, it, vi } from 'vitest'
import { complete, DEFAULT_AI_MODELS } from './ai-provider.adapter.js'

const generateContent = vi.hoisted(() => vi.fn())
vi.mock('@google/genai', () => ({ GoogleGenAI: class { models = { generateContent } } }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

describe('personal AI adapters', () => {
  it('uses the supplied Gemini model and enables JSON output', async () => {
    generateContent.mockResolvedValue({ text: '{"ok":true}' })
    await expect(complete({ provider: 'gemini', model: DEFAULT_AI_MODELS.gemini, apiKey: 'key' }, 'JSON', { json: true }))
      .resolves.toBe('{"ok":true}')
    expect(generateContent).toHaveBeenCalledWith({
      model: DEFAULT_AI_MODELS.gemini, contents: 'JSON', config: { responseMimeType: 'application/json' },
    })
  })

  it.each([
    ['openai', 'https://api.openai.com/v1/chat/completions'],
    ['openrouter', 'https://openrouter.ai/api/v1/chat/completions'],
  ] as const)('sends %s credentials only to the provider API', async (provider, url) => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content: '{"ok":true}' } }] }))
    vi.stubGlobal('fetch', fetcher)
    await expect(complete({ provider, model: DEFAULT_AI_MODELS[provider], apiKey: 'key' }, 'JSON', { json: true }))
      .resolves.toBe('{"ok":true}')
    expect(fetcher).toHaveBeenCalledWith(url, expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer key' }),
      redirect: 'error',
    }))
    const options = fetcher.mock.calls[0]?.[1] as RequestInit
    expect(JSON.parse(String(options.body))).toMatchObject({ response_format: { type: 'json_object' } })
  })

  it('sends Anthropic requests to Messages and extracts only text blocks', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ content: [
      { type: 'thinking' }, { type: 'text', text: 'Dear hiring manager' },
    ] }))
    vi.stubGlobal('fetch', fetcher)
    await expect(complete({ provider: 'anthropic', model: DEFAULT_AI_MODELS.anthropic, apiKey: 'key' }, 'Draft'))
      .resolves.toBe('Dear hiring manager')
    expect(fetcher).toHaveBeenCalledWith('https://api.anthropic.com/v1/messages', expect.objectContaining({
      headers: expect.objectContaining({ 'x-api-key': 'key', 'anthropic-version': '2023-06-01' }),
    }))
  })

  it.each([[401, 'VALIDATION_ERROR'], [404, 'VALIDATION_ERROR'], [402, 'RATE_LIMITED'], [429, 'RATE_LIMITED']])(
    'maps status %s to %s without reading the provider error body',
    async (status, code) => {
      const json = vi.fn()
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status, json }))
      await expect(complete({ provider: 'openai', model: DEFAULT_AI_MODELS.openai, apiKey: 'key' }, 'Draft'))
        .rejects.toMatchObject({ code })
      expect(json).not.toHaveBeenCalled()
    },
  )
})
