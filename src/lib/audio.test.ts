import { describe, expect, it } from 'vitest'
import { formatTime, mergePcm, parseTime, pcmLength, renderEdit, type Edit, type Pcm } from './audio'
import { encodeMp3, encodeWav } from './encode.js'

const pcm = (values: number[], channels = 1): Pcm => ({
  sampleRate: 10,
  channels: Array.from({ length: channels }, () => Float32Array.from(values)),
})
const edit: Edit = { start: 0.2, end: 0.5, mode: 'keep', fadeIn: 0, fadeOut: 0, gain: 1 }
const ramp = [0, 1, 2, 3, 4, 5, 6, 7]

describe('renderEdit', () => {
  it("tanlanganni qoldiradi", () => {
    expect([...renderEdit(pcm(ramp), edit).channels[0]]).toEqual([2, 3, 4])
  })
  it("tanlanganni o'chiradi", () => {
    expect([...renderEdit(pcm(ramp), { ...edit, mode: 'remove' }).channels[0]]).toEqual([0, 1, 5, 6, 7])
  })
  it("asl ma'lumotni o'zgartirmaydi", () => {
    const source = pcm(ramp)
    renderEdit(source, { ...edit, gain: 2, fadeIn: 0.2 })
    expect([...source.channels[0]]).toEqual(ramp)
  })
})

describe('mergePcm', () => {
  it('ketma-ket ulaydi va mononi stereoga moslaydi', () => {
    const out = mergePcm([pcm([1, 2]), pcm([3], 2)])
    expect(out.channels.map((c) => [...c])).toEqual([[1, 2, 3], [1, 2, 3]])
  })
  it('crossfade uzunlikni qisqartiradi va yarmidan oshmaydi', () => {
    expect(pcmLength(mergePcm([pcm(ramp), pcm(ramp)], 0.2))).toBe(14)
    expect(pcmLength(mergePcm([pcm(ramp), pcm(ramp)], 100))).toBe(12)
  })
})

describe('vaqt', () => {
  it('formatlaydi va o\'qiydi', () => {
    expect(formatTime(83.5)).toBe('1:23.500')
    expect(formatTime(59.9999)).toBe('1:00.000')
    expect(parseTime('1:23,5')).toBe(83.5)
    expect(parseTime('abc')).toBeNull()
  })
})

describe('kodlash', () => {
  const tone = Float32Array.from({ length: 44100 }, (_, i) => Math.sin(i / 10) * 0.5)
  it('WAV sarlavhasi va hajmi', () => {
    const bytes = encodeWav([tone, tone], 44100)
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIFF')
    expect(bytes.length).toBe(44 + 44100 * 4)
  })
  it('MP3 kadrlarini yaratadi', () => {
    const bytes = encodeMp3([tone, tone], 44100, 128).flatMap((c) => [...c])
    expect(bytes[0]).toBe(0xff)
    expect(bytes.length).toBeGreaterThan(10000)
  })
})
