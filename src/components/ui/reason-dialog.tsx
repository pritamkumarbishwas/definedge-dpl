import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export interface ReasonDialogProps {
  open: boolean
  onClose: () => void
  title: string
  description: ReactNode
  /**
   * When provided, renders a reason textarea above the footer and blocks
   * confirmation until it is non-empty.
   */
  reason?: {
    id: string
    label: string
    placeholder?: string
    value: string
    onChange: (value: string) => void
  }
  confirmLabel: string
  confirmVariant?: 'primary' | 'danger'
  cancelLabel?: string
  onConfirm: () => void
  /** Blocks closing and confirmation while true. */
  pending?: boolean
  /** Renders as role="alertdialog" and blocks outside-click dismissal. */
  alert?: boolean
  /** Extra fields rendered between the reason and the footer. */
  children?: ReactNode
}

/**
 * Shared confirmation dialog for destructive or reason-logged actions
 * (void a delivery, record an interruption, start a super over).
 */
export function ReasonDialog({
  open,
  onClose,
  title,
  description,
  reason,
  confirmLabel,
  confirmVariant = 'primary',
  cancelLabel = 'Cancel',
  onConfirm,
  pending = false,
  alert = false,
  children,
}: ReasonDialogProps) {
  const reasonMissing = reason != null && reason.value.trim() === ''
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose()
      }}
    >
      <DialogContent
        role={alert ? 'alertdialog' : undefined}
        className="max-w-md"
        onInteractOutside={(event) => {
          if (pending || alert) event.preventDefault()
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {reason ? (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={reason.id}
              className="text-caption font-medium text-foreground"
            >
              {reason.label}
            </label>
            <textarea
              id={reason.id}
              rows={3}
              value={reason.value}
              onChange={(event) => reason.onChange(event.target.value)}
              className="w-full rounded-control border border-input-border bg-surface px-3 py-2 text-body text-foreground transition-colors placeholder:text-muted"
              placeholder={reason.placeholder}
            />
          </div>
        ) : null}
        {children}
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            variant={confirmVariant}
            disabled={pending || reasonMissing}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
