import type { FormEvent, ReactNode } from 'react'

import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useBeforeUnload, useDirtyGuard } from '@/components/ui/dirty-guard'
import { Button } from '@/components/ui/button'

export interface FormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  /** RHF isDirty — gates the discard confirmation. */
  isDirty: boolean
  isSubmitting: boolean
  submitLabel: string
  cancelLabel?: string
  /** Id shared by the <form> and the submit button. */
  formId: string
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  children: ReactNode
}

/**
 * Modal form shell: wraps a controlled Dialog around a <form> with the
 * unsaved-changes guard (dismiss confirmation + beforeunload) built in.
 * The parent owns the react-hook-form instance and passes isDirty.
 */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  isDirty,
  isSubmitting,
  submitLabel,
  cancelLabel = 'Cancel',
  formId,
  onSubmit,
  children,
}: FormDialogProps) {
  const guard = useDirtyGuard({
    isDirty,
    onClose: () => onOpenChange(false),
  })
  useBeforeUnload(open && isDirty)

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) guard.tryClose()
        }}
      >
        <DialogContent>
          <form
            id={formId}
            onSubmit={onSubmit}
            noValidate
            className="flex flex-col gap-4"
          >
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              {description ? (
                <DialogDescription>{description}</DialogDescription>
              ) : null}
            </DialogHeader>
            {children}
          </form>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => guard.tryClose()}
              disabled={isSubmitting}
            >
              {cancelLabel}
            </Button>
            <Button type="submit" form={formId} disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : submitLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={guard.confirmOpen}
        onOpenChange={(next) => {
          if (!next) guard.cancelDiscard()
        }}
        title="Discard changes?"
        description="You have unsaved changes. Closing now will lose them."
        confirmLabel="Discard"
        variant="danger"
        onConfirm={guard.confirmDiscard}
      />
    </>
  )
}
