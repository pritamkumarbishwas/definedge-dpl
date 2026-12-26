import {
  Home,
  LogOut,
  Settings,
  Swords,
  Trophy,
  UserRound,
  Users,
} from 'lucide-react'
import { NavLink, Outlet } from 'react-router'

import { RouteBoundary } from '@/app/route-error-boundary'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { useAuth } from '@/features/auth/auth-context'
import { cn } from '@/lib/utils'

const navItems = [
  { to: '/app', label: 'Dashboard', icon: Home, end: true },
  { to: '/app/matches', label: 'Matches', icon: Swords },
  { to: '/app/teams', label: 'Teams', icon: Users },
  { to: '/app/players', label: 'Players', icon: UserRound },
  { to: '/app/tournaments', label: 'Tournaments', icon: Trophy },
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
          <div className="ml-auto flex items-center gap-3">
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
          <RouteBoundary>
            <Outlet />
          </RouteBoundary>
        </main>
      </div>
    </div>
  )
}
