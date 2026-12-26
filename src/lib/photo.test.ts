import { describe, expect, it } from 'vitest'

import {
  ALLOWED_PHOTO_TYPES,
  MAX_PHOTO_BYTES,
  PhotoError,
  readPhotoAsDataUrl,
  validatePhotoFile,
} from './photo'

function makeFile(name: string, type: string, sizeBytes: number): File {
  // A Uint8Array of the requested length gives the File that byte size.
  return new File([new Uint8Array(sizeBytes)], name, { type })
}

describe('validatePhotoFile', () => {
  it('accepts a JPG or PNG within the size limit', () => {
    expect(() =>
      validatePhotoFile(makeFile('team.jpg', 'image/jpeg', 1024)),
    ).not.toThrow()
    expect(() =>
      validatePhotoFile(makeFile('team.png', 'image/png', 2048)),
    ).not.toThrow()
  })

  it('rejects disallowed types', () => {
    expect(() =>
      validatePhotoFile(makeFile('doc.pdf', 'application/pdf', 1024)),
    ).toThrow(PhotoError)
    expect(() =>
      validatePhotoFile(makeFile('anim.gif', 'image/gif', 1024)),
    ).toThrow('Photo must be a JPG or PNG image.')
  })

  it('rejects files larger than the limit', () => {
    expect(() =>
      validatePhotoFile(makeFile('big.jpg', 'image/jpeg', MAX_PHOTO_BYTES + 1)),
    ).toThrow('Photo must be 2 MB or smaller.')
  })

  it('rejects empty files', () => {
    expect(() =>
      validatePhotoFile(makeFile('empty.jpg', 'image/jpeg', 0)),
    ).toThrow('That file is empty. Choose another photo.')
  })

  it('exposes the allowed types and accept string', () => {
    expect(ALLOWED_PHOTO_TYPES).toContain('image/jpeg')
    expect(ALLOWED_PHOTO_TYPES).toContain('image/png')
  })
})

describe('readPhotoAsDataUrl', () => {
  it('resolves with a data URL for a valid image', async () => {
    // A 1x1 transparent PNG.
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
    const binary = atob(pngBase64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    const file = new File([bytes], 'pixel.png', { type: 'image/png' })

    const dataUrl = await readPhotoAsDataUrl(file)
    expect(dataUrl.startsWith('data:image/png')).toBe(true)
  })

  it('rejects an invalid file type', async () => {
    await expect(
      readPhotoAsDataUrl(makeFile('doc.pdf', 'application/pdf', 1024)),
    ).rejects.toThrow(PhotoError)
  })
})
