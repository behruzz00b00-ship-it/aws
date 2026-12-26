import { useState } from 'react'

interface Props {
  label: string
  value: number
  format: (value: number) => string
  parse: (text: string) => number | null
  onChange: (value: number) => void
}

/** Yozish paytida matnni o'zgartirmaydi; Enter yoki fokus ketganda qabul qiladi. */
export function NumberField({ label, value, format, parse, onChange }: Props) {
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    if (draft === null) return
    const next = parse(draft)
    if (next !== null) onChange(next)
    setDraft(null)
  }

  return (
    <label className="field">
      <span>{label}</span>
      <input
        value={draft ?? format(value)}
        inputMode="decimal"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') setDraft(null)
        }}
      />
    </label>
  )
}
