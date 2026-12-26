/**
 * Photo upload validation + data-URL conversion for the demo store.
 *
 * The demo has no file backend, so photos are read client-side as data URLs
 * and persisted inside the seeded store (max 2 MB, jpg/png only).
 */

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024

export const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png'] as const

export const PHOTO_ACCEPT = ALLOWED_PHOTO_TYPES.join(',')

export const MAX_PHOTO_LABEL = '2 MB'

export class PhotoError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PhotoError'
  }
}

export function validatePhotoFile(file: File): void {
  if (
    !ALLOWED_PHOTO_TYPES.includes(
      file.type as (typeof ALLOWED_PHOTO_TYPES)[number],
    )
  ) {
    throw new PhotoError('Photo must be a JPG or PNG image.')
  }
  if (file.size > MAX_PHOTO_BYTES) {
    throw new PhotoError(`Photo must be ${MAX_PHOTO_LABEL} or smaller.`)
  }
  if (file.size === 0) {
    throw new PhotoError('That file is empty. Choose another photo.')
  }
}

/** Validates then reads the file as a data URL (rejected on failure). */
export function readPhotoAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      validatePhotoFile(file)
    } catch (err) {
      reject(err)
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      if (typeof result !== 'string' || !result.startsWith('data:image/')) {
        reject(new PhotoError('Could not read that photo. Try another file.'))
        return
      }
      resolve(result)
    }
    reader.onerror = () => reject(new PhotoError('Could not read that photo.'))
    reader.readAsDataURL(file)
  })
}
