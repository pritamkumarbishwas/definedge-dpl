import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export interface StatProps {
  label: string
  value: ReactNode
  hint?: string
  icon?: ReactNode
  className?: string
}

export function Stat({ label, value, hint, icon, className }: StatProps) {
  return (
    <div
      className={cn(
        'rounded-card border border-border bg-surface p-5',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption font-medium text-muted">{label}</span>
        {icon ? <span className="text-muted">{icon}</span> : null}
      </div>
      <div className="mt-2 text-stat font-semibold leading-tight text-foreground">
        {value}
      </div>
      {hint ? <div className="mt-1 text-caption text-muted">{hint}</div> : null}
    </div>
  )
}
