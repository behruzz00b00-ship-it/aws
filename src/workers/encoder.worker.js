import { encodeMp3, encodeWav } from '../lib/encode.js'

// Kodlash alohida oqimda bajariladi, shunda interfeys qotib qolmaydi.
self.onmessage = (event) => {
  const { channels, sampleRate, format, kbps } = event.data
  try {
    const parts =
      format === 'mp3'
        ? encodeMp3(channels, sampleRate, kbps, (progress) => self.postMessage({ progress }))
        : [encodeWav(channels, sampleRate)]
    const type = format === 'mp3' ? 'audio/mpeg' : 'audio/wav'
    self.postMessage({ blob: new Blob(parts, { type }) })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
