import { useEffect, useRef, useState, type DragEvent } from 'react'
import { ClipCard, type Clip } from './components/ClipCard'
import { duration, formatTime, mergePcm, renderEdit, type Edit, type Pcm } from './lib/audio'
import { download, encode, type Format } from './lib/export'
import { decodeFile, play } from './lib/player'

const MERGED = 'merged'

const resultLength = (c: Clip) =>
  c.mode === 'keep' ? c.end - c.start : duration(c.pcm) - (c.end - c.start)

export default function App() {
  const [clips, setClips] = useState<Clip[]>([])
  const [crossfade, setCrossfade] = useState(0)
  const [format, setFormat] = useState<Format>('mp3')
  const [kbps, setKbps] = useState(192)
  const [loading, setLoading] = useState(0)
  const [status, setStatus] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const [playing, setPlaying] = useState<{ id: string; time: number } | null>(null)
  const stopRef = useRef<(() => void) | null>(null)

  const stop = () => {
    stopRef.current?.()
    stopRef.current = null
    setPlaying(null)
  }

  useEffect(() => () => stopRef.current?.(), [])

  // Fayl ro'yxat tashqarisiga tashlansa, brauzer uni ochib, ishni yo'qotmasin.
  useEffect(() => {
    const block = (e: Event) => e.preventDefault()
    window.addEventListener('dragover', block)
    window.addEventListener('drop', block)
    return () => {
      window.removeEventListener('dragover', block)
      window.removeEventListener('drop', block)
    }
  }, [])

  const addFiles = async (files: File[]) => {
    setErrors([])
    setLoading((n) => n + files.length)
    // Ketma-ket o'qiymiz: tartib saqlanadi va xotira birdan to'lib ketmaydi.
    for (const file of files) {
      try {
        const pcm = await decodeFile(file)
        const clip: Clip = {
          id: crypto.randomUUID(),
          name: file.name,
          pcm,
          start: 0,
          end: duration(pcm),
          mode: 'keep',
          fadeIn: 0,
          fadeOut: 0,
          gain: 1,
        }
        setClips((list) => [...list, clip])
      } catch {
        setErrors((list) => [...list, `"${file.name}" o'qilmadi — audio formati qo'llab-quvvatlanmaydi.`])
      } finally {
        setLoading((n) => n - 1)
      }
    }
  }

  const toggle = (id: string, render: () => Pcm) => {
    const wasPlaying = playing?.id === id
    stop()
    if (wasPlaying) return
    try {
      stopRef.current = play(
        render(),
        (time) => setPlaying({ id, time }),
        () => setPlaying(null),
      )
      setPlaying({ id, time: 0 })
    } catch (error) {
      setErrors([String(error)])
    }
  }

  const save = async (render: () => Pcm, name: string) => {
    setErrors([])
    setStatus('Tayyorlanmoqda…')
    try {
      // "Tayyorlanmoqda" yozuvi ekranga chiqib olsin.
      await new Promise((resolve) => setTimeout(resolve, 30))
      const blob = await encode(render(), format, kbps, (p) =>
        setStatus(`Kodlanmoqda… ${Math.round(p * 100)}%`),
      )
      download(blob, `${name}.${format}`)
    } catch (error) {
      setErrors([`Saqlab bo'lmadi: ${error instanceof Error ? error.message : error}`])
    } finally {
      setStatus('')
    }
  }

  const renderMerged = () =>
    mergePcm(
      clips.filter((c) => resultLength(c) >= 0.001).map((c) => renderEdit(c.pcm, c)),
      crossfade,
    )

  const update = (id: string, patch: Partial<Edit>) => {
    if (playing?.id === id || playing?.id === MERGED) stop()
    setClips((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }

  const move = (index: number, step: -1 | 1) => {
    stop()
    setClips((list) => {
      const next = [...list]
      ;[next[index], next[index + step]] = [next[index + step], next[index]]
      return next
    })
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    void addFiles([...e.dataTransfer.files])
  }

  const ready = clips.filter((c) => resultLength(c) >= 0.001)
  const approx = ready.reduce((sum, c, i) => {
    const overlap = i === 0 ? 0 : Math.min(crossfade, resultLength(c) / 2, resultLength(ready[i - 1]) / 2)
    return sum + resultLength(c) - overlap
  }, 0)

  return (
    <main>
      <h1>✂️ Audio Qaychi</h1>
      <p className="muted">
        Musiqani qirqing va birlashtiring. Fayllar hech qayerga yuklanmaydi — hammasi brauzeringizda bajariladi.
      </p>

      <label
        className={`drop${dragging ? ' active' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          type="file"
          accept="audio/*,video/mp4"
          multiple
          onChange={(e) => {
            void addFiles([...(e.target.files ?? [])])
            e.target.value = ''
          }}
        />
        <strong>{loading ? `O'qilmoqda… (${loading})` : 'Audio fayllarni tanlang yoki shu yerga tashlang'}</strong>
        <span className="muted">MP3, WAV, OGG, M4A, FLAC</span>
      </label>

      {errors.map((message) => (
        <p key={message} className="error" role="alert">{message}</p>
      ))}

      {clips.map((clip, index) => (
        <ClipCard
          key={clip.id}
          clip={clip}
          index={index}
          count={clips.length}
          playing={playing?.id === clip.id}
          playhead={playing?.id === clip.id ? playing.time : null}
          busy={status !== ''}
          onChange={(patch) => update(clip.id, patch)}
          onPlay={() => toggle(clip.id, () => renderEdit(clip.pcm, clip))}
          onSave={() =>
            void save(() => renderEdit(clip.pcm, clip), `${clip.name.replace(/\.[^.]+$/, '')}-qirqilgan`)
          }
          onDuplicate={() => {
            stop()
            setClips((list) => list.toSpliced(index + 1, 0, { ...clip, id: crypto.randomUUID() }))
          }}
          onMove={(step) => move(index, step)}
          onRemove={() => {
            stop()
            setClips((list) => list.filter((c) => c.id !== clip.id))
          }}
        />
      ))}

      {clips.length > 0 && (
        <section className="export">
          <div className="row">
            <label className="field">
              <span>Format</span>
              <select value={format} onChange={(e) => setFormat(e.target.value as Format)}>
                <option value="mp3">MP3</option>
                <option value="wav">WAV</option>
              </select>
            </label>
            {format === 'mp3' && (
              <label className="field">
                <span>Sifat</span>
                <select value={kbps} onChange={(e) => setKbps(Number(e.target.value))}>
                  {[128, 192, 256, 320].map((v) => (
                    <option key={v} value={v}>{v} kbps</option>
                  ))}
                </select>
              </label>
            )}
            <label className="field">
              <span>Silliq o'tish: {crossfade} s</span>
              <input
                type="range"
                min="0"
                max="10"
                step="0.5"
                value={crossfade}
                onChange={(e) => {
                  stop()
                  setCrossfade(Number(e.target.value))
                }}
              />
            </label>
          </div>
          <footer>
            <button onClick={() => toggle(MERGED, renderMerged)} disabled={!ready.length}>
              {playing?.id === MERGED ? '■ To\'xtatish' : '▶ Hammasini eshitish'}
            </button>
            <button
              className="primary"
              disabled={!ready.length || status !== '' || loading > 0}
              onClick={() => void save(renderMerged, 'birlashtirilgan')}
            >
              🔗 Birlashtirib saqlash
            </button>
            <span className="muted" role="status">
              {status || `Jami: ${formatTime(playing?.id === MERGED ? playing.time : 0)} / ${formatTime(approx)}`}
            </span>
          </footer>
        </section>
      )}
    </main>
  )
}
