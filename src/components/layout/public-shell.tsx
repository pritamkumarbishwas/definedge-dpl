import { Swords } from 'lucide-react'
import { Suspense } from 'react'
import { Link, NavLink, Outlet } from 'react-router'

import { RouteBoundary } from '@/app/route-error-boundary'
import { RouteFallback } from '@/components/layout/route-fallback'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const publicNav = [
  { to: '/', label: 'Home', end: true },
  { to: '/matches', label: 'Matches' },
  { to: '/teams', label: 'Teams' },
  { to: '/tournaments', label: 'Tournaments' },
]

function BrandMark() {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground">
      <Swords className="size-5" aria-hidden="true" />
    </span>
  )
}

export function PublicShell() {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-primary focus:px-4 focus:py-2 focus:text-body focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-10 h-16 border-b border-border bg-surface">
        <div className="mx-auto flex h-full w-full max-w-[1100px] items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-foreground">
            <BrandMark />
            <span className="text-section-title font-semibold tracking-tight">
              CricketHub
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="ml-4 hidden items-center gap-1 sm:flex"
          >
            {publicNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-control px-3 py-2 text-body font-medium transition-colors',
                    isActive
                      ? 'bg-primary-tint text-primary'
                      : 'text-muted hover:text-foreground',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <Link
              to="/login"
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile nav */}
      <nav
        aria-label="Primary"
        className="overflow-x-auto border-b border-border bg-surface px-2 sm:hidden"
      >
        <div className="flex gap-1 py-2">
          {publicNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'shrink-0 rounded-control px-3 py-2 text-caption font-medium transition-colors',
                  isActive
                    ? 'bg-primary-tint text-primary'
                    : 'text-muted hover:text-foreground',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[1100px] flex-1 px-4 py-8 sm:px-6"
      >
        <Suspense fallback={<RouteFallback />}>
          <RouteBoundary>
            <Outlet />
          </RouteBoundary>
        </Suspense>
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto w-full max-w-[1100px] px-4 py-6 text-caption text-muted sm:px-6">
          CricketHub — demo workspace. All data is simulated.
        </div>
      </footer>
    </div>
  )
}
