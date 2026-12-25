import { useMutation, useQueryClient } from '@tanstack/react-query'
import { RotateCcw } from 'lucide-react'
import { useState } from 'react'

import { useTheme, type Theme } from '@/components/layout/theme-context'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SegmentedTabs } from '@/components/ui/segmented-tabs'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/features/auth/auth-context'
import { getServices } from '@/services'
import type { OrgRole } from '@/types/domain'

import { DeveloperControls } from './developer-controls'

const ROLE_BADGE: Record<
  OrgRole,
  { label: string; variant: 'info' | 'success' | 'warning' | 'neutral' }
> = {
  admin: { label: 'Admin', variant: 'info' },
  captain: { label: 'Captain', variant: 'success' },
  scorer: { label: 'Scorer', variant: 'warning' },
  viewer: { label: 'Viewer', variant: 'neutral' },
}

const THEME_TABS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

export function SettingsPage() {
  const { session, signOut } = useAuth()
  const { theme, resolvedTheme, setTheme } = useTheme()
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [confirmOpen, setConfirmOpen] = useState(false)

  const resetMutation = useMutation({
    mutationFn: () => getServices().settings.resetDemoData(),
    onSuccess: async () => {
      setConfirmOpen(false)
      queryClient.clear()
      toast({
        title: 'Demo data reset',
        description: 'Seeded data restored and developer controls cleared.',
        variant: 'success',
      })
      await signOut()
    },
    onError: (error) => {
      toast({
        title: 'Could not reset demo data',
        description:
          error instanceof Error ? error.message : 'Please try again.',
        variant: 'danger',
      })
    },
  })

  const user = session?.user
  const role = session?.role

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header>
        <h1 className="text-title font-semibold text-foreground">Settings</h1>
        <p className="mt-1 text-body text-muted">
          Manage your account, appearance and demo behaviour.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>
            The signed-in demo user and its role in this organization.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {user ? (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-body font-medium text-foreground">
                  {user.name}
                </p>
                <p className="mt-0.5 truncate text-caption text-muted">
                  {user.email}
                </p>
              </div>
              {role ? (
                <Badge variant={ROLE_BADGE[role].variant}>
                  {ROLE_BADGE[role].label}
                </Badge>
              ) : null}
            </div>
          ) : (
            <p className="text-caption text-muted">No active session.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>
            Choose how CricketHub looks. System follows your device.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-start gap-3">
          <SegmentedTabs
            value={theme}
            onValueChange={(value) => setTheme(value as Theme)}
            tabs={THEME_TABS}
            ariaLabel="Theme preference"
          />
          <p className="text-caption text-muted">
            Currently using the {resolvedTheme} theme.
          </p>
        </CardContent>
      </Card>

      <DeveloperControls />

      <Card>
        <CardHeader>
          <CardTitle>Demo data</CardTitle>
          <CardDescription>
            Restore the seeded teams, players and matches, then sign out.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="danger" onClick={() => setConfirmOpen(true)}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Reset demo data
          </Button>
        </CardContent>
      </Card>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset demo data?</DialogTitle>
            <DialogDescription>
              This restores the original seeded data, clears developer controls
              and ends your session. You will need to sign in again.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => resetMutation.mutate()}
              disabled={resetMutation.isPending}
            >
              {resetMutation.isPending ? 'Resetting…' : 'Reset data'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
