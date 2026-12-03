import { ImagePlus, ScanLine } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { qrService } from '@/services/qr.service'
import type { ParsedOtpAuth } from '@/services/qr.service'
import { QrParseError } from '@/services/qr.service'
import { decodeQrSource } from '@/services/qr-decode'

interface QrScannerProps {
  onScanned?: (account: ParsedOtpAuth) => void
  onText?: (value: string) => void
  continuous?: boolean
  showCamera?: boolean
  showUpload?: boolean
  showLink?: boolean
  linkPlaceholder?: string
  onCamera?: (active: boolean) => void
}

export function QrScanner({
  onScanned,
  onText,
  continuous = false,
  showCamera = true,
  showUpload = true,
  showLink = true,
  linkPlaceholder = 'otpauth:// link',
  onCamera,
}: QrScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const stopRef = useRef(false)
  const pausedRef = useRef(false)
  const timerRef = useRef<number | null>(null)
  const lastRawRef = useRef('')
  const onScannedRef = useRef(onScanned)
  const onTextRef = useRef(onText)
  const continuousRef = useRef(continuous)
  const onCameraRef = useRef(onCamera)
  const [cameraOn, setCameraOn] = useState(false)
  const [link, setLink] = useState('')
  const [error, setError] = useState('')

  onScannedRef.current = onScanned
  onTextRef.current = onText
  continuousRef.current = continuous
  onCameraRef.current = onCamera

  useEffect(() => {
    return () => {
      stopCamera()
    }
  }, [])

  function clearTimer() {
    if (timerRef.current === null) return
    window.clearTimeout(timerRef.current)
    timerRef.current = null
  }

  function setCamera(active: boolean) {
    setCameraOn(active)
    onCameraRef.current?.(active)
  }

  function stopCamera() {
    stopRef.current = true
    clearTimer()
    for (const track of streamRef.current?.getTracks() ?? []) track.stop()
    streamRef.current = null
    const video = videoRef.current
    if (video) video.srcObject = null
    setCamera(false)
  }

  function accept(raw: string) {
    if (pausedRef.current) return
    if (onTextRef.current) {
      const value = raw.trim()
      if (!value) {
        setError('Enter a code first.')
        return
      }
      if (value === lastRawRef.current) return
      lastRawRef.current = value
      setError('')
      onTextRef.current(value)
      if (!continuousRef.current) {
        setLink('')
        stopCamera()
      }
      return
    }
    try {
      const parsed = qrService.parseOtpAuthUri(raw)
      setError('')
      setLink('')
      stopCamera()
      onScannedRef.current?.(parsed)
    } catch (caught) {
      pausedRef.current = true
      setError(caught instanceof QrParseError ? caught.message : 'This QR code could not be read.')
      window.setTimeout(() => {
        pausedRef.current = false
      }, 1500)
    }
  }

  function schedule(scan: () => void) {
    clearTimer()
    timerRef.current = window.setTimeout(scan, 250)
  }

  async function startCamera() {
    setError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera scanning is not available. Upload a QR image or paste the setup link.')
      return
    }
    try {
      stopRef.current = false
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      })
      streamRef.current = stream
      const video = videoRef.current
      if (!video) {
        stopCamera()
        return
      }
      video.srcObject = stream
      await video.play()
      setCamera(true)
      const scan = () => {
        if (stopRef.current) return
        if (!pausedRef.current && video.videoWidth > 0) {
          try {
            const raw = decodeQrSource(video)
            if (raw) {
              accept(raw)
              if (!continuousRef.current || stopRef.current) return
            }
          } catch {
            // The frame is not ready yet.
          }
        }
        if (!stopRef.current) schedule(scan)
      }
      schedule(scan)
    } catch {
      stopCamera()
      setError('Camera access was blocked. Upload a QR image or paste the setup link.')
    }
  }

  async function onImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    let bitmap: ImageBitmap | null = null
    try {
      bitmap = await createImageBitmap(file)
      const raw = decodeQrSource(bitmap)
      if (!raw) {
        setError('No QR code was found in that image.')
        return
      }
      accept(raw)
    } catch {
      setError('That image could not be read.')
    } finally {
      bitmap?.close()
    }
  }

  const actionCount = Number(showCamera) + Number(showUpload)

  return (
    <div className="space-y-3">
      {showCamera ? (
        <div className="overflow-hidden rounded-xl border border-line bg-ink">
          <video ref={videoRef} className={cameraOn ? 'h-44 w-full object-cover sm:h-52' : 'hidden'} muted playsInline />
          {cameraOn ? null : (
            <div className="flex h-44 flex-col items-center justify-center gap-2 text-muted sm:h-52">
              <ScanLine size={22} aria-hidden="true" />
              <p className="px-4 text-center text-xs leading-5">Point the camera at an authenticator QR code.</p>
            </div>
          )}
        </div>
      ) : null}
      {actionCount > 0 ? (
        <div className={actionCount > 1 ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-1 gap-2'}>
          {showCamera ? (
            cameraOn ? (
              <button
                type="button"
                onClick={stopCamera}
                className="rounded-xl border border-line px-3 py-2 text-sm text-muted transition duration-200 hover:text-text"
              >
                Stop camera
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="rounded-xl border border-line px-3 py-2 text-sm font-medium transition duration-200 hover:border-accent/40"
              >
                Start camera
              </button>
            )
          ) : null}
          {showUpload ? (
            <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-medium transition duration-200 hover:border-accent/40">
              <ImagePlus size={15} aria-hidden="true" />
              Upload image
              <input type="file" accept="image/*" className="sr-only" onChange={(event) => void onImage(event)} />
            </label>
          ) : null}
        </div>
      ) : null}
      {showLink ? (
        <div className="flex gap-2">
          <input
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder={linkPlaceholder}
            spellCheck={false}
            autoComplete="off"
            aria-label={linkPlaceholder}
            className="min-w-0 flex-1 rounded-xl border border-line bg-ink px-3 py-2 text-sm outline-none focus:border-accent/60"
          />
          <button
            type="button"
            onClick={() => accept(link)}
            className="rounded-xl border border-line px-3 py-2 text-sm font-medium transition duration-200 hover:border-accent/40"
          >
            Use
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs leading-5 text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
