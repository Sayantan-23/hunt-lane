'use client'

import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { MutationErrorAlert } from '@/components/documents/mutation-error-alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { apiClient } from '@/lib/api-client'
import { AI_STATUS_KEY } from '@/lib/query-keys'
import { SettingsCard } from './settings-card'

const PROVIDERS = {
  gemini: 'Gemini',
  openrouter: 'OpenRouter',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
} as const

type Provider = keyof typeof PROVIDERS

interface Connection {
  source: 'personal' | 'instance' | 'none'
  configurable: boolean
  provider: Provider | null
  model: string | null
  modelOverride: string | null
}

const CONNECTION_PATH = '/api/ai/connection'
const CONNECTION_KEY = ['ai', 'connection'] as const

export function AiProviderSection() {
  const queryClient = useQueryClient()
  const { data: connection, error: loadError, isPending } = useQuery({
    queryKey: CONNECTION_KEY,
    queryFn: () => apiClient.get<Connection>(CONNECTION_PATH),
  })
  const [provider, setProvider] = useState<Provider>('gemini')
  const [apiKey, setApiKey] = useState('')
  const [editing, setEditing] = useState(false)
  const [model, setModel] = useState('')
  const [editingModel, setEditingModel] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [message, setMessage] = useState('')

  // Keep keys out of TanStack Query's mutation cache and devtools.
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    setMessage('')
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err : new Error('AI settings could not be updated'))
    } finally {
      setBusy(false)
    }
  }

  function updateConnection(next: Connection) {
    queryClient.setQueryData(CONNECTION_KEY, next)
    void queryClient.invalidateQueries({ queryKey: AI_STATUS_KEY })
  }

  function test(useEnteredKey: boolean) {
    void run(async () => {
      await apiClient.post<void>(`${CONNECTION_PATH}/test`, useEnteredKey ? { provider, apiKey } : undefined)
      setMessage('Connection test passed.')
    })
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void run(async () => {
      updateConnection(await apiClient.put<Connection>(CONNECTION_PATH, { provider, apiKey }))
      setApiKey('')
      setEditing(false)
      setMessage('Provider saved.')
    })
  }

  function saveModel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void run(async () => {
      updateConnection(await apiClient.patch<Connection>(`${CONNECTION_PATH}/model`, { model: model.trim() || null }))
      setEditingModel(false)
      setMessage('Model updated.')
    })
  }

  function disconnect() {
    void run(async () => {
      updateConnection(await apiClient.delete<Connection>(CONNECTION_PATH))
      setEditingModel(false)
      setMessage('Provider disconnected.')
    })
  }

  function startEditing() {
    if (connection?.provider) setProvider(connection.provider)
    setEditingModel(false)
    setEditing(true)
    setError(null)
    setMessage('')
  }

  const showKeyForm = connection?.configurable && (editing || connection.source === 'none')

  return (
    <SettingsCard title="AI provider" description="Use your own API key for generation and résumé import.">
      <div id="ai-provider" className="max-w-md space-y-3">
        {isPending && <p className="text-sm text-muted-foreground">Loading AI settings…</p>}
        {connection && !connection.configurable && (
          <p className="text-sm text-muted-foreground">Personal keys are disabled. Set <code>AI_CREDENTIAL_ENCRYPTION_KEY</code> on the server to enable them.</p>
        )}

        {showKeyForm ? (
          <form onSubmit={save} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="ai-provider-choice">Provider</Label>
              <Select id="ai-provider-choice" value={provider} onChange={(event) => {
                setProvider(event.target.value as Provider)
                setApiKey('')
                setMessage('')
                setError(null)
              }} disabled={busy}>
                {Object.entries(PROVIDERS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ai-provider-key">API key</Label>
              <Input id="ai-provider-key" type="password" autoComplete="off" spellCheck={false} value={apiKey}
                onChange={(event) => { setApiKey(event.target.value); setMessage(''); setError(null) }} maxLength={512} required disabled={busy} />
            </div>
            <p className="text-xs text-muted-foreground">HuntLane chooses a default model. A connection test uses a small amount of provider quota.</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => test(true)} disabled={busy || !apiKey.trim()}>Test connection</Button>
              <Button type="submit" disabled={busy || !apiKey.trim()}>Save provider</Button>
              {connection.source !== 'none' && <Button type="button" variant="ghost" disabled={busy} onClick={() => {
                setEditing(false)
                setApiKey('')
                setError(null)
                setMessage('')
              }}>Cancel</Button>}
            </div>
          </form>
        ) : connection?.provider ? (
          <>
            <p className="text-sm">
              <span className="font-medium">{PROVIDERS[connection.provider]}</span>
              {' · '}{connection.source === 'instance' ? 'Server default' : 'Personal key'}
            </p>
            <p className="text-sm text-muted-foreground">Model: {connection.model}</p>
            {connection.configurable && (
              <div className="flex flex-wrap gap-2">
                {connection.source === 'personal' && (
                  <>
                    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => test(false)}>Test connection</Button>
                    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => {
                      setModel(connection.modelOverride ?? '')
                      setEditingModel(!editingModel)
                    }}>Change model</Button>
                  </>
                )}
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={startEditing}>
                  {connection.source === 'instance' ? 'Use personal key' : 'Change provider or key'}
                </Button>
              </div>
            )}
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={disconnect}>
              {connection.source === 'instance' ? 'Disable AI' : 'Disconnect'}
            </Button>
            {editingModel && connection.configurable && (
              <form onSubmit={saveModel} className="space-y-2">
                <Label htmlFor="ai-provider-model">Model ID</Label>
                <Input id="ai-provider-model" autoComplete="off" value={model} placeholder={connection.model ?? undefined}
                  onChange={(event) => setModel(event.target.value)} maxLength={160} disabled={busy} />
                <p className="text-xs text-muted-foreground">Leave empty to use the default. Saving tests the selected model and uses provider quota.</p>
                <Button type="submit" disabled={busy}>Save model</Button>
              </form>
            )}
          </>
        ) : null}
        {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
        <MutationErrorAlert error={error ?? loadError} />
      </div>
    </SettingsCard>
  )
}
