import { Monitor, Moon, Sun } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useTheme, type Theme } from '@/components/layout/theme-context'
import { cn } from '@/lib/utils'

const cycle: Record<Theme, Theme> = {
  light: 'dark',
  dark: 'system',
  system: 'light',
}

const iconFor: Record<Theme, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
}

export interface ThemeToggleProps {
  className?: string
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme()
  const next = cycle[theme]
  const Icon = iconFor[theme]
  const label = `Theme: ${theme}. Activate to switch to ${next}.`

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={() => setTheme(next)}
      aria-label={label}
      title={label}
      className={cn('size-11', className)}
    >
      <Icon className="size-5" aria-hidden="true" />
    </Button>
  )
}
