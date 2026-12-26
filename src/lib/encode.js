import { Mp3Encoder } from '@breezystack/lamejs'

/** @param {Float32Array} data */
function toInt16(data) {
  const out = new Int16Array(data.length)
  for (let i = 0; i < data.length; i++) {
    const v = Math.max(-1, Math.min(1, data[i]))
    out[i] = v < 0 ? v * 0x8000 : v * 0x7fff
  }
  return out
}

/**
 * 16-bitli PCM WAV fayl.
 * @param {Float32Array[]} channels
 * @param {number} sampleRate
 * @returns {Uint8Array<ArrayBuffer>}
 */
export function encodeWav(channels, sampleRate) {
  const count = channels.length
  const length = channels[0].length
  const dataSize = length * count * 2
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)
  const text = (offset, value) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i))
  }

  text(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, count, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * count * 2, true)
  view.setUint16(32, count * 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, dataSize, true)

  const ints = channels.map(toInt16)
  let offset = 44
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < count; c++) {
      view.setInt16(offset, ints[c][i], true)
      offset += 2
    }
  }
  return new Uint8Array(buffer)
}

/**
 * @param {Float32Array[]} channels 1 yoki 2 kanal
 * @param {number} sampleRate
 * @param {number} kbps
 * @param {(progress: number) => void} [onProgress]
 * @returns {Uint8Array<ArrayBuffer>[]}
 */
export function encodeMp3(channels, sampleRate, kbps, onProgress) {
  const encoder = new Mp3Encoder(channels.length, sampleRate, kbps)
  const left = toInt16(channels[0])
  const right = channels.length > 1 ? toInt16(channels[1]) : undefined
  /** @type {Uint8Array<ArrayBuffer>[]} */
  const chunks = []
  const push = (data) => {
    if (data.length) chunks.push(new Uint8Array(data))
  }

  const block = 1152
  for (let i = 0; i < left.length; i += block) {
    push(encoder.encodeBuffer(left.subarray(i, i + block), right?.subarray(i, i + block)))
    if (onProgress && (i / block) % 200 === 0) onProgress(i / left.length)
  }
  push(encoder.flush())
  return chunks
}
