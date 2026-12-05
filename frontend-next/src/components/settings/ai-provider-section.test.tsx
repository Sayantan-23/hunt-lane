import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('@/lib/api-client', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

import { apiClient } from '@/lib/api-client'
import { AiProviderSection } from './ai-provider-section'

const api = vi.mocked(apiClient)
const none = { source: 'none', configurable: true, provider: null, model: null, modelOverride: null }
const connected = { source: 'personal', configurable: true, provider: 'openai', model: 'gpt-4.1-mini', modelOverride: null }

beforeEach(() => vi.clearAllMocks())

it('connects with a provider and key, then allows a separate model override and disconnect', async () => {
  const user = userEvent.setup()
  api.get.mockResolvedValue(none)
  api.post.mockResolvedValue(undefined)
  api.put.mockResolvedValue(connected)
  api.patch.mockResolvedValue({ ...connected, model: 'alternative', modelOverride: 'alternative' })
  api.delete.mockResolvedValue(none)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={queryClient}><AiProviderSection /></QueryClientProvider>)

  await user.selectOptions(await screen.findByLabelText('Provider'), 'openai')
  expect(screen.queryByLabelText('Model ID')).toBeNull()
  await user.type(screen.getByLabelText('API key'), 'sample-key')
  await user.click(screen.getByRole('button', { name: 'Test connection' }))
  expect(await screen.findByText('Connection test passed.')).toBeInTheDocument()
  expect(api.post).toHaveBeenCalledWith('/api/ai/connection/test', { provider: 'openai', apiKey: 'sample-key' })
  await user.click(screen.getByRole('button', { name: 'Save provider' }))
  expect(await screen.findByText('Model: gpt-4.1-mini')).toBeInTheDocument()
  expect(api.put).toHaveBeenCalledWith('/api/ai/connection', { provider: 'openai', apiKey: 'sample-key' })
  expect(screen.queryByLabelText('API key')).toBeNull()
  expect(queryClient.getMutationCache().getAll()).toHaveLength(0)

  await user.click(screen.getByRole('button', { name: 'Change model' }))
  await user.type(screen.getByLabelText('Model ID'), 'alternative')
  await user.click(screen.getByRole('button', { name: 'Save model' }))
  expect(await screen.findByText('Model: alternative')).toBeInTheDocument()
  expect(api.patch).toHaveBeenCalledWith('/api/ai/connection/model', { model: 'alternative' })

  await user.click(screen.getByRole('button', { name: 'Disconnect' }))
  expect(await screen.findByLabelText('API key')).toHaveValue('')
})
