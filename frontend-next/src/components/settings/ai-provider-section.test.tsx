import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('@/lib/api-client', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

import { apiClient } from '@/lib/api-client'
import { AiProviderSection } from './ai-provider-section'

const api = vi.mocked(apiClient)
const none = { source: 'none', configurable: true, serverAvailable: false, provider: null, model: null, modelOverride: null }
const connected = { source: 'personal', configurable: true, serverAvailable: false, provider: 'openai', model: 'gpt-4.1-mini', modelOverride: null }

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllEnvs())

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
  expect(await screen.findByText('gpt-4.1-mini')).toBeInTheDocument()
  expect(screen.getByText('Your key')).toBeInTheDocument()
  expect(api.put).toHaveBeenCalledWith('/api/ai/connection', { provider: 'openai', apiKey: 'sample-key' })
  expect(screen.queryByLabelText('API key')).toBeNull()
  expect(queryClient.getMutationCache().getAll()).toHaveLength(0)

  await user.click(screen.getByRole('button', { name: 'Change model' }))
  await user.type(screen.getByLabelText('Model ID'), 'alternative')
  await user.click(screen.getByRole('button', { name: 'Save model' }))
  expect(await screen.findByText('alternative')).toBeInTheDocument()
  expect(api.patch).toHaveBeenCalledWith('/api/ai/connection/model', { model: 'alternative' })

  await user.click(screen.getByRole('button', { name: 'Disconnect' }))
  expect(await screen.findByText('Disconnect your key?')).toBeInTheDocument()
  expect(api.delete).not.toHaveBeenCalled()
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Disconnect' }))
  expect(await screen.findByLabelText('API key')).toHaveValue('')
  expect(api.delete).toHaveBeenCalledWith('/api/ai/connection')
  expect(screen.getByText('Off')).toBeInTheDocument()
})

function renderSection() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={queryClient}><AiProviderSection /></QueryClientProvider>)
}

it('shows a shared server key without the admin detail in the main copy', async () => {
  api.get.mockResolvedValue({ source: 'instance', configurable: false, serverAvailable: true, provider: 'gemini', model: 'gemini-2.5-flash', modelOverride: null })
  renderSection()
  expect(await screen.findByText('Server key')).toBeInTheDocument()
  expect(screen.getByText(/uses a shared server key/)).toBeInTheDocument()
  expect(screen.getByText('For administrators').closest('details')).not.toHaveAttribute('open')
  expect(screen.getByText('AI_CREDENTIAL_ENCRYPTION_KEY')).toBeInTheDocument()
  expect(screen.queryByLabelText('API key')).toBeNull()
})

it('keeps AI on when turning it off is cancelled', async () => {
  const user = userEvent.setup()
  api.get.mockResolvedValue({ source: 'instance', configurable: true, serverAvailable: true, provider: 'gemini', model: 'gemini-2.5-flash', modelOverride: null })
  renderSection()
  await user.click(await screen.findByRole('button', { name: 'Disable AI' }))
  expect(await screen.findByText('Turn off AI?')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(api.delete).not.toHaveBeenCalled()
  expect(screen.getByText('Server key')).toBeInTheDocument()
  expect(screen.queryByText('For administrators')).toBeNull()
})

it('hides the administrator hint in production builds', async () => {
  vi.stubEnv('NODE_ENV', 'production')
  api.get.mockResolvedValue({ source: 'instance', configurable: false, serverAvailable: true, provider: 'gemini', model: 'gemini-2.5-flash', modelOverride: null })
  renderSection()
  expect(await screen.findByText(/uses a shared server key/)).toBeInTheDocument()
  expect(screen.queryByText('For administrators')).toBeNull()
  expect(screen.queryByText('AI_CREDENTIAL_ENCRYPTION_KEY')).toBeNull()
})

it('turns AI back on with the server key after it was disabled', async () => {
  const user = userEvent.setup()
  api.get.mockResolvedValue({ ...none, serverAvailable: true })
  api.post.mockResolvedValue({ source: 'instance', configurable: true, serverAvailable: true, provider: 'gemini', model: 'gemini-2.5-flash', modelOverride: null })
  renderSection()
  expect(await screen.findByText('AI is off for your account.')).toBeInTheDocument()
  expect(screen.getByText('Or use your own key')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Turn AI back on' }))
  expect(api.post).toHaveBeenCalledWith('/api/ai/connection/server')
  expect(await screen.findByText('AI is back on.')).toBeInTheDocument()
  expect(screen.getByText('Server key')).toBeInTheDocument()
})

it('says AI is unavailable when there is neither a server key nor personal keys', async () => {
  api.get.mockResolvedValue({ ...none, configurable: false })
  renderSection()
  expect(await screen.findByText('AI isn’t available on this installation.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Turn AI back on' })).toBeNull()
  expect(screen.queryByLabelText('API key')).toBeNull()
})

it('offers the server key from a personal connection only when the server has one', async () => {
  const user = userEvent.setup()
  api.get.mockResolvedValue({ ...connected, serverAvailable: true })
  api.post.mockResolvedValue({ source: 'instance', configurable: true, serverAvailable: true, provider: 'gemini', model: 'gemini-2.5-flash', modelOverride: null })
  renderSection()
  await user.click(await screen.findByRole('button', { name: 'Use server key instead' }))
  expect(await screen.findByText('Switch to the server key?')).toBeInTheDocument()
  expect(api.post).not.toHaveBeenCalled()
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Use server key' }))
  expect(api.post).toHaveBeenCalledWith('/api/ai/connection/server')
  expect(await screen.findByText('Server key')).toBeInTheDocument()
})

it('hides the server-key switch when the server has no key', async () => {
  api.get.mockResolvedValue(connected)
  renderSection()
  expect(await screen.findByText('gpt-4.1-mini')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Use server key instead' })).toBeNull()
})
