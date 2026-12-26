import type { HTMLAttributes, TableHTMLAttributes } from 'react'

import { cn } from '@/lib/utils'

export function Table({
  className,
  ...props
}: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full overflow-x-auto rounded-card border border-border bg-surface">
      <table
        className={cn(
          'w-full caption-bottom border-collapse text-body',
          className,
        )}
        {...props}
      />
    </div>
  )
}

export function TableHeader({
  className,
  ...props
}: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn(
        'bg-divider/60 text-muted [&_tr]:border-b [&_tr]:border-border',
        className,
      )}
      {...props}
    />
  )
}

export function TableBody({
  className,
  ...props
}: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />
  )
}

export function TableRow({
  className,
  ...props
}: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        'border-b border-divider transition-colors hover:bg-divider/40 data-[state=selected]:bg-primary-tint',
        className,
      )}
      {...props}
    />
  )
}

export function TableHead({
  className,
  scope = 'col',
  ...props
}: HTMLAttributes<HTMLTableCellElement> & {
  scope?: 'col' | 'row' | 'colgroup' | 'rowgroup' | undefined
}) {
  return (
    <th
      scope={scope}
      className={cn(
        'h-11 px-4 text-left align-middle text-caption font-semibold',
        className,
      )}
      {...props}
    />
  )
}

export function TableCell({
  className,
  ...props
}: HTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('px-4 py-3 align-middle', className)} {...props} />
}

export function TableCaption({
  className,
  ...props
}: HTMLAttributes<HTMLTableCaptionElement>) {
  return (
    <caption
      className={cn('mt-3 px-1 text-caption text-muted', className)}
      {...props}
    />
  )
}
