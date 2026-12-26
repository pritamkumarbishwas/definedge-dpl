import { useCallback, useEffect, useState } from 'react'

export interface DirtyGuard {
  /** Whether the unsaved-changes confirmation is showing. */
  confirmOpen: boolean
  /** Call when the user tries to dismiss/close the form: confirms when dirty, closes otherwise. */
  tryClose: () => void
  /** User confirmed discarding changes. */
  confirmDiscard: () => void
  /** User backed out of the discard confirmation. */
  cancelDiscard: () => void
}

/**
 * Guards closing a dirty form behind a confirmation dialog.
 * Compose with a controlled Dialog: pass `guard.tryClose` from
 * `onOpenChange(false)` and render a ConfirmDialog for `guard.confirmOpen`.
 */
export function useDirtyGuard({
  isDirty,
  onClose,
}: {
  isDirty: boolean
  onClose: () => void
}): DirtyGuard {
  const [confirmOpen, setConfirmOpen] = useState(false)

  const tryClose = useCallback(() => {
    if (isDirty) {
      setConfirmOpen(true)
    } else {
      onClose()
    }
  }, [isDirty, onClose])

  const confirmDiscard = useCallback(() => {
    setConfirmOpen(false)
    onClose()
  }, [onClose])

  const cancelDiscard = useCallback(() => setConfirmOpen(false), [])

  return { confirmOpen, tryClose, confirmDiscard, cancelDiscard }
}

/**
 * Warns before the browser/window unloads while the form is dirty.
 * No-op when not dirty; listener is removed on cleanup.
 */
export function useBeforeUnload(isDirty: boolean) {
  useEffect(() => {
    if (!isDirty) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      // Chrome et al. require returnValue to show the native prompt.
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [isDirty])
}
