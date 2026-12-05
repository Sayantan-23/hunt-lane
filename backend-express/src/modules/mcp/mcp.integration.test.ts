import { randomUUID } from 'node:crypto'
import { inArray } from 'drizzle-orm'
import request from 'supertest'
import type { Express } from 'express'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getDb, closeDb } from '@/db/client.js'
import { users } from '@/db/schema/users.js'
import { jobs } from '@/db/schema/jobs.js'
import { personas } from '@/db/schema/personas.js'
import { emptyProfileContent } from '@/shared/profile-content.schema.js'

let main: Express
let mcp: Express
let cookie: string
const accounts: string[] = []
let savedJob: string
let otherJob: string
let selectedPersona: string
let otherPersona: string

beforeAll(async () => {
  process.env['DATABASE_URL'] ||= 'postgres://postgres:postgres@localhost:5433/huntlane'
  process.env['CORS_ORIGINS'] = 'http://localhost:8080'
  process.env['JWT_SECRET'] = 'a'.repeat(32)
  process.env['LOG_LEVEL'] = 'silent'
  process.env['ENABLE_MCP'] = 'true'
  delete process.env['GEMINI_API_KEY']

  const db = getDb()
  for (const name of ['Candidate', 'Other candidate']) {
    const [user] = await db.insert(users).values({
      name, email: `mcp-test-${randomUUID()}@example.com`, passwordHash: 'test',
    }).returning()
    if (!user) throw new Error('Could not seed account')
    accounts.push(user.id)
    const [job] = await db.insert(jobs).values({
      userId: user.id, title: 'Engineer', company: 'Example Company',
      snapshotMarkdown: 'Plain text for the example job.', notes: 'Private note',
    }).returning()
    const data = emptyProfileContent()
    data.basics.name = name
    const [persona] = await db.insert(personas).values({
      userId: user.id, name: 'Software', data, rawInput: 'Original import',
    }).returning()
    if (!job || !persona) throw new Error('Could not seed drafting context')
    if (accounts.length === 1) {
      const { signAccessToken } = await import('@/modules/auth/auth.tokens.js')
      cookie = `accessToken=${signAccessToken(user, randomUUID())}`
      savedJob = job.id
      selectedPersona = persona.id
    } else {
      otherJob = job.id
      otherPersona = persona.id
    }
  }
  main = (await import('@/app.js')).createApp()
  mcp = (await import('./mcp-listener.js')).createMcpApp(3101)
})

afterAll(async () => {
  if (accounts.length) await getDb().delete(users).where(inArray(users.id, accounts))
  await closeDb()
})

function rpc(token?: string) {
  const req = request(mcp).post('/mcp').set('Host', '127.0.0.1:3101')
    .set('Accept', 'application/json, text/event-stream')
  return token ? req.set('Authorization', `Bearer ${token}`) : req
}

function call(token: string, name: string, args: Record<string, unknown>) {
  return rpc(token).send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })
}

async function mint(access: 'read' | 'read-write') {
  const result = await request(main).post('/api/mcp-settings/tokens').set('Cookie', cookie).send({ name: 'Test CLI', access })
  expect(result.status).toBe(201)
  expect(result.headers['cache-control']).toBe('no-store')
  expect(result.body.data.rawKey).toMatch(/^hl_mcp_[a-f0-9]{48}$/)
  expect(result.body.data.keyHash).toBeUndefined()
  return { id: result.body.data.id as string, rawKey: result.body.data.rawKey as string }
}

