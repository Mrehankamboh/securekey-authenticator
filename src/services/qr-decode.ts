import jsQR from 'jsqr'

const MAX_EDGE = 1200

export function decodeQrPixels(data: Uint8ClampedArray, width: number, height: number): string | null {
  if (width < 1 || height < 1 || data.length < width * height * 4) return null
  const result = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' })
  return result?.data ?? null
}

export function decodeQrSource(source: CanvasImageSource): string | null {
  const size = sourceSize(source)
  if (!size) return null
  const scale = Math.min(1, MAX_EDGE / Math.max(size.width, size.height))
  const width = Math.max(1, Math.round(size.width * scale))
  const height = Math.max(1, Math.round(size.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.drawImage(source, 0, 0, width, height)
  const image = context.getImageData(0, 0, width, height)
  return decodeQrPixels(image.data, width, height)
}

function sourceSize(source: CanvasImageSource): { width: number; height: number } | null {
  if (source instanceof HTMLVideoElement) return positive(source.videoWidth, source.videoHeight)
  if (source instanceof HTMLImageElement) return positive(source.naturalWidth, source.naturalHeight)
  if (source instanceof HTMLCanvasElement) return positive(source.width, source.height)
  if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) return positive(source.width, source.height)
  if (typeof OffscreenCanvas !== 'undefined' && source instanceof OffscreenCanvas) return positive(source.width, source.height)
  return null
}

function positive(width: number, height: number): { width: number; height: number } | null {
  if (width < 1 || height < 1) return null
  return { width, height }
}
