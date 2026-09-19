import { useState } from 'react'
import eyeIcon from '../../assets/auth/eye.svg'
import lockIcon from '../../assets/auth/lock.svg'
import { TextField } from './TextField'
import type { TextFieldProps } from './TextField'

type PasswordInputProps = Omit<TextFieldProps, 'type' | 'trailing'> & {
  showToggle?: boolean
  showIcon?: boolean
}

export function PasswordInput({ showToggle = true, showIcon = true, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      icon={showIcon ? lockIcon : undefined}
      trailing={
        showToggle && <button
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
