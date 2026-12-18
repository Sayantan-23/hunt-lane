'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SegmentedControl, type SegmentedOption } from '@/components/ui/segmented-control'
import { useConfirm } from '@/hooks/use-confirm'
import { apiClient } from '@/lib/api-client'
import { StatusPill } from '@/components/ui/status-pill'
import { CopyButton } from '@/components/documents/copy-button'
import { CopyField } from './copy-field'
import { SecretCallout } from './secret-callout'
import { AdminDetails, SettingsCard } from './settings-card'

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

const clientOptions: SegmentedOption<Client>[] = [
  { value: 'Claude Code', label: 'Claude Code' },
  { value: 'Codex CLI', label: 'Codex CLI' },
]
const accessOptions: SegmentedOption<Access>[] = [
  { value: 'read', label: 'Read only' },
  { value: 'read-write', label: 'Read + save drafts' },
]

const settingsKey = ['mcp-settings'] as const
const tokenEnv = 'HUNTLANE_MCP_TOKEN'

function instructions(client: Client, endpoint: string) {
  const register = client === 'Codex CLI'
    ? `codex mcp add huntlane --url ${endpoint} --bearer-token-env-var ${tokenEnv}`
    : `claude mcp add --transport http huntlane ${endpoint} --header 'Authorization: Bearer \${${tokenEnv}}'`
  return `read -rsp 'HuntLane MCP token: ' ${tokenEnv}\nexport ${tokenEnv}\n${register}`
}

