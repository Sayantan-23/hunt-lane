import { cn } from '@/lib/utils'

export type StatusTone = 'positive' | 'neutral' | 'warning'

const DOT: Record<StatusTone, string> = {
  positive: 'bg-ghost-active',
  neutral: 'bg-muted-foreground/60',
  warning: 'bg-ghost-stale',
}

// Small state label: a tone dot on a muted pill. The colour rides on the dot
// only, so the text keeps full contrast in both themes.
export function StatusPill({ tone, children }: { tone: StatusTone; children: string }) {
  return (
    <span
      data-tone={tone}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground"
    >
      <span className={cn('size-1.5 rounded-full', DOT[tone])} aria-hidden="true" />
      {children}
    </span>
  )
}
