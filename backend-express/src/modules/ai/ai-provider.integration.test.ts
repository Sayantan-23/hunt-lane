import { randomUUID } from 'node:crypto'
import type { Express } from 'express'
import { inArray } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { closeDb, getDb } from '@/db/client.js'
import { users } from '@/db/schema/users.js'
import { aiProviderRepository } from './ai-provider.repository.js'
import { decryptApiKey } from './ai-provider.crypto.js'

const API_KEY = 'fixture-provider-key'
const userIds: string[] = []
let app: Express
let aiService: typeof import('./ai-provider.service.js').aiService
let firstToken: string
let secondToken: string

beforeAll(async () => {
  process.env['NODE_ENV'] = 'test'
  process.env['DATABASE_URL'] ??= 'postgres://postgres:postgres@localhost:5433/huntlane'
  process.env['CORS_ORIGINS'] = 'http://localhost:8080'
  process.env['JWT_SECRET'] = 'a'.repeat(32)
  process.env['LOG_LEVEL'] = 'silent'
  process.env['AI_CREDENTIAL_ENCRYPTION_KEY'] = 'ab'.repeat(32)
  process.env['GEMINI_API_KEY'] = 'fixture-instance-gemini'
  const { createApp } = await import('@/app.js')
  const { signAccessToken } = await import('@/modules/auth/auth.tokens.js')
  app = createApp()
  aiService = (await import('./ai-provider.service.js')).aiService
  const first = { id: randomUUID(), name: 'A', email: `ai-${randomUUID()}@example.com` }
  const second = { id: randomUUID(), name: 'B', email: `ai-${randomUUID()}@example.com` }
  userIds.push(first.id, second.id)
  await getDb().insert(users).values([first, second])
  firstToken = `Bearer ${signAccessToken(first, randomUUID())}`
  secondToken = `Bearer ${signAccessToken(second, randomUUID())}`
})

afterEach(() => vi.unstubAllGlobals())

afterAll(async () => {
  if (userIds.length) await getDb().delete(users).where(inArray(users.id, userIds))
  await closeDb()
})

it('isolates personal credentials, validates model access, and preserves the server-default opt-out', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const path = '/api/ai/connection'

  expect((await request(app).get(path)).status).toBe(401)
  expect((await request(app).get('/api/ai/status')).body.data.enabled).toBe(true)
  expect((await request(app).get(path).set('Authorization', secondToken)).body.data.source).toBe('instance')

  const connected = await request(app).put(path).set('Authorization', firstToken)
    .send({ provider: 'openai', apiKey: API_KEY })
  expect(connected.status).toBe(200)
  expect(connected.body.data).toMatchObject({ source: 'personal', provider: 'openai', modelOverride: null })
  expect(connected.text).not.toContain(API_KEY)

  const [firstId, secondId] = userIds as [string, string]
  const row = await aiProviderRepository.get(firstId)
  expect(row?.encryptedKey).toEqual(expect.any(String))
  expect(row?.encryptedKey).not.toContain(API_KEY)
  expect(await aiProviderRepository.get(secondId)).toBeNull()
  if (!row?.encryptedKey) throw new Error('Missing credential fixture')
  expect(() => decryptApiKey(secondId, 'openai', row.encryptedKey ?? '')).toThrow('Reconnect your AI provider')

  send.mockResolvedValueOnce(new Response(null, { status: 404 }))
  const forbidden = await request(app).patch(`${path}/model`).set('Authorization', firstToken)
    .send({ model: 'restricted-model' })
  expect(forbidden.body.message).toMatch(/unavailable/)
  expect((await aiProviderRepository.get(firstId))?.model).toBeNull()

  send.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: '{"ok":true}' } }] }))
  const verified = await request(app).post(`${path}/test`).set('Authorization', firstToken)
  expect(verified.status).toBe(204)

  send.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: 'a letter' } }] }))
  await expect(aiService.generateText(firstId, 'Draft a letter')).resolves.toBe('a letter')
  expect(send).toHaveBeenLastCalledWith('https://api.openai.com/v1/chat/completions', expect.objectContaining({
    headers: expect.objectContaining({ Authorization: `Bearer ${API_KEY}` }),
  }))

  send.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: 'bad JSON' } }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: '{"answer":"corrected"}' } }] }))
  await expect(aiService.generateStructured(firstId, 'Return JSON', z.object({ answer: z.string() })))
    .resolves.toEqual({ answer: 'corrected' })

  const disconnected = await request(app).delete(path).set('Authorization', firstToken)
  expect(disconnected.body.data.source).toBe('none')
  expect((await request(app).get('/api/ai/status').set('Authorization', firstToken)).body.data.enabled).toBe(false)
  expect((await request(app).get('/api/ai/status').set('Authorization', secondToken)).body.data.enabled).toBe(true)
  await expect(aiService.generateText(firstId, 'A draft')).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' })
})

it('turns server AI back on after an opt-out or a personal key, and reports server availability', async () => {
  const path = '/api/ai/connection'
  const [firstId, secondId] = userIds as [string, string]

  const initial = await request(app).get(path).set('Authorization', secondToken)
  expect(initial.body.data).toMatchObject({ source: 'instance', serverAvailable: true })

  await request(app).delete(path).set('Authorization', secondToken)
  expect((await request(app).get(path).set('Authorization', secondToken)).body.data.source).toBe('none')
  const restored = await request(app).post(`${path}/server`).set('Authorization', secondToken)
  expect(restored.status).toBe(200)
  expect(restored.body.data).toMatchObject({ source: 'instance', serverAvailable: true })
  expect(await aiProviderRepository.get(secondId)).toBeNull()

  await request(app).put(path).set('Authorization', firstToken).send({ provider: 'openai', apiKey: API_KEY })
  const replaced = await request(app).post(`${path}/server`).set('Authorization', firstToken)
  expect(replaced.body.data.source).toBe('instance')
  expect(await aiProviderRepository.get(firstId)).toBeNull()

  const { geminiService } = await import('./gemini.service.js')
  const spy = vi.spyOn(geminiService, 'isAiEnabled').mockReturnValue(false)
  try {
    const unavailable = await request(app).post(`${path}/server`).set('Authorization', firstToken)
    expect(unavailable.status).toBe(503)
    expect((await request(app).get(path).set('Authorization', firstToken)).body.data)
      .toMatchObject({ source: 'none', serverAvailable: false })
  } finally {
    spy.mockRestore()
  }
  expect((await request(app).post(`${path}/server`)).status).toBe(401)
})
