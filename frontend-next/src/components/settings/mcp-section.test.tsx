import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { apiClient } from '@/lib/api-client'
import { McpSection } from './mcp-section'

vi.mock('@/lib/api-client', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))

describe('Local MCP settings', () => {
  async function openDialog() {
    vi.mocked(apiClient.get).mockResolvedValue({ enabled: true, endpoint: 'http://127.0.0.1:3101/mcp', tokens: [] })
    vi.mocked(apiClient.post).mockReset().mockResolvedValue({ rawKey: 'synthetic-token' })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const user = userEvent.setup()
    render(<QueryClientProvider client={queryClient}><McpSection /></QueryClientProvider>)
    await user.click(await screen.findByRole('button', { name: 'Create connection token' }))
    return { user, queryClient }
  }

  it('defaults to read access and reveals the token and command only while the dialog is open', async () => {
    const { user, queryClient } = await openDialog()
    expect(screen.getByRole('button', { name: 'Read only' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('group', { name: 'Access' })).toHaveAccessibleDescription(/Can read your jobs/)
    await user.click(screen.getByRole('button', { name: 'Claude Code' }))
    expect(screen.getByLabelText('Connection name')).toHaveValue('Claude Code')
    await user.click(screen.getByRole('button', { name: 'Create token' }))

    expect(await screen.findByText('synthetic-token')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Connect Claude Code' })).toBeInTheDocument()
    expect(screen.getByText(/claude mcp add/)).toHaveTextContent('Bearer ${HUNTLANE_MCP_TOKEN}')
    expect(screen.getByRole('button', { name: 'Copy token' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy setup command' })).toBeInTheDocument()
    expect(apiClient.post).toHaveBeenCalledWith('/api/mcp-settings/tokens', { name: 'Claude Code', access: 'read' })
    expect(queryClient.getMutationCache().getAll()).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByText('synthetic-token')).not.toBeInTheDocument()
  })

  it('sends read-write when drafts are allowed and shows the Codex command', async () => {
    const { user } = await openDialog()
    await user.click(screen.getByRole('button', { name: 'Codex CLI' }))
    await user.click(screen.getByRole('button', { name: 'Read + save drafts' }))
    expect(screen.getByRole('group', { name: 'Access' })).toHaveAccessibleDescription(/never edit or delete/)
    await user.click(screen.getByRole('button', { name: 'Create token' }))

    expect(await screen.findByText(/codex mcp add huntlane/)).toBeInTheDocument()
    expect(apiClient.post).toHaveBeenCalledWith('/api/mcp-settings/tokens', { name: 'Codex CLI', access: 'read-write' })
  })

  it('Cancel closes the form without creating a token', async () => {
    const { user } = await openDialog()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('button', { name: 'Create token' })).toBeNull()
    expect(apiClient.post).not.toHaveBeenCalled()
  })

  function renderSection() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><McpSection /></QueryClientProvider>)
  }

  it('shows Off with the administrator detail when MCP is disabled', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ enabled: false, endpoint: null, tokens: [] })
    renderSection()
    expect(await screen.findByText('Off')).toBeInTheDocument()
    expect(screen.getByText('Not available on this installation.')).toBeInTheDocument()
    expect(screen.getByText('For administrators').closest('details')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create connection token' })).toBeNull()
  })

  it('shows Ready with the how-to and server address when enabled without tokens', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ enabled: true, endpoint: 'http://127.0.0.1:3101/mcp', tokens: [] })
    renderSection()
    expect(await screen.findByText('Ready')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText('http://127.0.0.1:3101/mcp')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy server address' })).toBeInTheDocument()
  })

  it('shows Connected and each token access as a pill', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      enabled: true,
      endpoint: 'http://127.0.0.1:3101/mcp',
      tokens: [{ id: 't1', name: 'Codex CLI', access: 'read' }, { id: 't2', name: 'Claude Code', access: 'read-write' }],
    })
    renderSection()
    expect(await screen.findByText('Connected')).toBeInTheDocument()
    expect(screen.getByText('Read only')).toBeInTheDocument()
    expect(screen.getByText('Read + save drafts')).toBeInTheDocument()
  })
})
