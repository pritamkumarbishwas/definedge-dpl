/**
 * Chart palette sourced from the CSS custom properties in index.css so the
 * charts follow the active theme. Recharts renders SVG attributes, which do
 * not resolve var() — the values are read at render time instead.
 */

import { useTheme } from '@/components/layout/theme-context'

export interface ChartPalette {
  /** Batter/innings primary series (team A). */
  primary: string
  /** Bowler/opposing series (team B). */
  secondary: string
  /** Wickets and danger accents. */
  wicket: string
  /** Neutral categorical tones for multi-slice charts; never wickets. */
  tertiary: string
  quaternary: string
  quinary: string
  /** Grid lines. */
  grid: string
  /** Axis ticks and labels. */
  axis: string
  /** Tooltip surface. */
  surface: string
  /** Tooltip border. */
  border: string
  /** Tooltip text. */
  foreground: string
}

function readVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback
  const value = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim()
  return value || fallback
}

export function readChartPalette(): ChartPalette {
  return {
    primary: readVar('--chart-primary', '#0f6b4b'),
    secondary: readVar('--chart-secondary', '#14201b'),
    wicket: readVar('--chart-wicket', '#b3261e'),
    tertiary: readVar('--chart-tertiary', '#40705a'),
    quaternary: readVar('--chart-quaternary', '#7e9188'),
    quinary: readVar('--chart-quinary', '#aab9b0'),
    grid: readVar('--divider', '#eaefea'),
    axis: readVar('--muted-foreground', '#556059'),
    surface: readVar('--surface', '#ffffff'),
    border: readVar('--border', '#dfe5e1'),
    foreground: readVar('--foreground', '#0f1c16'),
  }
}

/**
 * Theme-aware palette: subscribes to theme changes and re-reads the CSS
 * variables on every render, so charts re-color on toggle without a reload.
 * Reading eight custom properties per render is negligible next to chart
 * rendering itself.
 */
export function useChartPalette(): ChartPalette {
  useTheme()
  return readChartPalette()
}
