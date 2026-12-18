'use client'

import { CopyButton } from '@/components/documents/copy-button'

// A read-only value with a copy control: revealed extension keys and the MCP
// server address.
export function CopyField({ value, copyLabel }: { value: string; copyLabel: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground">
        {value}
      </code>
      <CopyButton getText={() => value} ariaLabel={copyLabel} className="h-9" />
    </div>
  )
}
