import { Children, cloneElement, isValidElement, useId, useState, type ReactNode } from 'react'
import './MaterialField.css'

type Props = { label: ReactNode; children: ReactNode; className?: string; helper?: string; error?: string; htmlFor?: string }
/** Outlined field with an always-floating label, including native date/select controls. */
export function MaterialField({ label, children, className = '', helper, error, htmlFor }: Props) {
  const id = useId()
  const [validation, setValidation] = useState('')
  const message = error || validation
  type ChildProps = { children?: ReactNode; id?: string; 'aria-describedby'?: string; 'aria-label'?: string; 'aria-labelledby'?: string; 'aria-invalid'?: boolean; 'aria-errormessage'?: string }
  function describe(nodes: ReactNode): ReactNode {
    return Children.map(nodes, child => {
      if (!isValidElement<ChildProps>(child) || typeof child.type !== 'string') return child
      if (['input','select','textarea'].includes(child.type)) return cloneElement(child, {
        'aria-labelledby': child.props['aria-label'] ? undefined : `${id}-label`,
        'aria-describedby': [child.props['aria-describedby'], helper && `${id}-helper`].filter(Boolean).join(' ') || undefined,
        'aria-invalid': message ? true : child.props['aria-invalid'],
        'aria-errormessage': message ? `${id}-error` : undefined,
      })
      return child.props.children ? cloneElement(child, {}, describe(child.props.children)) : child
    })
  }
  return <label htmlFor={htmlFor} className={`material-field ${className}`} data-error={!!message} data-required-mark={typeof label === 'string' && !label.includes('*') ? 'auto' : 'existing'} onInvalidCapture={event => {
    const input = event.target; if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement || input instanceof HTMLTextAreaElement)) return
    input.setAttribute('aria-invalid', 'true')
    input.setAttribute('aria-errormessage', `${id}-error`)
    setValidation(input.validity.rangeUnderflow ? `Informe um valor maior ou igual a ${input instanceof HTMLInputElement ? input.min : ""}.` : input.validity.valueMissing ? 'Preencha este campo.' : input.validationMessage)
  }} onChangeCapture={event => { const input = event.target; if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement || input instanceof HTMLTextAreaElement)) return; input.removeAttribute('aria-invalid'); input.removeAttribute('aria-errormessage'); setValidation('') }}>
    <span id={`${id}-label`} className="material-field__label">{label}</span>{describe(children)}
    {helper && <small id={`${id}-helper`} className="material-field__helper">{helper}</small>}
    {message && <small id={`${id}-error`} className="material-field__error" role="alert">{message}</small>}
  </label>
}
