import * as CheckboxPrimitive from '@radix-ui/react-checkbox'
import { Check } from 'lucide-react'
import { useId } from 'react'

import { cn } from '@/lib/utils'

export interface CheckboxProps {
  checked?: boolean | 'indeterminate'
  onCheckedChange?: (checked: boolean | 'indeterminate') => void
  label?: string
  description?: string
  disabled?: boolean
  className?: string
  name?: string
  id?: string
  /** Accessible name for bare checkboxes (no visible label), e.g. table rows. */
  ariaLabel?: string
}

export function Checkbox({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  className,
  name,
  id,
  ariaLabel,
}: CheckboxProps) {
  const generatedId = useId()
  const checkboxId = id ?? generatedId

  return (
    <div className={cn('flex items-start gap-2.5', className)}>
      <CheckboxPrimitive.Root
        id={checkboxId}
        name={name}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-label={ariaLabel}
        className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border border-input-border bg-surface transition-colors data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary disabled:cursor-not-allowed disabled:opacity-50"
      >
        <CheckboxPrimitive.Indicator className="flex items-center justify-center text-primary-foreground">
          {checked === 'indeterminate' ? (
            <span className="block h-0.5 w-3 rounded-full bg-current" />
          ) : (
            <Check className="size-4" strokeWidth={3} aria-hidden="true" />
          )}
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      {label || description ? (
        <label htmlFor={checkboxId} className="leading-snug">
          {label ? (
            <span className="block text-body font-medium text-foreground">
              {label}
            </span>
          ) : null}
          {description ? (
            <span className="block text-caption text-muted">{description}</span>
          ) : null}
        </label>
      ) : null}
    </div>
  )
}
