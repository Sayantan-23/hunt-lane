import type { ReactNode } from 'react'
import { StatusPill, type StatusTone } from '@/components/ui/status-pill'
import { cn } from '@/lib/utils'

/**
 * One settings row: title, status and description on the left, the controls on
 * the right. Stacks when the column is narrow. `SettingsGroup` draws the single
 * hairline between rows, so the row itself carries no border.
 */
export function SettingsCard({
  title,
  description,
  status,
  children,
  className,
}: {
  title: string
  description?: ReactNode
  status?: { label: string; tone: StatusTone } | undefined
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('grid gap-4 py-8 @2xl:grid-cols-[18rem_minmax(0,1fr)] @2xl:gap-10', className)}>
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-medium text-foreground">{title}</h3>
          {status ? <StatusPill tone={status.tone}>{status.label}</StatusPill> : null}
        </div>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      <div className="@container min-w-0">{children}</div>
    </section>
  )
}

/** A labelled group of settings rows with a hairline between each row. */
export function SettingsGroup({ label, intro, children }: { label: string; intro?: string; children: ReactNode }) {
  return (
    <div className="@container">
      <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</h2>
      {intro ? <p className="mt-2 text-sm text-muted-foreground">{intro}</p> : null}
      <div className="divide-y divide-hairline">{children}</div>
    </div>
  )
}

/** Label-over-value pair (Account name/email, AI provider/model). */
export function SettingsField({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd title={value} className="truncate text-sm text-foreground">{value}</dd>
    </div>
  )
}

export function SettingsFieldList({ children }: { children: ReactNode }) {
  return <dl className="grid gap-4 @lg:grid-cols-2">{children}</dl>
}

/** Collapsed server-config detail, kept out of a regular user's way. */
export function AdminDetails({ children }: { children: ReactNode }) {
  // Operator hints are for whoever runs the dev server; Next inlines NODE_ENV at build time.
  if (process.env.NODE_ENV === 'production') return null
  return (
    <details>
      <summary className="cursor-pointer select-none text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">For administrators</summary>
      <p className="mt-1.5 text-xs text-muted-foreground">{children}</p>
    </details>
  )
}
