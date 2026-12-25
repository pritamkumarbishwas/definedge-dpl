import * as RadioGroupPrimitive from '@radix-ui/react-radio-group'
import { useId } from 'react'

import { cn } from '@/lib/utils'

export interface RadioOption {
  value: string
  label: string
  description?: string
  disabled?: boolean
}

export interface RadioGroupProps {
  value?: string
  onValueChange?: (value: string) => void
  options: RadioOption[]
  label?: string
  hint?: string
  error?: string
  name?: string
  className?: string
}

export function RadioGroup({
  value,
  onValueChange,
  options,
  label,
  hint,
  error,
  name,
  className,
}: RadioGroupProps) {
  const id = useId()
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div className={cn('w-full', className)}>
      {label ? (
        <span className="mb-1.5 block text-caption font-medium text-foreground">
          {label}
        </span>
      ) : null}
      <RadioGroupPrimitive.Root
        value={value}
        onValueChange={onValueChange}
        name={name}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        className="flex flex-col gap-2.5"
      >
        {options.map((option) => {
          const itemId = `${id}-${option.value}`
          return (
            <div key={option.value} className="flex items-start gap-2.5">
              <RadioGroupPrimitive.Item
                id={itemId}
                value={option.value}
                disabled={option.disabled}
                className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-input-border bg-surface transition-colors data-[state=checked]:border-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RadioGroupPrimitive.Indicator className="flex items-center justify-center">
                  <span className="block size-2.5 rounded-full bg-primary" />
                </RadioGroupPrimitive.Indicator>
              </RadioGroupPrimitive.Item>
              <label htmlFor={itemId} className="leading-snug">
                <span className="block text-body font-medium text-foreground">
                  {option.label}
                </span>
                {option.description ? (
                  <span className="block text-caption text-muted">
                    {option.description}
                  </span>
                ) : null}
              </label>
            </div>
          )
        })}
      </RadioGroupPrimitive.Root>
      {error ? (
        <p
          id={`${id}-error`}
          className="mt-1 text-caption text-danger"
          role="alert"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-caption text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
