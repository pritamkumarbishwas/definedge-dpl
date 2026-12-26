import {
  Activity,
  Home,
  LogOut,
  Search,
  Settings,
  Swords,
  Trophy,
  UserRound,
  Users,
} from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router'

import { RouteBoundary } from '@/app/route-error-boundary'
import { Button } from '@/components/ui/button'
import { CommandPalette } from '@/components/layout/command-palette'
import { NotificationBell } from '@/components/layout/notification-bell'
import { RouteFallback } from '@/components/layout/route-fallback'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { useAuth } from '@/features/auth/auth-context'
import { cn } from '@/lib/utils'

const navItems = [
  { to: '/app', label: 'Dashboard', icon: Home, end: true },
  { to: '/app/matches', label: 'Matches', icon: Swords },
  { to: '/app/teams', label: 'Teams', icon: Users },
  { to: '/app/players', label: 'Players', icon: UserRound },
  { to: '/app/tournaments', label: 'Tournaments', icon: Trophy },
  { to: '/app/activity', label: 'Activity', icon: Activity },
  { to: '/app/settings', label: 'Settings', icon: Settings },
]

function Brand({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-sidebar-active text-sidebar-active-foreground">
        <Swords className="size-5" aria-hidden="true" />
      </span>
      <span className="text-section-title font-semibold tracking-tight">
        CricketHub
      </span>
    </div>
  )
}

export function AdminShell() {
  const { session, signOut } = useAuth()
  const [paletteOpen, setPaletteOpen] = useState(false)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((prev) => !prev)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <div className="flex min-h-svh bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-primary focus:px-4 focus:py-2 focus:text-body focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="hidden w-[232px] shrink-0 flex-col border-r border-black/20 bg-sidebar min-[800px]:flex">
        <div className="px-5 py-6">
          <Brand className="text-sidebar-foreground" />
        </div>
        <nav aria-label="Admin" className="flex flex-1 flex-col gap-1 px-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-control px-3 py-2.5 text-body font-medium transition-colors',
                  isActive
                    ? 'bg-sidebar-active text-sidebar-active-foreground'
                    : 'text-sidebar-foreground hover:bg-white/10 hover:text-white',
                )
              }
            >
              <item.icon className="size-5 shrink-0" aria-hidden="true" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="px-5 py-4 text-caption text-sidebar-foreground/70">
          Demo workspace · v0.1
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-border bg-surface px-5 md:px-7">
          <Brand className="text-foreground min-[800px]:hidden" />
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              className="hidden items-center gap-2 rounded-control border border-border bg-background px-3 py-1.5 text-caption text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:flex"
            >
              <Search className="size-4" aria-hidden="true" />
              <span>Search…</span>
              <kbd className="ml-1 rounded border border-border px-1.5 py-0.5 text-[10px] font-medium">
                Ctrl K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              className="inline-flex size-9 items-center justify-center rounded-control text-muted transition-colors hover:bg-divider hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:hidden"
            >
              <Search className="size-5" aria-hidden="true" />
            </button>
            <NotificationBell />
            {session ? (
              <div className="flex items-center gap-2">
                <span className="hidden text-caption text-muted sm:inline">
                  {session.user.name}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void signOut()}
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign out</span>
                </Button>
              </div>
            ) : null}
            <ThemeToggle />
          </div>
        </header>

        {/* Mobile horizontal nav */}
        <nav
          aria-label="Admin"
          className="overflow-x-auto border-b border-border bg-surface px-2 min-[800px]:hidden"
        >
          <div className="flex gap-1 py-2">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex shrink-0 items-center gap-2 rounded-control px-3 py-2 text-caption font-medium transition-colors',
                    isActive
                      ? 'bg-primary-tint text-primary'
                      : 'text-muted hover:text-foreground',
                  )
                }
              >
                <item.icon className="size-4 shrink-0" aria-hidden="true" />
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>

        <main id="main-content" className="flex-1 p-5 md:p-7 xl:p-9">
          <Suspense fallback={<RouteFallback />}>
            <RouteBoundary>
              <Outlet />
            </RouteBoundary>
          </Suspense>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  )
}
