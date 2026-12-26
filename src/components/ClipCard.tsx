import { duration, formatTime, parseTime, type CutMode, type Edit, type Pcm } from '../lib/audio'
import { NumberField } from './NumberField'
import { Waveform } from './Waveform'

export interface Clip extends Edit {
  id: string
  name: string
  pcm: Pcm
}

interface Props {
  clip: Clip
  index: number
  count: number
  playhead: number | null
  playing: boolean
  busy: boolean
  onChange: (patch: Partial<Edit>) => void
  onPlay: () => void
  onSave: () => void
  onDuplicate: () => void
  onMove: (step: -1 | 1) => void
  onRemove: () => void
}

const parseNumber = (max: number) => (text: string) => {
  const value = Number(text.trim().replace(',', '.'))
  return text.trim() !== '' && Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : null
}

export function ClipCard(props: Props) {
  const { clip, index, count, playhead, playing, busy, onChange } = props
  const total = duration(clip.pcm)
  const selected = clip.end - clip.start
  const result = clip.mode === 'keep' ? selected : total - selected
  const empty = result < 0.001

  return (
    <article className="card">
      <header>
        <span className="number">{index + 1}</span>
        <h2 title={clip.name}>{clip.name}</h2>
        <button onClick={() => props.onMove(-1)} disabled={index === 0} aria-label="Yuqoriga">↑</button>
        <button onClick={() => props.onMove(1)} disabled={index === count - 1} aria-label="Pastga">↓</button>
        <button onClick={props.onDuplicate}>Nusxa</button>
        <button onClick={props.onRemove} aria-label="O'chirish">✕</button>
      </header>

      <Waveform
        pcm={clip.pcm}
        start={clip.start}
        end={clip.end}
        mode={clip.mode}
        playhead={playhead}
        onChange={(start, end) => onChange({ start, end })}
      />

      <div className="row">
        <NumberField
          label="Boshi"
          value={clip.start}
          format={formatTime}
          parse={parseTime}
          onChange={(v) => onChange({ start: Math.min(v, clip.end) })}
        />
        <NumberField
          label="Oxiri"
          value={clip.end}
          format={formatTime}
          parse={parseTime}
          onChange={(v) => onChange({ end: Math.min(total, Math.max(v, clip.start)) })}
        />
        <label className="field">
          <span>Amal</span>
          <select value={clip.mode} onChange={(e) => onChange({ mode: e.target.value as CutMode })}>
            <option value="keep">Tanlanganni qoldirish</option>
            <option value="remove">Tanlanganni o'chirish</option>
          </select>
        </label>
        <NumberField
          label="Kirish (s)"
          value={clip.fadeIn}
          format={String}
          parse={parseNumber(30)}
          onChange={(fadeIn) => onChange({ fadeIn })}
        />
        <NumberField
          label="Chiqish (s)"
          value={clip.fadeOut}
          format={String}
          parse={parseNumber(30)}
          onChange={(fadeOut) => onChange({ fadeOut })}
        />
        <label className="field">
          <span>Balandlik {Math.round(clip.gain * 100)}%</span>
          <input
            type="range"
            min="0"
            max="2"
            step="0.05"
            value={clip.gain}
            onChange={(e) => onChange({ gain: Number(e.target.value) })}
          />
        </label>
      </div>

      <footer>
        <button onClick={props.onPlay} disabled={empty}>{playing ? '■ To\'xtatish' : '▶ Eshitish'}</button>
        <button onClick={props.onSave} disabled={empty || busy}>⬇ Shu parchani saqlash</button>
        <span className="muted">Natija: {formatTime(result)}</span>
      </footer>
    </article>
  )
}
