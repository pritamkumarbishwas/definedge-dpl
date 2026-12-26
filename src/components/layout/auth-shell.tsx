import { Swords } from 'lucide-react'
import { Suspense } from 'react'
import { Outlet } from 'react-router'

import { RouteBoundary } from '@/app/route-error-boundary'
import { RouteFallback } from '@/components/layout/route-fallback'
import { ThemeToggle } from '@/components/layout/theme-toggle'

function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={
        className ??
        'flex size-9 shrink-0 items-center justify-center rounded-control bg-sidebar-active text-sidebar-active-foreground'
      }
    >
      <Swords className="size-5" aria-hidden="true" />
    </span>
  )
}

export function AuthShell() {
  return (
    <div className="flex min-h-svh bg-background">
      {/* Marketing panel (desktop only) */}
      <div className="hidden w-1/2 flex-col justify-between bg-sidebar p-10 lg:flex">
        <div className="flex items-center gap-2.5 text-sidebar-foreground">
          <BrandMark />
          <span className="text-section-title font-semibold tracking-tight">
            CricketHub
          </span>
        </div>
        <div>
          <h1 className="text-title font-semibold text-white">
            Manage your club. Score every ball.
          </h1>
          <p className="mt-3 max-w-md text-body text-sidebar-foreground">
            Teams, fixtures, ball-by-ball scoring and standings — all in one
            place, built for club cricket.
          </p>
        </div>
        <p className="text-caption text-sidebar-foreground/70">
          Demo workspace · no real data is stored or sent.
        </p>
      </div>

      {/* Auth panel */}
      <div className="flex flex-1 flex-col">
        <div className="flex items-center gap-2.5 p-5 lg:justify-end">
          <div className="flex items-center gap-2.5 text-foreground lg:hidden">
            <BrandMark className="flex size-9 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground" />
            <span className="text-section-title font-semibold tracking-tight">
              CricketHub
            </span>
          </div>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-10">
          <div className="w-full max-w-sm">
            <Suspense fallback={<RouteFallback />}>
              <RouteBoundary>
                <Outlet />
              </RouteBoundary>
            </Suspense>
          </div>
        </div>
      </div>
    </div>
  )
}
