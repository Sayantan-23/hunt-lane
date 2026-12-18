import type { Request, Response } from 'express'
import { getEnv } from '@/config/env.js'
import { AppError } from '@/shared/errors.js'
import type { ConnectAiProviderInput } from './ai-provider.schema.js'
import { aiProviderService, aiService } from './ai-provider.service.js'

function requireUserId(req: Request) {
  if (!req.user) throw new AppError('UNAUTHORIZED', 'Authentication required')
  return req.user.id
}

async function status(req: Request, res: Response): Promise<void> {
  res.setHeader('Cache-Control', 'private, no-store')
  res.status(200).json({ data: { enabled: await aiService.isAiEnabled(req.user?.id), maxPersonas: getEnv().MAX_PERSONAS } })
}

async function getConnection(req: Request, res: Response): Promise<void> {
  res.setHeader('Cache-Control', 'private, no-store')
  res.status(200).json({ data: await aiProviderService.getConnection(requireUserId(req)) })
}

async function connect(req: Request, res: Response): Promise<void> {
  res.status(200).json({ data: await aiProviderService.connect(requireUserId(req), req.body as ConnectAiProviderInput) })
}

async function testConnection(req: Request, res: Response): Promise<void> {
  await aiProviderService.testConnection(requireUserId(req), req.body as ConnectAiProviderInput | undefined)
  res.status(204).end()
}

async function changeModel(req: Request, res: Response): Promise<void> {
  const { model } = req.body as { model: string | null }
  res.status(200).json({ data: await aiProviderService.changeModel(requireUserId(req), model) })
}

async function disconnect(req: Request, res: Response): Promise<void> {
  res.status(200).json({ data: await aiProviderService.disconnect(requireUserId(req)) })
}

async function useServerDefault(req: Request, res: Response): Promise<void> {
  res.status(200).json({ data: await aiProviderService.useServerDefault(requireUserId(req)) })
}

export const aiController = { status, getConnection, connect, testConnection, changeModel, disconnect, useServerDefault }
