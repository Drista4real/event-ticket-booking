import { useLayoutEffect, useRef, type RefObject } from 'react'
import { Minus, Plus, RotateCcw } from 'lucide-react'

export type Crop = { image: ImageBitmap; x: number; y: number; zoom: number }

export function centered(image: ImageBitmap): Crop {
  return { image, x: image.width / 2, y: image.height / 2, zoom: 100 }
}

function cropSize(image: ImageBitmap, zoom: number) {
  return Math.min(image.width, image.height) * 100 / zoom
}

const arrows = new Map([
  ['ArrowLeft', [-1, 0]], ['ArrowRight', [1, 0]],
  ['ArrowUp', [0, -1]], ['ArrowDown', [0, 1]],
])

interface Props {
  crop: Crop
  canvas: RefObject<HTMLCanvasElement | null>
  change: (crop: Crop) => void
  busy: boolean
}

export function AvatarCropper({ crop, canvas, change, busy }: Readonly<Props>) {
  const { image, x, y, zoom } = crop
  const side = cropSize(image, zoom)
  const drag = useRef<{ id: number; left: number; top: number; x: number; y: number } | null>(null)
  const moved = useRef(false)
  const frameButton = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    frameButton.current?.focus()
  }, [image])

  // Coordinates stay in source pixels even if the dialog is resized.
  function frame(cx: number, cy: number, scale = zoom) {
    const radius = cropSize(image, scale) / 2
    change({
      image, zoom: scale,
      x: Math.max(radius, Math.min(image.width - radius, cx)),
      y: Math.max(radius, Math.min(image.height - radius, cy)),
    })
  }

  useLayoutEffect(() => {
    const surface = canvas.current!
    const context = surface.getContext('2d')!
    context.imageSmoothingQuality = 'high'
    context.fillStyle = 'white'
    context.fillRect(0, 0, surface.width, surface.height)
    context.drawImage(image, x - side / 2, y - side / 2, side, side, 0, 0, surface.width, surface.height)
  }, [canvas, image, x, y, side])

  return (
    <fieldset className="avatar-crop" disabled={busy} aria-label="Cắt ảnh đại diện">
      <button ref={frameButton} type="button" className="crop-frame" aria-label="Căn giữa ảnh"
        aria-describedby="crop-help" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          moved.current = false
          drag.current = { id: event.pointerId, left: event.clientX, top: event.clientY, x, y }
        }}
        onPointerMove={event => {
          const start = drag.current
          if (start?.id !== event.pointerId) return
          const dx = event.clientX - start.left
          const dy = event.clientY - start.top
          if (!moved.current && Math.hypot(dx, dy) < 3) return
          moved.current = true
          const ratio = side / event.currentTarget.getBoundingClientRect().width
          frame(start.x - dx * ratio, start.y - dy * ratio)
        }}
        onLostPointerCapture={() => { drag.current = null }}
        onClick={event => {
          if (!event.detail) return frame(image.width / 2, image.height / 2)
          if (moved.current) return
          const rect = event.currentTarget.getBoundingClientRect()
          frame(x + ((event.clientX - rect.left) / rect.width - .5) * side,
            y + ((event.clientY - rect.top) / rect.height - .5) * side)
        }}
        onKeyDown={event => {
          const direction = arrows.get(event.key)
          if (!direction) return
          event.preventDefault()
          const step = side / (event.shiftKey ? 5 : 40)
          frame(x - direction[0] * step, y - direction[1] * step)
        }}>
        <canvas ref={canvas} width={256} height={256} role="img" aria-label="Ảnh đại diện sau khi cắt" />
      </button>
      <div className="crop-tools">
        <span id="crop-help">Kéo ảnh để căn khung</span>
        <button type="button" onClick={() => change(centered(image))}><RotateCcw size={15} />Đặt lại</button>
      </div>
      <div className="crop-zoom">
        <button type="button" aria-label="Thu nhỏ" disabled={zoom <= 100}
          onClick={() => frame(x, y, Math.max(100, zoom - 10))}><Minus size={18} /></button>
        <input type="range" aria-label="Độ phóng đại" min={100} max={400} step={5}
          value={zoom} aria-valuetext={zoom + '%'} onChange={event => frame(x, y, event.target.valueAsNumber)} />
        <button type="button" aria-label="Phóng to" disabled={zoom >= 400}
          onClick={() => frame(x, y, Math.min(400, zoom + 10))}><Plus size={18} /></button>
        <span>{zoom}%</span>
      </div>
    </fieldset>
  )
}
