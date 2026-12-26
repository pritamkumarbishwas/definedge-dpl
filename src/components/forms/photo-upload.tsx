import { ImageUp, X } from 'lucide-react'
import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  MAX_PHOTO_LABEL,
  PHOTO_ACCEPT,
  PhotoError,
  readPhotoAsDataUrl,
} from '@/lib/photo'
import { cn } from '@/lib/utils'

export interface PhotoUploadProps {
  /** Current data URL, if any. */
  value?: string
  onChange: (dataUrl: string | undefined) => void
  label?: string
  disabled?: boolean
  className?: string
}

/**
 * Client-side photo picker for the demo store: validates the file (JPG/PNG,
 * max 2 MB) and stores it as a data URL. Renders a preview with remove.
 */
export function PhotoUpload({
  value,
  onChange,
  label = 'Photo',
  disabled,
  className,
}: PhotoUploadProps) {
  const inputId = useId()
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setReading(true)
    try {
      const dataUrl = await readPhotoAsDataUrl(file)
      onChange(dataUrl)
    } catch (err) {
      setError(
        err instanceof PhotoError
          ? err.message
          : 'Could not read that photo. Try another file.',
      )
    } finally {
      setReading(false)
    }
  }

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <span className="text-caption font-medium text-foreground">{label}</span>
      <div className="flex items-center gap-3">
        {value ? (
          <div className="relative">
            <img
              src={value}
              alt=""
              className="size-14 rounded-control border border-border object-cover"
            />
            <button
              type="button"
              onClick={() => {
                onChange(undefined)
                setError(null)
              }}
              aria-label="Remove photo"
              className="absolute -right-1.5 -top-1.5 inline-flex size-5 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors hover:text-foreground"
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          </div>
        ) : null}
        <div className="flex flex-col gap-1">
          <Button
            variant="outline"
            size="sm"
            disabled={disabled || reading}
            onClick={() => document.getElementById(inputId)?.click()}
          >
            <ImageUp className="size-4" aria-hidden="true" />
            {value ? 'Replace photo' : 'Upload photo'}
          </Button>
          <span className="text-caption text-muted">
            JPG or PNG, max {MAX_PHOTO_LABEL}
          </span>
        </div>
        <input
          id={inputId}
          type="file"
          accept={PHOTO_ACCEPT}
          className="sr-only"
          disabled={disabled || reading}
          onChange={(event) => {
            void handleFile(event.target.files?.[0])
            event.target.value = ''
          }}
        />
      </div>
      {error ? (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
