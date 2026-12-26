import { createSeedData, type SeedData } from '@/data/seed'

import { ServiceError } from '../types'
import { devControls } from '../dev-controls'

// v4 migrates matches to the full fixture schema (venue entity, wall-clock
// scheduling, rules, officials, result block, drafts), adds the per-match
// audit trail and seeds a super-over finish; older persisted payloads are
// ignored and reseeded.
const DATA_KEY = 'crickethub.demo.data.v4'

let cache: SeedData | null = null

function hasStorage(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
  )
}

/** Safe JSON read from localStorage, falling back when absent or corrupt. */
export function readJson<T>(key: string, fallback: T): T {
  if (!hasStorage()) return fallback
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/** Safe JSON write to localStorage, ignoring quota/serialization errors. */
export function writeJson(key: string, value: unknown): void {
  if (!hasStorage()) return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore write failures in the demo.
  }
}

export function removeKey(key: string): void {
  if (!hasStorage()) return
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Ignore.
  }
}

function persist(): void {
  writeJson(DATA_KEY, cache)
}

function load(): SeedData {
  if (cache) return cache
  const stored = readJson<SeedData | null>(DATA_KEY, null)
  if (stored) {
    cache = stored
    return cache
  }
  cache = createSeedData()
  persist()
  return cache
}

export const store = {
  get(): SeedData {
    return load()
  },
  save(): void {
    persist()
  },
  reset(): void {
    cache = createSeedData()
    persist()
  },
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Wrap a synchronous computation in demo latency and optional error injection,
 * driven by the dev controls. Base latency is 300-600ms; `slowNetwork` adds
 * more. Tests neutralise this with fake timers.
 */
export async function simulate<T>(produce: () => T): Promise<T> {
  const controls = devControls.get()
  const base = 300 + Math.random() * 300
  const delay = controls.slowNetwork ? base + 1200 : base
  await sleep(delay)
  if (controls.simulateErrors && Math.random() < 0.3) {
    throw new ServiceError(
      'Demo network failure — turn off "Simulate errors" to continue.',
      'network',
    )
  }
  return produce()
}
