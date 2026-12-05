import { randomBytes } from 'node:crypto'
import { AppError } from '@/shared/errors.js'
import { logger } from '@/shared/logger.js'
import { hashSecret, compareSecret } from '@/modules/auth/auth.tokens.js'
import { apiKeysRepository } from './api-keys.repository.js'
import type { ApiKeyRow, McpAccess } from '@/db/schema/api-keys.js'
import type { ApiKeyPublic, CreatedApiKey } from './api-keys.schema.js'

const KEY_PREFIX = 'jv_'
const MCP_PREFIX = 'hl_mcp_'
const SECRET_BYTES = 24 // → 48 hex chars
// Include eight hex chars of the secret in the stored lookup prefix.
const LOOKUP_CHARS = 8

function generateRawKey(prefix: string): { rawKey: string; keyPrefix: string } {
  const rawKey = prefix + randomBytes(SECRET_BYTES).toString('hex')
  return { rawKey, keyPrefix: rawKey.slice(0, prefix.length + LOOKUP_CHARS) }
}

function toPublic(row: ApiKeyRow): ApiKeyPublic {
  return {
    id: row.id,
    name: row.name,
    keyPrefix: row.keyPrefix,
    lastUsedAt: row.lastUsedAt,
    createdAt: row.createdAt,
  }
}

async function createKey(userId: string, name: string): Promise<CreatedApiKey> {
  const { rawKey, keyPrefix } = generateRawKey(KEY_PREFIX)
  const keyHash = await hashSecret(rawKey)
  const row = await apiKeysRepository.create({ userId, name, keyPrefix, keyHash })
  return { ...toPublic(row), rawKey }
}

async function list(userId: string): Promise<ApiKeyPublic[]> {
  const rows = await apiKeysRepository.listActiveForUser(userId)
  return rows.map(toPublic)
}

async function revoke(userId: string, id: string): Promise<void> {
  const ok = await apiKeysRepository.revoke(userId, id)
  if (!ok) throw new AppError('NOT_FOUND', 'API key not found')
}

/**
 * Verifies a raw `X-API-Key`. Narrows to active rows by prefix, then bcrypt-
 * compares. On success, best-effort stamps last-used and returns the owner.
 * Returns null for any non-match (caller maps that to 401).
 */
async function verifyKey(rawKey: string, prefix: string, mcp: boolean) {
  if (!rawKey.startsWith(prefix) || !/^[0-9a-f]{48}$/.test(rawKey.slice(prefix.length))) return null
  const keyPrefix = rawKey.slice(0, prefix.length + LOOKUP_CHARS)
  const candidates = mcp
    ? await apiKeysRepository.findActiveByPrefix(keyPrefix, true)
    : await apiKeysRepository.findActiveByPrefix(keyPrefix)
  for (const row of candidates) {
    if (await compareSecret(rawKey, row.keyHash)) {
      apiKeysRepository.touchLastUsed(row.id).catch((err: unknown) => {
        logger.warn({ err, apiKeyId: row.id }, 'failed to stamp api key last-used')
      })
      return row
    }
  }
  return null
}

async function verifyRawKey(rawKey: string): Promise<{ id: string; userId: string } | null> {
  const row = await verifyKey(rawKey, KEY_PREFIX, false)
  return row ? { id: row.id, userId: row.userId } : null
}

async function verifyMcp(rawKey: string) {
  const row = await verifyKey(rawKey, MCP_PREFIX, true)
  if (!row || (row.mcpAccess !== 'read' && row.mcpAccess !== 'read-write')) return null
  return { id: row.id, userId: row.userId, access: row.mcpAccess }
}

async function createMcp(userId: string, name: string, access: McpAccess) {
  const { rawKey, keyPrefix } = generateRawKey(MCP_PREFIX)
  const keyHash = await hashSecret(rawKey)
  const row = await apiKeysRepository.create({ userId, name, keyPrefix, keyHash, mcpAccess: access })
  return { ...toPublic(row), rawKey, access }
}

async function listMcp(userId: string) {
  const rows = await apiKeysRepository.listActiveForUser(userId, true)
  return rows.map((row) => ({ ...toPublic(row), access: row.mcpAccess }))
}

async function revokeMcp(userId: string, id: string) {
  if (!await apiKeysRepository.revoke(userId, id, true)) {
    throw new AppError('NOT_FOUND', 'MCP token not found')
  }
}

export const apiKeysService = { createKey, list, revoke, verifyRawKey, verifyMcp, createMcp, listMcp, revokeMcp }
