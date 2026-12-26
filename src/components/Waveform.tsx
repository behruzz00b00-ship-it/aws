import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { computePeaks, duration, formatTime, type CutMode, type Pcm } from '../lib/audio'

interface Props {
  pcm: Pcm
  start: number
  end: number
  mode: CutMode
  playhead: number | null
  onChange: (start: number, end: number) => void
}

type Drag = { kind: 'start' | 'end' } | { kind: 'range'; anchor: number; x: number }

const BINS = 1200

export function Waveform({ pcm, start, end, mode, playhead, onChange }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<Drag | null>(null)
  const [width, setWidth] = useState(0)
  const peaks = useMemo(() => computePeaks(pcm, BINS), [pcm])
  const total = duration(pcm)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const el = canvas.current!
    const ratio = window.devicePixelRatio || 1
    const height = 96
    el.width = Math.round(width * ratio)
    el.height = height * ratio
    const g = el.getContext('2d')!
    g.scale(ratio, ratio)
    for (let x = 0; x < width; x += 3) {
      const from = Math.floor((x / width) * BINS)
      const to = Math.max(from + 1, Math.floor(((x + 3) / width) * BINS))
      let peak = 0
      for (let i = from; i < to && i < BINS; i++) peak = Math.max(peak, peaks[i])
      const time = (x / width) * total
      const selected = time >= start && time <= end
      g.fillStyle = selected === (mode === 'keep') ? '#8b7cf6' : '#3a3d4d'
      const h = Math.max(2, Math.min(1, peak) * (height - 8))
      g.fillRect(x, (height - h) / 2, 2, h)
    }
  }, [peaks, width, start, end, mode, total])

  const timeAt = (clientX: number) => {
    const rect = box.current!.getBoundingClientRect()
    return Math.min(total, Math.max(0, ((clientX - rect.left) / rect.width) * total))
  }

  const move = (kind: 'start' | 'end', time: number) => {
    if (kind === 'start') onChange(Math.max(0, Math.min(time, end)), end)
    else onChange(start, Math.min(total, Math.max(time, start)))
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const handle = (e.target as HTMLElement).dataset.handle as 'start' | 'end' | undefined
    drag.current = handle
      ? { kind: handle }
      : { kind: 'range', anchor: timeAt(e.clientX), x: e.clientX }
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const time = timeAt(e.clientX)
    if (d.kind !== 'range') move(d.kind, time)
    // Kichik titrash oddiy bosishni yangi tanlovga aylantirmasin.
    else if (Math.abs(e.clientX - d.x) > 4) {
      onChange(Math.min(d.anchor, time), Math.max(d.anchor, time))
    }
  }

  const stopDrag = () => {
    drag.current = null
  }

  const onKey = (kind: 'start' | 'end') => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 1 : 0.1
    const delta = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
    if (!delta) return
    e.preventDefault()
    move(kind, (kind === 'start' ? start : end) + delta)
  }

  const percent = (t: number) => `${total ? (t / total) * 100 : 0}%`
  // Ijro vaqti natijaga nisbatan; uni asl fayldagi o'ringa o'tkazamiz.
  const cursor =
    playhead === null
      ? null
      : mode === 'keep'
        ? start + playhead
        : playhead < start
          ? playhead
          : playhead + (end - start)

  return (
    <div
      className="wave"
      ref={box}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stopDrag}
      onPointerCancel={stopDrag}
    >
      <canvas ref={canvas} />
      {(['start', 'end'] as const).map((kind) => (
        <div
          key={kind}
          className={`handle ${kind}`}
          data-handle={kind}
          style={{ left: percent(kind === 'start' ? start : end) }}
          role="slider"
          tabIndex={0}
          aria-label={kind === 'start' ? 'Boshlanish nuqtasi' : 'Tugash nuqtasi'}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={kind === 'start' ? start : end}
          aria-valuetext={formatTime(kind === 'start' ? start : end)}
          onKeyDown={onKey(kind)}
        />
      ))}
      {cursor !== null && <div className="cursor" style={{ left: percent(cursor) }} />}
    </div>
  )
}
