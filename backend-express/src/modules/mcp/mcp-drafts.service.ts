import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getEnv } from '@/config/env.js'
import { getDb } from '@/db/client.js'
import { mcpDrafts } from '@/db/schema/mcp-drafts.js'
import { coverLetters } from '@/db/schema/cover-letters.js'
import { generatedResumes } from '@/db/schema/generated-resumes.js'
import { hashToken } from '@/modules/auth/auth.tokens.js'
import { AdhocJobInputSchema } from '@/modules/cover-letters/cover-letters.schema.js'
import { jobs } from '@/db/schema/jobs.js'
import { personas } from '@/db/schema/personas.js'
import { AppError } from '@/shared/errors.js'
import { ResumeContentSchema } from '@/shared/resume-content.schema.js'

const draftInput = {
  requestId: z.string().uuid().describe('Create a new UUID for each draft. Reuse it only when retrying the same draft.'),
  personaId: z.string().uuid(),
  jobId: z.string().uuid().optional(),
  job: AdhocJobInputSchema.optional().describe('Pasted job description. Supply only when jobId is absent.'),
  title: z.string().trim().min(1).max(200),
}

export const saveCoverLetterInput = {
  ...draftInput,
  bodyMarkdown: z.string().trim().min(1).max(50_000),
}

export const saveResumeInput = {
  ...draftInput,
  content: ResumeContentSchema,
}

const CoverLetterDraft = z.object(saveCoverLetterInput)
const ResumeDraft = z.object(saveResumeInput)
type Draft = z.infer<typeof CoverLetterDraft> | z.infer<typeof ResumeDraft>
type DocumentKind = 'cover-letter' | 'resume'

async function save(userId: string, kind: DocumentKind, input: Draft) {
  if (Boolean(input.jobId) === Boolean(input.job)) {
    throw new AppError('VALIDATION_ERROR', 'Provide exactly one of jobId or job')
  }
  const fingerprint = hashToken(JSON.stringify(input))
  const id = await getDb().transaction(async (tx) => {
    const newId = randomUUID()
    const [claim] = await tx.insert(mcpDrafts).values({
      userId, kind, requestId: input.requestId, fingerprint, documentId: newId,
    }).onConflictDoNothing().returning({ id: mcpDrafts.documentId })

    if (!claim) {
      const [previous] = await tx.select().from(mcpDrafts).where(and(
        eq(mcpDrafts.userId, userId),
        eq(mcpDrafts.kind, kind),
        eq(mcpDrafts.requestId, input.requestId),
      ))
      if (!previous || previous.fingerprint !== fingerprint) {
        throw new AppError('CONFLICT', 'This request ID already belongs to another draft')
      }
      return previous.documentId
    }

    const [persona] = await tx.select({ id: personas.id }).from(personas).where(and(
      eq(personas.userId, userId), eq(personas.id, input.personaId),
    ))
    if (!persona) throw new AppError('NOT_FOUND', 'Persona not found')
    if (input.jobId) {
      const [job] = await tx.select({ id: jobs.id }).from(jobs).where(and(
        eq(jobs.userId, userId), eq(jobs.id, input.jobId),
      ))
      if (!job) throw new AppError('NOT_FOUND', 'Job not found')
    }

    const document = {
      id: claim.id,
      userId,
      personaId: input.personaId,
      jobId: input.jobId ?? null,
      title: input.title,
    }
    if ('bodyMarkdown' in input) {
      const { job } = input
      const adhocJob = job ? {
        title: job.title, company: job.company, ...(job.description ? { description: job.description } : {}),
      } : null
      await tx.insert(coverLetters).values({ ...document, adhocJob, bodyMarkdown: input.bodyMarkdown })
    } else {
      await tx.insert(generatedResumes).values({ ...document, content: input.content })
    }
    return claim.id
  })
  return { id, url: documentUrl(kind, id) }
}

export function documentUrl(kind: DocumentKind, id: string): string {
  const path = kind === 'cover-letter' ? `/app/cover-letters/${id}` : `/app/resumes?resume=${id}`
  return new URL(path, getEnv().MCP_APP_URL).href
}

export function saveCoverLetter(userId: string, input: z.input<typeof CoverLetterDraft>) {
  return save(userId, 'cover-letter', CoverLetterDraft.parse(input))
}

export function saveResume(userId: string, input: z.input<typeof ResumeDraft>) {
  return save(userId, 'resume', ResumeDraft.parse(input))
}
