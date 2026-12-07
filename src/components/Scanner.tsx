import jsQR from 'jsqr'
import { SwitchCamera } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { parseScan } from '../lib/qr'

type Status = 'starting' | 'live' | 'blocked' | 'missing' | 'insecure' | 'failed'

const MESSAGES: Record<Exclude<Status, 'live'>, string> = {
  starting: 'Waiting for camera access. Choose “Allow” if your browser asks.',
  blocked: 'Camera access is blocked. Allow it from the address bar, then try again.',
  missing: 'No camera was found on this device.',
  insecure: 'The camera only works over HTTPS or on localhost.',
  failed: 'The camera could not start. Another app may be using it.',
}

export function Scanner({ onFound }: { onFound: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const found = useRef(onFound)
  found.current = onFound

  const [status, setStatus] = useState<Status>('starting')
  const [cameras, setCameras] = useState<string[]>([])
  const [camera, setCamera] = useState('')
  const [mirrored, setMirrored] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [wrongQr, setWrongQr] = useState(false)

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('insecure')
      return
    }

    let stream: MediaStream | undefined
    let timer: number | undefined
    let stopped = false
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })!

    const stop = () => {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }

    const readFrame = () => {
      const video = videoRef.current
      if (stopped || !video) return
      if (video.videoWidth) {
        const scale = Math.min(1, 800 / video.videoWidth)
        canvas.width = Math.round(video.videoWidth * scale)
        canvas.height = Math.round(video.videoHeight * scale)
        context.drawImage(video, 0, 0, canvas.width, canvas.height)
        const image = context.getImageData(0, 0, canvas.width, canvas.height)
        const hit = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' })
        if (hit?.data) {
          const code = parseScan(hit.data)
          if (code) {
            stop()
            navigator.vibrate?.(60)
            found.current(code)
            return
          }
          setWrongQr(true)
        }
      }
      timer = window.setTimeout(readFrame, 150)
    }

    async function start() {
      setStatus('starting')
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            ...(camera ? { deviceId: { exact: camera } } : { facingMode: { ideal: 'environment' } }),
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        })
        // The scanner may have closed while the permission prompt was open.
        if (stopped) return media.getTracks().forEach((t) => t.stop())
        stream = media

        const video = videoRef.current!
        video.srcObject = media
        await video.play()
        setStatus('live')
        // A webcam or front camera reads more naturally as a mirror.
        setMirrored(media.getVideoTracks()[0]?.getSettings().facingMode !== 'environment')

        const devices = await navigator.mediaDevices.enumerateDevices()
        setCameras(devices.filter((d) => d.kind === 'videoinput').map((d) => d.deviceId))
        readFrame()
      } catch (error) {
        if (stopped) return
        const name = (error as DOMException).name
        if (name === 'NotAllowedError' || name === 'SecurityError') setStatus('blocked')
        else if (name === 'NotFoundError' || name === 'OverconstrainedError') setStatus('missing')
        else setStatus('failed')
      }
    }

    start()
    return stop
  }, [camera, attempt])

  function switchCamera() {
    const current = (videoRef.current?.srcObject as MediaStream | null)?.getVideoTracks()[0]?.getSettings().deviceId
    setCamera(cameras[(cameras.indexOf(current ?? '') + 1) % cameras.length])
  }

  return (
    <>
      <div className="viewfinder">
        <video ref={videoRef} className={mirrored ? 'mirrored' : ''} muted playsInline />
        {status === 'live' ? (
          <div className="guide" />
        ) : (
          <div className="viewfinder-message">
            {MESSAGES[status]}
            {(status === 'blocked' || status === 'failed' || status === 'missing') && (
              <button type="button" className="btn btn-sm" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </button>
            )}
          </div>
        )}
        {status === 'live' && cameras.length > 1 && (
          <button type="button" className="icon-btn switch-camera" onClick={switchCamera} aria-label="Switch camera">
            <SwitchCamera size={20} />
          </button>
        )}
      </div>

      <p className={wrongQr ? 'error' : 'small muted'}>
        {wrongQr ? 'That QR code is not a key tag.' : 'Hold the key’s QR code inside the frame.'}
      </p>
    </>
  )
}
