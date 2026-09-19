import { useRef } from 'react'
import type { ClipboardEvent, KeyboardEvent } from 'react'

type CodeInputProps = {
  digits: string[]
  onChange: (digits: string[]) => void
  error?: string
}

export function CodeInput({ digits, onChange, error }: CodeInputProps) {
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  function focus(index: number) {
    inputs.current[Math.max(0, Math.min(index, 5))]?.focus()
  }
  function update(value: string, index: number) {
    const numbers = value.replace(/\D/g, '').slice(0, 6)
    const next = [...digits]
    if (!numbers) { next[index] = ''; onChange(next); return }
    const start = numbers.length === 6 ? 0 : index
    for (let i = 0; i < numbers.length && start + i < 6; i++) next[start + i] = numbers[i]
    onChange(next)
    focus(Math.min(start + numbers.length, 5))
  }
  function paste(event: ClipboardEvent<HTMLInputElement>, index: number) {
    event.preventDefault()
    update(event.clipboardData.getData('text'), index)
  }
  function keyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.key === 'Backspace') {
      event.preventDefault()
      const target = digits[index] ? index : Math.max(0, index - 1)
      onChange(digits.map((digit, i) => i === target ? '' : digit))
      focus(target)
    } else if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      focus(event.key === 'Home' ? 0 : event.key === 'End' ? 5 : index + (event.key === 'ArrowLeft' ? -1 : 1))
    }
  }
  return <fieldset className="code-input" aria-describedby={error ? 'code-error' : undefined}>
    <legend>Código de validação *</legend>
    <div className="code-input__digits">
      {digits.map((digit, index) => <input
        key={index} ref={element => { inputs.current[index] = element }}
        aria-label={`Dígito ${index + 1} de 6`} aria-invalid={Boolean(error)} aria-describedby={error ? 'code-error' : undefined}
        type="text" inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'}
        maxLength={6} value={digit} onChange={event => update(event.target.value, index)}
        onPaste={event => paste(event, index)} onKeyDown={event => keyDown(event, index)}
        onFocus={event => event.target.select()}
      />)}
    </div>
    {error && <p className="auth-flow__error" id="code-error" role="alert">{error}</p>}
  </fieldset>
}
