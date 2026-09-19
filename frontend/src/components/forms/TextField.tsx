import type { InputHTMLAttributes, ReactNode } from 'react'
import './TextField.css'

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string
  label: string
  icon: string
  trailing?: ReactNode
}

export function TextField({ id, label, icon, trailing, className = '', ...props }: TextFieldProps) {
  return (
    <div className={`text-field ${className}`}>
      <label htmlFor={id}>{label}</label>
      <div className="text-field__control">
        <img className="text-field__icon" src={icon} width="22" height="22" alt="" />
        <input {...props} id={id} className={trailing ? 'text-field__input--with-action' : undefined} />
        {trailing}
      </div>
    </div>
  )
}
