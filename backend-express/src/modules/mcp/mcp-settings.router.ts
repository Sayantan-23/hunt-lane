import { Router, type Request } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { getEnv } from '@/config/env.js'
import { authMiddleware } from '@/middleware/auth.middleware.js'
import { validate } from '@/middleware/validate.middleware.js'
import { apiKeysService } from '@/modules/api-keys/api-keys.service.js'
import { asyncHandler } from '@/shared/async-handler.js'
import { AppError } from '@/shared/errors.js'

const createToken = z.object({
  name: z.string().trim().min(1).max(100),
  access: z.enum(['read', 'read-write']),
})
const tokenParams = z.object({ id: z.string().uuid() })

function requireUserId(req: Request): string {
  const id = req.user?.id
  if (!id) throw new AppError('UNAUTHORIZED', 'Authentication required')
  return id
}

const router = Router()
router.use(authMiddleware)
router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  next()
})

router.get('/', asyncHandler(async (req, res) => {
  const { ENABLE_MCP, MCP_PORT } = getEnv()
  res.json({
    data: {
      enabled: ENABLE_MCP,
      endpoint: ENABLE_MCP ? `http://127.0.0.1:${MCP_PORT}/mcp` : null,
      tokens: await apiKeysService.listMcp(requireUserId(req)),
    },
  })
}))

router.post('/tokens', rateLimit({
  windowMs: 15 * 60_000,
  max: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
}), validate(createToken), asyncHandler(async (req, res) => {
  if (!getEnv().ENABLE_MCP) throw new AppError('SERVICE_UNAVAILABLE', 'Local MCP is disabled')
  const { name, access } = createToken.parse(req.body)
  const token = await apiKeysService.createMcp(requireUserId(req), name, access)
  res.status(201).json({ data: token })
}))

router.delete('/tokens/:id', validate(tokenParams, 'params'), asyncHandler(async (req, res) => {
  const { id } = tokenParams.parse(req.params)
  await apiKeysService.revokeMcp(requireUserId(req), id)
  res.status(204).end()
}))

export { router as mcpSettingsRouter }