function SetupStep({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="min-w-0 space-y-2">
      <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
        <span aria-hidden="true" className="inline-flex size-5 items-center justify-center rounded-full bg-muted font-mono text-xs text-muted-foreground">{n}</span>
        {title}
      </p>
      {children}
    </li>
  )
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
  const [client, setClient] = useState<Client>('Claude Code')
  const [name, setName] = useState<string>('Claude Code')
  const [access, setAccess] = useState<Access>('read')
  const [token, setToken] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function updateOpen(next: boolean) {
    if (creating) return
    setOpen(next)
    if (!next) {
      setToken(null)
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
        name: name.trim(), access,
      })
      setToken(created.rawKey)
      void queryClient.invalidateQueries({ queryKey: settingsKey })
    } catch {
      setError('Could not create the MCP token. Try again.')
    } finally {
      setCreating(false)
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

  const command = data?.endpoint ? instructions(client, data.endpoint) : ''
  const status = !data ? undefined
    : !data.enabled ? { label: 'Off', tone: 'warning' as const }
    : data.tokens?.length ? { label: 'Connected', tone: 'positive' as const }
    : { label: 'Ready', tone: 'neutral' as const }

  return (
    <SettingsCard
      title="AI assistants (MCP)"
      description="Let Claude Code or Codex CLI on this computer read your jobs, personas and documents, and optionally save new drafts. The assistant uses its own AI; it doesn’t need HuntLane’s AI provider."
      status={status}
    >
      <div className="space-y-4">
        {isLoading && <p className="text-sm text-muted-foreground">Loading MCP settings…</p>}
        {isError && <p role="alert" className="text-sm text-destructive">Could not load MCP settings.</p>}
        {data && !data.enabled && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Not available on this installation.</p>
            <AdminDetails>Set <code>ENABLE_MCP=true</code> and restart the backend.</AdminDetails>
          </div>
        )}
        {data?.enabled && (
          <ol className="list-inside list-decimal space-y-1 text-sm text-muted-foreground">
            <li>Create a connection token for your assistant.</li>
            <li>Run the setup command it shows you in a terminal.</li>
            <li>Ask your assistant to draft a résumé or cover letter for a saved job.</li>
          </ol>
        )}
        {data?.enabled && data.endpoint && (
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-foreground">Server address</p>
            <CopyField value={data.endpoint} copyLabel="Copy server address" />
          </div>
        )}
        {!!data?.tokens?.length && (
          <ul className="divide-y divide-border">
            {data.tokens.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-4 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <p className="truncate text-sm font-medium">{item.name}</p>
                  <StatusPill tone="neutral">{item.access === 'read-write' ? 'Read + save drafts' : 'Read only'}</StatusPill>
                </div>
                <Button type="button" variant="softDestructive" size="sm" disabled={revoke.isPending} onClick={() => void revokeToken(item)}>Revoke</Button>
              </li>
            ))}
          </ul>
        )}
        {revoke.isError && <p role="alert" className="text-sm text-destructive">Could not revoke the token.</p>}
        {data?.enabled && data.endpoint && (
          <Dialog open={open} onOpenChange={updateOpen}>
            <DialogTrigger asChild>
              <Button type="button" size="sm" variant="outline">Create connection token</Button>
            </DialogTrigger>
            <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
              <DialogTitle className="text-lg font-semibold">{token ? `Connect ${client}` : 'Create a connection'}</DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">
                {token
                  ? 'Finish setup in a terminal. This token is shown only once.'
                  : 'Choose your assistant and what it may do. You’ll get a one-time token to paste into its setup.'}
              </DialogDescription>
              {token ? (
                <>
                  <ol className="min-w-0 space-y-4">
                    <SetupStep n={1} title="Copy your token">
                      <SecretCallout>
                        <CopyField value={token} copyLabel="Copy token" />
                        <p className="text-xs text-muted-foreground">You won’t see this token again.</p>
                      </SecretCallout>
                    </SetupStep>
                    <SetupStep n={2} title="Run this in a terminal">
                      {/* Copy sits above the block, not over it: a pinned button hid line 1 on narrow screens. */}
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex justify-end">
                          <CopyButton getText={() => command} ariaLabel="Copy setup command" className="h-7" />
                        </div>
                        <pre className="overflow-x-auto whitespace-pre rounded-lg border border-border bg-muted/50 p-3 font-mono text-xs">{command}</pre>
                      </div>
                      <p className="text-xs text-muted-foreground">It asks for the token, then registers HuntLane with {client}.</p>
                    </SetupStep>
                    <SetupStep n={3} title={`Start ${client} from the same terminal`}>
                      <p className="text-xs text-muted-foreground">Then ask it to draft a résumé or cover letter for one of your saved jobs.</p>
                    </SetupStep>
                  </ol>
                  <div className="mt-2 flex justify-end gap-2">
                    <Button type="button" size="sm" onClick={() => updateOpen(false)}>Done</Button>
                  </div>
                </>
              ) : (
                <form onSubmit={(event) => void create(event)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Assistant</Label>
                    <SegmentedControl<Client>
                      aria-label="Assistant"
                      value={client}
                      onValueChange={(selected) => { setClient(selected); setName(selected) }}
                      options={clientOptions}
                      className="flex w-full [&>button]:flex-1 [&>button]:justify-center"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mcp-connection-name">Connection name</Label>
                    <Input id="mcp-connection-name" aria-describedby="mcp-connection-name-help" value={name}
                      onChange={(event) => setName(event.currentTarget.value)} required maxLength={100} />
                    <p id="mcp-connection-name-help" className="text-xs text-muted-foreground">Shown in your settings so you can tell connections apart.</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Access</Label>
                    <SegmentedControl<Access>
                      aria-label="Access"
                      aria-describedby="mcp-access-help"
                      value={access}
                      onValueChange={setAccess}
                      options={accessOptions}
                      className="flex w-full [&>button]:flex-1 [&>button]:justify-center"
                    />
                    <p id="mcp-access-help" className="text-xs text-muted-foreground">
                      {access === 'read'
                        ? 'Can read your jobs, personas, résumés and cover letters.'
                        : 'Can also create new résumé and cover-letter drafts. It can never edit or delete existing ones.'}
                    </p>
                  </div>
                  {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
                  <div className="mt-2 flex justify-end gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={creating} onClick={() => updateOpen(false)}>Cancel</Button>
                    <Button type="submit" size="sm" disabled={creating || !name.trim()}>{creating ? 'Creating…' : 'Create token'}</Button>
                  </div>
                </form>
              )}
            </DialogContent>
          </Dialog>
        )}
      </div>
      {confirmDialog}
    </SettingsCard>
  )
}
