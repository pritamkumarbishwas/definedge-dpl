import { forwardRef, useId, type InputHTMLAttributes } from 'react'

import { cn } from '@/lib/utils'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  hint?: string
  error?: string
  /** Renders the required marker (red *) and sets aria-required. */
  isRequired?: boolean
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, hint, error, isRequired, id, ...props }, ref) => {
    const generatedId = useId()
    const inputId = id ?? generatedId
    const describedBy = error
      ? `${inputId}-error`
      : hint
        ? `${inputId}-hint`
        : undefined

    return (
      <div className="w-full">
        {label ? (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-caption font-medium text-foreground"
          >
            {label}
            {isRequired ? (
              <>
                <span className="ml-0.5 text-danger" aria-hidden="true">
                  *
                </span>
                <span className="sr-only"> (required)</span>
              </>
            ) : null}
          </label>
        ) : null}
        <input
          id={inputId}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-required={isRequired ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'h-11 w-full rounded-control border bg-surface px-3 text-body text-foreground transition-colors placeholder:text-muted',
            error ? 'border-danger' : 'border-input-border',
            'disabled:cursor-not-allowed disabled:bg-disabled disabled:text-disabled-foreground',
            className,
          )}
          {...props}
        />
        {error ? (
          <p
            id={`${inputId}-error`}
            className="mt-1 text-caption text-danger"
            role="alert"
          >
            {error}
          </p>
        ) : hint ? (
          <p id={`${inputId}-hint`} className="mt-1 text-caption text-muted">
            {hint}
          </p>
        ) : null}
      </div>
    )
  },
)
Input.displayName = 'Input'
