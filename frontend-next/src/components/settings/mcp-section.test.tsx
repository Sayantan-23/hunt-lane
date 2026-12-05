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
  it('defaults to read access and reveals a token only while its dialog is open', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ enabled: true, endpoint: 'http://127.0.0.1:3101/mcp', tokens: [] })
    vi.mocked(apiClient.post).mockResolvedValue({ rawKey: 'synthetic-token' })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const user = userEvent.setup()
    render(<QueryClientProvider client={queryClient}><McpSection /></QueryClientProvider>)

    await user.click(await screen.findByRole('button', { name: 'Create connection token' }))
    expect(screen.getByRole('checkbox', { name: 'Allow saving new drafts' })).not.toBeChecked()
    await user.selectOptions(screen.getByRole('combobox', { name: 'MCP client' }), 'Claude Code')
    await user.click(screen.getByRole('button', { name: 'Create token' }))

    expect(await screen.findByDisplayValue('synthetic-token')).toBeInTheDocument()
    expect(screen.getByText(/claude mcp add/)).toHaveTextContent('Bearer ${HUNTLANE_MCP_TOKEN}')
    expect(apiClient.post).toHaveBeenCalledWith('/api/mcp-settings/tokens', { name: 'Claude Code', access: 'read' })
    expect(queryClient.getMutationCache().getAll()).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByDisplayValue('synthetic-token')).not.toBeInTheDocument()
  })
})
