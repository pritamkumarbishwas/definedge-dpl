import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { DEFAULT_TIMEZONE } from '@/lib/date'
import { getServices, type UserPreferences } from '@/services'

export interface SettingsContextValue {
  preferences: UserPreferences
  /** Persists a timezone change and updates the context. */
  setPreferences: (patch: Partial<UserPreferences>) => Promise<void>
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

const FALLBACK: UserPreferences = { timezone: DEFAULT_TIMEZONE }

export interface SettingsProviderProps {
  children: ReactNode
}

/**
 * Loads the org-wide display preferences (timezone, default Asia/Kolkata)
 * once at boot so every date formatter can render consistently.
 */
export function SettingsProvider({ children }: SettingsProviderProps) {
  const [preferences, setPreferencesState] = useState<UserPreferences>(FALLBACK)

  useEffect(() => {
    let cancelled = false
    getServices()
      .settings.getPreferences()
      .then((loaded) => {
        if (!cancelled) setPreferencesState(loaded)
      })
      .catch(() => {
        // Keep the default timezone if preferences cannot be read.
      })
    return () => {
      cancelled = true
    }
  }, [])

  const setPreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      const next = await getServices().settings.setPreferences(patch)
      setPreferencesState(next)
    },
    [],
  )

  const value = useMemo(
    () => ({ preferences, setPreferences }),
    [preferences, setPreferences],
  )

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  )
}

export function useAppSettings(): SettingsContextValue {
  const context = useContext(SettingsContext)
  if (!context) {
    throw new Error('useAppSettings must be used within a SettingsProvider')
  }
  return context
}

/** Convenience hook: the configured timezone for date formatting. */
export function useTimeZone(): string {
  return useAppSettings().preferences.timezone
}
