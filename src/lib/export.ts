import type { Pcm } from './audio'

export type Format = 'mp3' | 'wav'

/** pcm massivlari workerga ko'chiriladi, shuning uchun bu yerga faqat nusxa bering. */
export function encode(
  pcm: Pcm,
  format: Format,
  kbps: number,
  onProgress: (progress: number) => void,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/encoder.worker.js', import.meta.url), {
      type: 'module',
    })
    const finish = () => worker.terminate()
    worker.onmessage = ({ data }) => {
      if (data.progress !== undefined) return onProgress(data.progress)
      finish()
      if (data.blob) resolve(data.blob)
      else reject(new Error(data.error))
    }
    worker.onerror = (event) => {
      finish()
      reject(new Error(event.message || 'Kodlashda xatolik'))
    }
    worker.postMessage(
      { channels: pcm.channels, sampleRate: pcm.sampleRate, format, kbps },
      pcm.channels.map((c) => c.buffer),
    )
  })
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
