'use client'

import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CopyField } from './copy-field'
import { SecretCallout } from './secret-callout'
import { SettingsCard } from './settings-card'
import { useConfirm } from '@/hooks/use-confirm'
import { useApiKeys, useCreateApiKey, useRevokeApiKey } from '@/hooks/use-api-keys'
import type { ConnectedApp, CreatedApiKey } from '@/types/extension'

function usedLabel(app: ConnectedApp): string {
  if (!app.lastUsedAt) return 'Never used'
  return `Last used ${new Date(app.lastUsedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
}

function RevealedKey({ created, onDone }: { created: CreatedApiKey; onDone: () => void }) {
  return (
    <SecretCallout>
      <p className="text-sm font-medium text-foreground">Copy your key now — you won’t see it again.</p>
      <CopyField value={created.rawKey} copyLabel="Copy key" />
      <Button type="button" variant="ghost" size="sm" onClick={onDone}>
        Done
      </Button>
    </SecretCallout>
  )
}

export function ConnectedAppsSection() {
  const { data: apps, isLoading } = useApiKeys()
  const createKey = useCreateApiKey()
  const revokeKey = useRevokeApiKey()
  const { confirm, confirmDialog } = useConfirm()
  const [revealed, setRevealed] = useState<CreatedApiKey | null>(null)

  async function onRevoke(app: ConnectedApp) {
    const ok = await confirm({
      title: `Revoke “${app.name}”?`,
      description: 'Any extension using this key will be signed out and must reconnect.',
      confirmLabel: 'Revoke',
      destructive: true,
    })
    if (ok) revokeKey.mutate(app.id)
  }

  function onGenerate() {
    createKey.mutate('Manual key', { onSuccess: (created) => setRevealed(created) })
  }

  return (
    <SettingsCard
      title="Chrome extension"
      description="Save job posts from LinkedIn, Indeed and other boards in one click. The extension connects itself; you only manage its keys here."
      status={apps && apps.length > 0 ? { label: 'Connected', tone: 'positive' } : { label: 'Not connected', tone: 'neutral' }}
    >
      <div className="space-y-4">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : apps && apps.length > 0 ? (
          <ul className="divide-y divide-border">
            {apps.map((app) => (
              <li
                key={app.id}
                className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <KeyRound className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{app.name}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      {app.keyPrefix}… · {usedLabel(app)}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="softDestructive"
                  size="sm"
                  onClick={() => onRevoke(app)}
                  disabled={revokeKey.isPending}
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No extensions connected yet.</p>
        )}

        {revealed ? (
          <RevealedKey created={revealed} onDone={() => setRevealed(null)} />
        ) : (
          <div className="space-y-2 border-t border-hairline pt-4">
            <p className="text-sm font-medium text-foreground">Manual key (advanced)</p>
            <Button type="button" variant="outline" size="sm" onClick={onGenerate} disabled={createKey.isPending}>
              {createKey.isPending ? 'Generating…' : 'Generate a key manually'}
            </Button>
            <p className="text-xs text-muted-foreground">
              Most people connect with the extension’s one-click button. Use this only to paste a key by hand.
            </p>
          </div>
        )}
      </div>

      {confirmDialog}
    </SettingsCard>
  )
}
