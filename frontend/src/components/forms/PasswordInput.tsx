import { useState } from 'react'
import type { InputHTMLAttributes } from 'react'
import eyeIcon from '../../assets/auth/eye.svg'
import lockIcon from '../../assets/auth/lock.svg'
import { TextField } from './TextField'

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  id: string
  label: string
}

export function PasswordInput(props: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      icon={lockIcon}
      trailing={
        <button
          className="password-toggle"
          type="button"
          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
          aria-pressed={visible}
          aria-controls={props.id}
          onClick={() => setVisible(value => !value)}
        >
          <img src={eyeIcon} alt="" width="24" height="24" />
        </button>
      }
    />
  )
}
