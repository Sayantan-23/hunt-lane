'use client'

import Link from 'next/link'
import { Sun, Moon, Monitor } from 'lucide-react'
import { PageHeading } from '@/components/layout/app/page-heading'
import { AppPage } from '@/components/layout/app/app-page'
import { Button } from '@/components/ui/button'
import { SegmentedControl, type SegmentedOption } from '@/components/ui/segmented-control'
import { SettingsCard, SettingsField, SettingsFieldList, SettingsGroup } from './settings-card'
import { ConnectedAppsSection } from './connected-apps-section'
import { AiProviderSection } from './ai-provider-section'
import { McpSection } from './mcp-section'
import { useTheme } from '@/hooks/use-theme'
import { useCurrentUser, useLogout } from '@/hooks/use-auth'
import type { Theme } from '@/lib/theme'

const THEME_OPTIONS: ReadonlyArray<SegmentedOption<Theme>> = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

export function SettingsWorkspace() {
  const { theme, setTheme } = useTheme()
  const { data: user } = useCurrentUser()
  const logout = useLogout()

  return (
    <AppPage>
      <PageHeading title="Settings" description="Your account, how HuntLane looks, and the AI and tools connected to it." />
      <div className="space-y-12">
        <SettingsGroup label="General">
          <SettingsCard
            title="Appearance"
            description="Choose your theme. System follows your device’s light/dark setting."
          >
            <SegmentedControl<Theme>
              value={theme}
              onValueChange={setTheme}
              options={THEME_OPTIONS}
              aria-label="Theme"
            />
          </SettingsCard>

          <SettingsCard title="Account" description="Your sign-in details.">
            <div className="space-y-4">
              <SettingsFieldList>
                <SettingsField label="Name" value={user?.name?.trim() || '—'} />
                <SettingsField label="Email" value={user?.email || '—'} />
              </SettingsFieldList>
              <p className="text-sm text-muted-foreground">
                Your name and email come from your master profile, the source for résumés and cover letters.{' '}
                <Link href="/app/profile" className="font-medium text-primary underline-offset-2 hover:underline">
                  Open master profile
                </Link>
              </p>
              <div className="flex flex-wrap items-center gap-3 border-t border-hairline pt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => logout.mutate()}
                  disabled={logout.isPending}
                >
                  {logout.isPending ? 'Signing out…' : 'Sign out'}
                </Button>
                <p className="text-xs text-muted-foreground">Signs you out on this browser only.</p>
              </div>
            </div>
          </SettingsCard>
        </SettingsGroup>

        <SettingsGroup
          label="AI & connections"
          intro="HuntLane uses a separate credential for each kind of connection. Revoking one never affects the others."
        >
          <AiProviderSection />
          <ConnectedAppsSection />
          <McpSection />
        </SettingsGroup>

        <SettingsGroup label="Notifications">
          <SettingsCard
            title="In-app notifications"
            description="How HuntLane reaches you about reminders and ghosted applications."
            status={{ label: 'In-app', tone: 'positive' }}
          >
            <p className="text-sm text-foreground">
              In-app notifications are <span className="font-medium">on</span> — reminders and ghost
              alerts appear in the bell and update in real time.
            </p>
            <p className="mt-1 text-sm text-muted-foreground">Email notifications are coming soon.</p>
          </SettingsCard>
        </SettingsGroup>
      </div>
    </AppPage>
  )
}