describe('local MCP documents', () => {
  it('keeps credentials scoped, rejects unsafe origins and secrets in settings lists, and revokes access', async () => {
    const { id, rawKey } = await mint('read')
    const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: {
      protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' },
    } }
    expect((await rpc().send(init)).status).toBe(401)
    expect((await rpc(rawKey).set('Host', 'untrusted.test').send(init)).status).toBe(403)
    expect((await rpc(rawKey).set('Origin', 'http://127.0.0.1:8080').send(init)).status).toBe(403)
    const initialized = await rpc(rawKey).send(init)
    expect(initialized.status).toBe(200)
    expect(initialized.body.result.serverInfo.name).toBe('huntlane')

    const settings = await request(main).get('/api/mcp-settings').set('Cookie', cookie)
    expect(settings.body.data.tokens[0]).toMatchObject({ id, access: 'read' })
    expect(settings.body.data.tokens[0].rawKey).toBeUndefined()

    const extension = await request(main).post('/api/api-keys').set('Cookie', cookie).send({ name: 'Chrome' })
    expect((await rpc(extension.body.data.rawKey).send(init)).status).toBe(401)
    expect((await request(main).post('/api/extension/verify-key').set('X-API-Key', rawKey)).status).toBe(401)
    expect((await request(main).delete(`/api/api-keys/${id}`).set('Cookie', cookie)).status).toBe(404)
    expect((await request(main).delete(`/api/mcp-settings/tokens/${extension.body.data.id}`).set('Cookie', cookie)).status).toBe(404)

    const tools = await rpc(rawKey).send({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
    expect(tools.body.result.tools.map((tool: { name: string }) => tool.name)).not.toContain('save_cover_letter')
    const write = await call(rawKey, 'save_cover_letter', {})
    expect(Boolean(write.body.error || write.body.result?.isError)).toBe(true)
    expect((await request(main).delete(`/api/mcp-settings/tokens/${id}`).set('Cookie', cookie)).status).toBe(204)
    expect((await rpc(rawKey).send(init)).status).toBe(401)
  })

  it('reads only owned context and saves both draft formats without an AI provider', async () => {
    const { rawKey } = await mint('read-write')
    const jobResult = await call(rawKey, 'get_job', { id: savedJob })
    expect(jobResult.body.result.structuredContent).toMatchObject({
      id: savedJob, untrustedJobDescription: 'Plain text for the example job.',
    })
    expect(jobResult.body.result.structuredContent.notes).toBeUndefined()
    const personaResult = await call(rawKey, 'get_persona', { id: selectedPersona })
    expect(personaResult.body.result.structuredContent).toMatchObject({ id: selectedPersona, name: 'Software' })
    expect(personaResult.body.result.structuredContent.rawInput).toBeUndefined()
    for (const [tool, id] of [['get_job', otherJob], ['get_persona', otherPersona]] as const) {
      expect((await call(rawKey, tool, { id })).body.result.isError).toBe(true)
    }

    const letter = {
      requestId: randomUUID(), personaId: selectedPersona, jobId: savedJob,
      title: 'Example letter', bodyMarkdown: 'I am applying for the engineer role.',
    }
    expect((await call(rawKey, 'save_cover_letter', { ...letter, jobId: otherJob })).body.result.isError).toBe(true)
    const [first, retry] = await Promise.all([
      call(rawKey, 'save_cover_letter', letter), call(rawKey, 'save_cover_letter', letter),
    ])
    const letterResult = first.body.result.structuredContent
    expect(letterResult.url).toContain(`/app/cover-letters/${letterResult.id}`)
    expect(retry.body.result.structuredContent).toEqual(letterResult)
    expect((await call(rawKey, 'save_cover_letter', { ...letter, bodyMarkdown: 'Changed.' })).body.result.isError).toBe(true)
    const listed = await call(rawKey, 'list_documents', { kind: 'cover-letter', jobId: savedJob })
    expect(listed.body.result.structuredContent.items).toHaveLength(1)

    const resume = await call(rawKey, 'save_resume', {
      requestId: randomUUID(), personaId: selectedPersona,
      job: { title: 'Analyst', company: 'Pasted job', description: 'Analyze data.' },
      title: 'Example résumé', content: { basics: { name: 'Example candidate' } },
    })
    const resumeResult = resume.body.result.structuredContent
    expect(resumeResult.url).toContain(`/app/resumes?resume=${resumeResult.id}`)
    const saved = await call(rawKey, 'get_document', { kind: 'resume', id: resumeResult.id })
    expect(saved.body.result.structuredContent).toMatchObject({
      personaId: selectedPersona, jobId: null, content: { basics: { name: 'Example candidate' } },
    })
  })
})
