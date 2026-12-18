import type { ReactNode } from 'react'

// Highlighted box around a one-time secret (extension key, MCP token).
export function SecretCallout({ children }: { children: ReactNode }) {
  return <div className="min-w-0 space-y-2 rounded-lg border border-primary/30 bg-primary/[0.06] p-3">{children}</div>
}
