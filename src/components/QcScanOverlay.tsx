import { useEffect, useRef } from 'react'

interface QcScanOverlayProps {
  active: boolean
  label?: string
}

export function QcScanOverlay({
  active,
  label = '正在分析病历',
}: QcScanOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!active) return

    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let animationFrame = 0
    let startedAt = performance.now()
    let width = 0
    let height = 0

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const ratio = window.devicePixelRatio || 1
      width = rect.width
      height = rect.height
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      paint(motionQuery.matches ? 0 : (performance.now() - startedAt) / 1000)
    }

    const paint = (time: number) => {
      context.clearRect(0, 0, width, height)

      for (let y = 14; y < height; y += 27) {
        for (let x = 14; x < width; x += 27) {
          const wave =
            Math.sin(x * 0.018 + time * 1.48) +
            Math.sin(y * 0.025 - time * 1.18) +
            Math.sin((x + y) * 0.011 + time * 0.8)
          const depth = (wave + 3) / 6
          const shimmer = (Math.sin(time * 3.5 + x * 0.045 + y * 0.037) + 1) / 2
          const alpha = 0.08 + depth * 0.22 + shimmer * 0.06
          const radius = 0.82 + depth * 0.7
          const driftX = Math.sin(y * 0.017 + time * 0.92) * 1.2
          const driftY = Math.cos(x * 0.019 + time * 0.84) * 0.9

          context.beginPath()
          context.fillStyle = `rgba(22, 119, 255, ${alpha.toFixed(3)})`
          context.arc(x + driftX, y + driftY, radius, 0, Math.PI * 2)
          context.fill()
        }
      }

      for (let y = 24; y < height; y += 38) {
        for (let x = 26; x < width; x += 38) {
          const wave =
            Math.sin(x * 0.014 - time * 1.26) +
            Math.sin(y * 0.021 + time * 1.02) +
            Math.sin((x - y) * 0.016 - time * 0.72)
          const depth = (wave + 3) / 6
          const shimmer = (Math.sin(time * 3 + x * 0.038 + y * 0.042) + 1) / 2
          const alpha = 0.055 + depth * 0.15 + shimmer * 0.045
          const radius = 0.6 + depth * 0.5

          context.beginPath()
          context.fillStyle = `rgba(13, 148, 136, ${alpha.toFixed(3)})`
          context.arc(x, y, radius, 0, Math.PI * 2)
          context.fill()
        }
      }
    }

    const tick = (now: number) => {
      paint((now - startedAt) / 1000)
      animationFrame = requestAnimationFrame(tick)
    }

    const restart = () => {
      cancelAnimationFrame(animationFrame)
      startedAt = performance.now()
      if (motionQuery.matches) {
        paint(0)
      } else {
        animationFrame = requestAnimationFrame(tick)
      }
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    motionQuery.addEventListener('change', restart)
    resize()
    restart()

    return () => {
      observer.disconnect()
      motionQuery.removeEventListener('change', restart)
      cancelAnimationFrame(animationFrame)
    }
  }, [active])

  if (!active) return null

  return (
    <div
      className="qc-scan-overlay"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <canvas ref={canvasRef} className="qc-scan-canvas" aria-hidden="true" />
    </div>
  )
}
