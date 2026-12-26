import { cn } from '@/lib/utils'

interface TeamAvatarProps {
  shortName: string
  color: string
  /** Uploaded photo (data URL); the short name is shown when absent. */
  photoUrl?: string
  className?: string
}

/**
 * Picks dark or light text so the team's own accent colour stays legible.
 * Threshold is the luminance crossover where black/white contrast equally.
 */
function prefersDarkText(hex: string): boolean {
  const channels = [1, 3, 5].map((offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return value <= 0.03928
      ? value / 12.92
      : Math.pow((value + 0.055) / 1.055, 2.4)
  })
  const luminance =
    0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
  return luminance > 0.179
}

export function TeamAvatar({
  shortName,
  color,
  photoUrl,
  className,
}: TeamAvatarProps) {
  return (
    <span
      className={cn(
        'flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-control text-body font-semibold tracking-tight',
        className,
      )}
      style={{
        backgroundColor: color,
        color: prefersDarkText(color) ? '#111827' : '#ffffff',
      }}
      aria-hidden="true"
    >
      {photoUrl ? (
        <img src={photoUrl} alt="" className="size-full object-cover" />
      ) : (
        shortName
      )}
    </span>
  )
}
