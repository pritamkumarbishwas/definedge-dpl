import { cn } from '@/lib/utils'

export interface BallChipProps {
  result: string
  className?: string
  title?: string
}

function chipClasses(result: string): string {
  const r = result.trim().toLowerCase()

  if (r === 'w') return 'bg-danger text-danger-foreground'
  if (r === '4' || r === '6') return 'bg-primary text-primary-foreground'
  // Extras: wide ("wd"), no-ball ("nb"), byes ("2b"), leg-byes ("1lb"),
  // penalty runs ("2p").
  if (/^(\d+lb?|\d+p|wd|nb)$/.test(r)) return 'bg-extras text-extras-foreground'
  return 'bg-divider text-muted'
}

export function BallChip({ result, className, title }: BallChipProps) {
  return (
    <span
      title={title ?? `Ball: ${result}`}
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-full text-caption font-semibold tabular-nums',
        chipClasses(result),
        className,
      )}
    >
      {result}
    </span>
  )
}
