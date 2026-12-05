import { z } from 'zod'
import { AI_PROVIDERS } from '@/db/schema/ai-provider-connections.js'

const providerSchema = z.enum(AI_PROVIDERS)
const keySchema = z.string().trim().min(1).max(512).regex(/^[!-~]+$/, 'Enter a valid API key')
const modelSchema = z.string().trim().min(1).max(160).regex(/^[A-Za-z0-9._:/-]+$/, 'Enter a valid model ID')

export const ConnectAiProviderSchema = z.object({ provider: providerSchema, apiKey: keySchema }).strict()
export const TestAiProviderSchema = ConnectAiProviderSchema.optional()
export const ChangeAiModelSchema = z.object({ model: modelSchema.nullable() }).strict()

export type AiProvider = z.infer<typeof providerSchema>
export type ConnectAiProviderInput = z.infer<typeof ConnectAiProviderSchema>
