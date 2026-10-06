import { useState } from 'react'
import { MaterialField } from './MaterialField'
import { money } from '../../features/quotation/format'

/** Decimal string contract: presentation formatting never changes the API precision. */
export function CurrencyField({ label, value, onChange, required, disabled, error }: { label: string; value: string; onChange: (value: string) => void; required?: boolean; disabled?: boolean; error?: string }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  return <MaterialField label={label} error={error}><input aria-label={label} inputMode="decimal" required={required} disabled={disabled} value={editing ? draft : value ? money(value) : ''} onFocus={() => { setDraft(value.replace('.', ',')); setEditing(true) }} onBlur={() => setEditing(false)} onChange={e => {
    const text = e.target.value.replace(/R\$\s*/g, '').replace(/\s/g, '')
    if (!/^[\d.,]*$/.test(text)) return
    setDraft(text)
    const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text
    if (/^\d*(\.\d{0,2})?$/.test(normalized)) { e.target.setCustomValidity(''); onChange(normalized) }
    else e.target.setCustomValidity('Informe um valor com até duas casas decimais.')
  }} /></MaterialField>
}
