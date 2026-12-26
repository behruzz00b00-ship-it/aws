import { toMaxStereo, type Pcm } from './audio'

let context: AudioContext | null = null

/** Bitta umumiy kontekst: hamma fayl 44.1 kHz ga keltiriladi (MP3 uchun ham mos). */
function getContext() {
  context ??= new AudioContext({ sampleRate: 44100 })
  return context
}

export async function decodeFile(file: File): Promise<Pcm> {
  const buffer = await getContext().decodeAudioData(await file.arrayBuffer())
  return toMaxStereo({
    sampleRate: buffer.sampleRate,
    channels: Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)),
  })
}

/** Ijroni boshlaydi va to'xtatish funksiyasini qaytaradi. */
export function play(pcm: Pcm, onTime: (seconds: number) => void, onEnd: () => void) {
  const ctx = getContext()
  void ctx.resume()
  const length = pcm.channels[0].length
  const buffer = ctx.createBuffer(pcm.channels.length, length, pcm.sampleRate)
  pcm.channels.forEach((data, i) => buffer.getChannelData(i).set(data))

  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(ctx.destination)
  const startedAt = ctx.currentTime
  source.start()

  let frame = requestAnimationFrame(function tick() {
    onTime(Math.min(ctx.currentTime - startedAt, buffer.duration))
    frame = requestAnimationFrame(tick)
  })

  const stop = () => {
    cancelAnimationFrame(frame)
    source.onended = null
    source.stop()
    source.disconnect()
  }
  source.onended = () => {
    cancelAnimationFrame(frame)
    onEnd()
  }
  return stop
}
