import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { MoreHorizontal } from 'lucide-react'

import { cn } from '@/lib/utils'

export interface MenuItem {
  id: string
  label: string
  onSelect: () => void
  variant?: 'default' | 'danger'
  disabled?: boolean
}

export interface MenuProps {
  /** Accessible label for the trigger, e.g. "Row actions for Titans CC". */
  label: string
  items: MenuItem[]
  align?: 'left' | 'right'
  className?: string
}

/**
 * A dependency-free dropdown menu for row actions.
 * Implements menu-button semantics: trigger toggles a role="menu" popup,
 * arrow keys / Home / End move between items, Escape closes and returns
 * focus to the trigger, and outside clicks dismiss.
 */
export function Menu({ label, items, align = 'right', className }: MenuProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const menuId = useId()

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        close(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open, close])

  useEffect(() => {
    if (open) {
      const firstEnabled = items.findIndex((item) => !item.disabled)
      const target = itemRefs.current[firstEnabled === -1 ? 0 : firstEnabled]
      target?.focus()
    }
  }, [open, items])

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (
      event.key === 'ArrowDown' ||
      event.key === 'Enter' ||
      event.key === ' '
    ) {
      event.preventDefault()
      setOpen(true)
    }
  }

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const enabled = items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => !item.disabled)
    if (enabled.length === 0) return

    const currentIndex = enabled.findIndex(
      ({ index }) => document.activeElement === itemRefs.current[index],
    )

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault()
        const next = enabled[(currentIndex + 1) % enabled.length]
        itemRefs.current[next.index]?.focus()
        break
      }
      case 'ArrowUp': {
        event.preventDefault()
        const prev =
          enabled[(currentIndex - 1 + enabled.length) % enabled.length]
        itemRefs.current[prev.index]?.focus()
        break
      }
      case 'Home': {
        event.preventDefault()
        itemRefs.current[enabled[0].index]?.focus()
        break
      }
      case 'End': {
        event.preventDefault()
        itemRefs.current[enabled[enabled.length - 1].index]?.focus()
        break
      }
      case 'Escape': {
        event.preventDefault()
        close(true)
        break
      }
      case 'Tab': {
        close(false)
        break
      }
      default:
        break
    }
  }

  return (
    <div ref={containerRef} className={cn('relative inline-block', className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className="inline-flex size-9 items-center justify-center rounded-control text-muted transition-colors hover:bg-divider hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={handleMenuKeyDown}
          className={cn(
            'absolute top-full z-50 mt-1 min-w-44 overflow-hidden rounded-card border border-border bg-surface py-1 shadow-lg',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {items.map((item, index) => (
            <button
              key={item.id}
              ref={(node) => {
                itemRefs.current[index] = node
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={item.disabled}
              onClick={() => {
                setOpen(false)
                item.onSelect()
              }}
              className={cn(
                'block w-full px-4 py-2 text-left text-body transition-colors focus-visible:bg-primary-tint focus-visible:outline-none',
                item.variant === 'danger'
                  ? 'text-danger hover:bg-danger/10'
                  : 'text-foreground hover:bg-divider',
                item.disabled && 'cursor-not-allowed opacity-50',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
