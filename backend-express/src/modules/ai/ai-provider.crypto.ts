import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { getEnv } from '@/config/env.js'
import { AppError } from '@/shared/errors.js'
import type { AiProvider } from './ai-provider.schema.js'

export function personalKeysAvailable() {
  return Boolean(getEnv().AI_CREDENTIAL_ENCRYPTION_KEY)
}

function encryptionKey() {
  const configured = getEnv().AI_CREDENTIAL_ENCRYPTION_KEY
  if (!configured) throw new AppError('SERVICE_UNAVAILABLE', 'Personal API keys are disabled on this installation')
  return Buffer.from(configured, 'hex')
}

export function encryptApiKey(userId: string, provider: AiProvider, apiKey: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv)
  cipher.setAAD(Buffer.from(`${userId}:${provider}`))
  const ciphertext = Buffer.concat([cipher.update(apiKey, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), ciphertext].map((value) => value.toString('base64')).join('.')
}

export function decryptApiKey(userId: string, provider: AiProvider, encryptedKey: string): string {
  const key = encryptionKey()
  const [iv, tag, data] = encryptedKey.split('.')
  if (!iv || !tag || !data) throw new AppError('SERVICE_UNAVAILABLE', 'Reconnect your AI provider to continue')
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'))
    decipher.setAAD(Buffer.from(`${userId}:${provider}`))
    decipher.setAuthTag(Buffer.from(tag, 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8')
  } catch {
    throw new AppError('SERVICE_UNAVAILABLE', 'Reconnect your AI provider to continue')
  }
}
