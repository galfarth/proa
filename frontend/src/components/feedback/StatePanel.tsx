import successIcon from '../../assets/auth/flow/success.svg'
import { Loading } from './Loading'
import './StatePanel.css'

type StatePanelProps = { type: 'success' | 'loading'; title: string; message: string }

export function StatePanel({ type, title, message }: StatePanelProps) {
  if (type === 'loading') return <Loading title={title} message={message} />
  return <section className={`state-panel state-panel--${type}`} role="status" aria-live="polite" >
    <div className="state-panel__icon"><img src={successIcon} alt="" width="24" height="24" /></div>
    <h2>{title}</h2>
    <p>{message}</p>
  </section>
}
