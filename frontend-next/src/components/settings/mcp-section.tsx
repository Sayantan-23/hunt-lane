'use client'

import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useConfirm } from '@/hooks/use-confirm'
import { apiClient } from '@/lib/api-client'
import { SettingsCard } from './settings-card'

type Access = 'read' | 'read-write'
type Client = 'Codex CLI' | 'Claude Code'

interface McpToken {
  id: string
  name: string
  access: Access
}
interface McpSettings {
  enabled: boolean
  endpoint: string | null
  tokens: McpToken[]
}

const settingsKey = ['mcp-settings'] as const
const tokenEnv = 'HUNTLANE_MCP_TOKEN'

function instructions(client: Client, endpoint: string) {
  const register = client === 'Codex CLI'
    ? `codex mcp add huntlane --url ${endpoint} --bearer-token-env-var ${tokenEnv}`
    : `claude mcp add --transport http huntlane ${endpoint} --header 'Authorization: Bearer \${${tokenEnv}}'`
  return `read -rsp 'HuntLane MCP token: ' ${tokenEnv}\nexport ${tokenEnv}\n${register}`
}

export function McpSection() {
  const queryClient = useQueryClient()
  const { confirm, confirmDialog } = useConfirm()
  const { data, isLoading, isError } = useQuery({
    queryKey: settingsKey,
    queryFn: () => apiClient.get<McpSettings>('/api/mcp-settings'),
  })
  const revoke = useMutation({
    mutationFn: (id: string) => apiClient.delete<void>(`/api/mcp-settings/tokens/${id}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: settingsKey }),
  })

  const [open, setOpen] = useState(false)
  const [client, setClient] = useState<Client>('Codex CLI')
  const [name, setName] = useState<string>('Codex CLI')
  const [allowDrafts, setAllowDrafts] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [copyStatus, setCopyStatus] = useState('')
  const [error, setError] = useState<string | null>(null)

  function updateOpen(next: boolean) {
    if (creating) return
    setOpen(next)
    if (!next) {
      setToken(null)
      setCopyStatus('')
      setError(null)
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creating || !name.trim()) return
    setCreating(true)
    setError(null)
    try {
      // Keep the one-time secret in this dialog only, outside the query cache.
      const created = await apiClient.post<{ rawKey: string }>('/api/mcp-settings/tokens', {
        name: name.trim(), access: allowDrafts ? 'read-write' : 'read',
      })
      setToken(created.rawKey)
      void queryClient.invalidateQueries({ queryKey: settingsKey })
    } catch {
      setError('Could not create the MCP token. Try again.')
    } finally {
      setCreating(false)
    }
  }

  async function copyToken() {
    if (!token) return
    try {
      await navigator.clipboard.writeText(token)
      setCopyStatus('Token copied.')
    } catch {
      setCopyStatus('Select the token field to copy it manually.')
    }
  }

  async function revokeToken(item: McpToken) {
    const approved = await confirm({
      title: `Revoke “${item.name}”?`,
      description: 'Assistants using this token will lose access.',
      confirmLabel: 'Revoke',
      destructive: true,
    })
    if (approved) revoke.mutate(item.id)
  }

  return (
    <SettingsCard
      title="Local MCP"
      description="Connect an assistant on this computer to your jobs, personas, and documents."
    >
      {isLoading && <p className="text-sm text-muted-foreground">Loading MCP settings…</p>}
      {isError && <p role="alert" className="text-sm text-destructive">Could not load MCP settings.</p>}
      {data && !data.enabled && (
        <p className="text-sm text-muted-foreground">Enable <code>ENABLE_MCP=true</code> and restart the backend to connect an assistant.</p>
      )}
      {!!data?.tokens?.length && (
        <ul className="divide-y divide-border">
          {data.tokens.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.name}</p>
                <p className="text-xs text-muted-foreground">{item.access === 'read-write' ? 'Read context and create drafts' : 'Read context'}</p>
              </div>
              <Button type="button" variant="ghost" size="sm" disabled={revoke.isPending} onClick={() => void revokeToken(item)}>Revoke</Button>
            </li>
          ))}
        </ul>
      )}
      {revoke.isError && <p role="alert" className="text-sm text-destructive">Could not revoke the token.</p>}
      {data?.enabled && data.endpoint && (
        <Dialog open={open} onOpenChange={updateOpen}>
          <p className="mb-3 text-sm">Server URL <code className="break-all font-mono">{data.endpoint}</code></p>
          <DialogTrigger asChild>
            <Button type="button" size="sm" variant="outline">Create connection token</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <DialogTitle className="text-lg font-semibold">{token ? 'Connect your assistant' : 'Create a connection'}</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {token ? 'Copy this token now. HuntLane only shows it once.' : 'Choose a client and grant the access it needs.'}
            </DialogDescription>
            {token ? (
              <div className="space-y-3">
                <label className="block space-y-1 text-sm">
                  <span>Token</span>
                  <Input readOnly value={token} onFocus={(event) => event.currentTarget.select()} className="font-mono" />
                </label>
                <p className="text-sm">Run these commands in Bash and start the assistant from the same terminal.</p>
                <pre className="whitespace-pre-wrap break-all rounded-md bg-muted p-3 font-mono text-xs">{instructions(client, data.endpoint)}</pre>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => void copyToken()}>Copy token</Button>
                  <Button type="button" size="sm" onClick={() => updateOpen(false)}>Done</Button>
                </div>
                {copyStatus && <p role="status" className="text-sm text-muted-foreground">{copyStatus}</p>}
              </div>
            ) : (
              <form onSubmit={(event) => void create(event)} className="space-y-3">
                <label className="block space-y-1 text-sm">
                  <span>MCP client</span>
                  <Select value={client} onChange={(event) => {
                    const selected = event.currentTarget.value === 'Claude Code' ? 'Claude Code' : 'Codex CLI'
                    setClient(selected)
                    setName(selected)
                  }}>
                    <option>Codex CLI</option>
                    <option>Claude Code</option>
                  </Select>
                </label>
                <label className="block space-y-1 text-sm">
                  <span>Connection name</span>
                  <Input value={name} onChange={(event) => setName(event.currentTarget.value)} required maxLength={100} />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={allowDrafts} onChange={(event) => setAllowDrafts(event.currentTarget.checked)} />
                  Allow saving new drafts
                </label>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button type="submit" size="sm" disabled={creating || !name.trim()}>{creating ? 'Creating…' : 'Create token'}</Button>
              </form>
            )}
          </DialogContent>
        </Dialog>
      )}
      {confirmDialog}
    </SettingsCard>
  )
}
