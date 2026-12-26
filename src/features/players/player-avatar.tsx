import { cn } from '@/lib/utils'

interface PlayerAvatarProps {
  name: string
  /** Uploaded photo (data URL); initials are shown when absent. */
  photoUrl?: string
  className?: string
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return ''
  const first = parts[0][0]
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return (first + last).toUpperCase()
}

export function PlayerAvatar({ name, photoUrl, className }: PlayerAvatarProps) {
  return (
    <span
      className={cn(
        'flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-divider text-caption font-semibold text-muted',
        className,
      )}
      aria-hidden="true"
    >
      {photoUrl ? (
        <img src={photoUrl} alt="" className="size-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  )
}
