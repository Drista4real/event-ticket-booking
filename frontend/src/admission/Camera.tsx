import { useEffect, useRef } from 'react'

type CameraProps = { onRead: (value: string) => void; onStop: (message?: string) => void }

export default function Camera({ onRead, onStop }: CameraProps) {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const player = video.current!
    let stream: MediaStream | undefined
    let stopped = false
    let timer: number | undefined
    function stop() {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach(track => track.stop())
      player.srcObject = null
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', close)
    }
    function close() {
      stop()
      onStop()
    }
    function hide() {
      if (document.hidden) close()
    }
    function fail() {
      if (stopped) return
      stop()
      onStop('Không mở được camera. Cho phép dùng camera hoặc nhập mã vào cửa.')
    }
    async function start() {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } })
      if (stopped) {
        media.getTracks().forEach(track => track.stop())
        return
      }
      stream = media
      media.getVideoTracks()[0]?.addEventListener('ended', fail, { once: true })
      player.srcObject = media
      const [{ default: decode }] = await Promise.all([import('jsqr'), player.play()])
      if (stopped) return
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return fail()
      const frame = () => {
        if (stopped) return
        try {
          if (player.readyState >= 2 && player.videoWidth && player.videoHeight) {
            const scale = Math.min(1, 720 / Math.max(player.videoWidth, player.videoHeight))
            const width = canvas.width = Math.round(player.videoWidth * scale)
            const height = canvas.height = Math.round(player.videoHeight * scale)
            ctx.drawImage(player, 0, 0, width, height)
            const qr = decode(ctx.getImageData(0, 0, width, height).data, width, height)
            if (qr) {
              stop()
              onRead(qr.data)
              return
            }
          }
          timer = window.setTimeout(frame, 200)
        } catch { fail() }
      }
      frame()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', close)
    void start().catch(fail)
    return stop
  }, [onRead, onStop])

  return <div className="camera-view">
    <video ref={video} muted playsInline aria-label="Camera quét vé" />
    <p>Đặt mã QR vào giữa khung hình.</p>
    <button type="button" className="secondary" onClick={() => onStop()}>Tắt camera</button>
  </div>
}
