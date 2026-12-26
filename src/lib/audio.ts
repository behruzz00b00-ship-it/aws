export interface Pcm {
  sampleRate: number
  channels: Float32Array[]
}

export type CutMode = 'keep' | 'remove'

export interface Edit {
  start: number
  end: number
  mode: CutMode
  fadeIn: number
  fadeOut: number
  /** 1 = asl balandlik */
  gain: number
}

export const pcmLength = (pcm: Pcm) => pcm.channels[0]?.length ?? 0
export const duration = (pcm: Pcm) => pcmLength(pcm) / pcm.sampleRate

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Ko'p kanalli ovozni (5.1 va h.k.) stereoga tushiradi. */
export function toMaxStereo(pcm: Pcm): Pcm {
  const ch = pcm.channels
  if (ch.length <= 2) return pcm
  const mix = (parts: [Float32Array, number][]) => {
    const out = new Float32Array(ch[0].length)
    const total = parts.reduce((sum, [, w]) => sum + w, 0)
    for (const [data, w] of parts) {
      for (let i = 0; i < out.length; i++) out[i] += (data[i] * w) / total
    }
    return out
  }
  const k = Math.SQRT1_2
  // 5.1: L R C LFE SL SR
  if (ch.length >= 6) {
    return {
      sampleRate: pcm.sampleRate,
      channels: [
        mix([[ch[0], 1], [ch[2], k], [ch[4], k]]),
        mix([[ch[1], 1], [ch[2], k], [ch[5], k]]),
      ],
    }
  }
  // quad: L R SL SR
  if (ch.length === 4) {
    return {
      sampleRate: pcm.sampleRate,
      channels: [mix([[ch[0], 1], [ch[2], 1]]), mix([[ch[1], 1], [ch[3], 1]])],
    }
  }
  return { sampleRate: pcm.sampleRate, channels: [ch[0], ch[1]] }
}

/** Tanlangan qismni saqlaydi (yoki olib tashlaydi) va effektlarni qo'llaydi. Har doim nusxa qaytaradi. */
export function renderEdit(pcm: Pcm, edit: Edit): Pcm {
  const length = pcmLength(pcm)
  const from = clamp(Math.round(edit.start * pcm.sampleRate), 0, length)
  const to = clamp(Math.round(edit.end * pcm.sampleRate), from, length)

  const channels = pcm.channels.map((data) => {
    if (edit.mode === 'keep') return data.slice(from, to)
    const out = new Float32Array(length - (to - from))
    out.set(data.subarray(0, from), 0)
    out.set(data.subarray(to), from)
    return out
  })

  const n = channels[0].length
  const fadeIn = clamp(Math.round(edit.fadeIn * pcm.sampleRate), 0, n)
  const fadeOut = clamp(Math.round(edit.fadeOut * pcm.sampleRate), 0, n)
  for (const data of channels) {
    if (edit.gain !== 1) for (let i = 0; i < n; i++) data[i] *= edit.gain
    for (let i = 0; i < fadeIn; i++) data[i] *= i / fadeIn
    for (let i = 0; i < fadeOut; i++) data[n - 1 - i] *= i / fadeOut
  }
  return { sampleRate: pcm.sampleRate, channels }
}

/** Parchalarni ketma-ket ulaydi; crossfade > 0 bo'lsa qo'shni parchalar bir-biriga singib o'tadi. */
export function mergePcm(parts: Pcm[], crossfade = 0): Pcm {
  if (parts.length === 0) throw new Error("Birlashtirish uchun parcha yo'q")
  const { sampleRate } = parts[0]
  if (parts.some((p) => p.sampleRate !== sampleRate)) {
    throw new Error('Parchalarning chastotasi har xil')
  }

  // Yarim uzunlik chegarasi ikki crossfade bir-birining ustiga tushishining oldini oladi.
  const overlaps = parts.map((part, i) => {
    if (i === 0) return 0
    return Math.max(
      0,
      Math.min(
        Math.round(crossfade * sampleRate),
        Math.floor(pcmLength(parts[i - 1]) / 2),
        Math.floor(pcmLength(part) / 2),
      ),
    )
  })

  const total = parts.reduce((sum, p, i) => sum + pcmLength(p) - overlaps[i], 0)
  const channelCount = Math.max(...parts.map((p) => p.channels.length))
  const channels = Array.from({ length: channelCount }, () => new Float32Array(total))

  let offset = 0
  parts.forEach((part, index) => {
    const overlap = overlaps[index]
    offset -= overlap
    const n = pcmLength(part)
    for (let c = 0; c < channelCount; c++) {
      const src = part.channels[c] ?? part.channels[0]
      const out = channels[c]
      for (let i = 0; i < overlap; i++) {
        // teng quvvatli crossfade
        const t = ((i + 0.5) / overlap) * (Math.PI / 2)
        out[offset + i] = out[offset + i] * Math.cos(t) + src[i] * Math.sin(t)
      }
      out.set(src.subarray(overlap), offset + overlap)
    }
    offset += n
  })

  return { sampleRate, channels }
}

/** To'lqin shakli uchun har bir bo'lakdagi eng baland amplituda. */
export function computePeaks(pcm: Pcm, bins: number): Float32Array {
  const peaks = new Float32Array(bins)
  const length = pcmLength(pcm)
  for (let b = 0; b < bins; b++) {
    const from = Math.floor((b * length) / bins)
    const to = Math.floor(((b + 1) * length) / bins)
    let max = 0
    for (const data of pcm.channels) {
      for (let i = from; i < to; i++) {
        const v = Math.abs(data[i])
        if (v > max) max = v
      }
    }
    peaks[b] = max
  }
  return peaks
}

export function formatTime(seconds: number): string {
  const ms = Math.round(Math.max(0, seconds) * 1000)
  const m = Math.floor(ms / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  return `${m}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`
}

/** "1:23.5" yoki "83.5" ko'rinishidagi matnni soniyaga aylantiradi. */
export function parseTime(text: string): number | null {
  const match = /^(?:(\d+):)?(\d+(?:[.,]\d*)?)$/.exec(text.trim())
  if (!match) return null
  return Number(match[1] ?? 0) * 60 + Number(match[2].replace(',', '.'))
}
