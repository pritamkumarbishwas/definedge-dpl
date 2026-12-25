import * as TabsPrimitive from '@radix-ui/react-tabs'

import { cn } from '@/lib/utils'

export interface SegmentedTab {
  value: string
  label: string
}

export interface SegmentedTabsProps {
  value?: string
  onValueChange?: (value: string) => void
  tabs: SegmentedTab[]
  className?: string
  ariaLabel?: string
}

export function SegmentedTabs({
  value,
  onValueChange,
  tabs,
  className,
  ariaLabel,
}: SegmentedTabsProps) {
  return (
    <TabsPrimitive.Root
      value={value}
      onValueChange={onValueChange}
      className={className}
    >
      <TabsPrimitive.List
        aria-label={ariaLabel}
        className="inline-flex items-center gap-1 rounded-control bg-divider p-1"
      >
        {tabs.map((tab) => (
          <TabsPrimitive.Trigger
            key={tab.value}
            value={tab.value}
            className={cn(
              'inline-flex h-11 items-center justify-center rounded-[8px] px-4 text-body font-medium transition-colors',
              'text-muted hover:text-foreground',
              'data-[state=active]:bg-surface data-[state=active]:text-foreground data-[state=active]:shadow-sm',
            )}
          >
            {tab.label}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
    </TabsPrimitive.Root>
  )
}
