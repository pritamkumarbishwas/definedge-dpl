import type { DevControlState } from './types'

/**
 * Demo-only runtime switches that let the UI exercise error and slow-network
 * states without a real backend. Kept as a tiny module-level store so the
 * settings screen can toggle them and every service call observes the change.
 */

const controls: DevControlState = {
  simulateErrors: false,
  slowNetwork: false,
}

export const devControls = {
  get(): DevControlState {
    return { ...controls }
  },
  set(patch: Partial<DevControlState>): DevControlState {
    Object.assign(controls, patch)
    return { ...controls }
  },
  reset(): void {
    controls.simulateErrors = false
    controls.slowNetwork = false
  },
}
