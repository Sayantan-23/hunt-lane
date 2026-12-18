import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { authMiddleware } from '@/middleware/auth.middleware.js'
import { validate } from '@/middleware/validate.middleware.js'
import { asyncHandler } from '@/shared/async-handler.js'
import { AppError } from '@/shared/errors.js'
import { aiController } from './ai.controller.js'
import { ChangeAiModelSchema, ConnectAiProviderSchema, TestAiProviderSchema } from './ai-provider.schema.js'

const router = Router()
// Keep the status probe available to the setup flow. Signed-in requests use
// their own connection state, including the explicit local-billing opt-out.
router.get('/status', (req, res, next) => {
  if (req.headers.authorization || req.cookies?.['accessToken']) authMiddleware(req, res, next)
  else next()
}, asyncHandler(aiController.status))

const providerTestLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new AppError('RATE_LIMITED', 'Too many AI connection tests. Try again in a minute.')),
})

router.use('/connection', authMiddleware)
router.get('/connection', asyncHandler(aiController.getConnection))
router.put('/connection', validate(ConnectAiProviderSchema), asyncHandler(aiController.connect))
router.post('/connection/test', providerTestLimiter, validate(TestAiProviderSchema), asyncHandler(aiController.testConnection))
router.patch('/connection/model', providerTestLimiter, validate(ChangeAiModelSchema), asyncHandler(aiController.changeModel))
router.delete('/connection', asyncHandler(aiController.disconnect))
router.post('/connection/server', asyncHandler(aiController.useServerDefault))

export { router as aiRouter }
