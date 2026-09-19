import type { InputHTMLAttributes, ReactNode } from 'react'
import './TextField.css'

export type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string
  label: string
  icon?: string
  trailing?: ReactNode
  helper?: string
  error?: string
}

export function TextField({ id, label, icon, trailing, helper, error, className = '', ...props }: TextFieldProps) {
  const description = [props['aria-describedby'], helper && `${id}-helper`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div className={`text-field ${className}`}>
      <label htmlFor={id}>{label}</label>
      <div className="text-field__control">
        {icon && <img className="text-field__icon" src={icon} width="22" height="22" alt="" />}
        <input {...props} id={id} aria-describedby={description} aria-invalid={error ? true : props['aria-invalid']} className={trailing ? 'text-field__input--with-action' : undefined} />
        {trailing}
      </div>
      {helper && <p id={`${id}-helper`} className="text-field__helper">{helper}</p>}
      {error && <p id={`${id}-error`} className="text-field__error" role="alert">{error}</p>}
    </div>
  )
}
