import { createDemoServices } from './demo/services'
import type { ServiceBundle } from './types'

export { createDemoServices }
export { devControls } from './dev-controls'
export * from './types'

let singleton: ServiceBundle | null = null

/**
 * Lazily-created demo service bundle shared across the app. Feature code calls
 * these services instead of touching storage directly, so swapping in a real
 * HTTP backend later only changes this module.
 */
export function getServices(): ServiceBundle {
  if (!singleton) singleton = createDemoServices()
  return singleton
}
