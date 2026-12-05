import express, { type ErrorRequestHandler } from 'express'
import rateLimit from 'express-rate-limit'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { apiKeysService } from '@/modules/api-keys/api-keys.service.js'
import { logger } from '@/shared/logger.js'
import { createMcpTools } from './mcp-tools.js'

export function createMcpApp(port: number) {
  const app = express()
  const localHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`])
  app.disable('x-powered-by')
  app.use('/mcp', (req, res, next) => {
    const host = req.get('host')
    const origin = req.get('origin')
    // Host blocks DNS rebinding. Only same-origin browser calls are accepted;
    // native MCP clients send no Origin and still need the bearer credential.
    if (!host || !localHosts.has(host) || (origin !== undefined && origin !== `http://${host}`)) {
      res.status(403).json({ error: 'Invalid MCP host or origin' })
      return
    }
    res.setHeader('Cache-Control', 'no-store')
    next()
  })
  app.use('/mcp', rateLimit({
    windowMs: 60_000, max: 120, standardHeaders: 'draft-7', legacyHeaders: false,
  }))
  app.post('/mcp', express.json({ limit: '128kb' }), async (req, res) => {
    try {
      const bearer = /^Bearer (\S+)$/i.exec(req.get('authorization') ?? '')?.[1]
      const principal = bearer ? await apiKeysService.verifyMcp(bearer) : null
      if (!principal) {
        res.setHeader('WWW-Authenticate', 'Bearer realm="HuntLane MCP"')
        res.status(401).json({ error: 'A valid HuntLane MCP token is required' })
        return
      }
      const tools = createMcpTools(principal.userId, principal.access === 'read-write')
      const transport = new StreamableHTTPServerTransport({
        enableJsonResponse: true,
      })
      res.once('close', () => {
        void tools.close().catch(() => logger.warn('MCP transport failed to close'))
      })
      await tools.connect(transport)
      await transport.handleRequest(req, res, req.body)
    } catch {
      logger.error('MCP request failed')
      if (!res.headersSent) res.status(500).json({ error: 'MCP request failed' })
    }
  })
  app.all('/mcp', (_req, res) => {
    res.setHeader('Allow', 'POST')
    res.status(405).end()
  })
  const invalidRequest: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
      next(error)
      return
    }
    const status = error?.status === 413 ? 413 : 400
    res.status(status).json({ error: status === 413 ? 'MCP request too large' : 'Invalid MCP request' })
  }
  app.use(invalidRequest)
  return app
}
