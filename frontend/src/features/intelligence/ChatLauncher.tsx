import { lazy, Suspense, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { useAuth } from '../auth/hooks/useAuth'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/feedback/Loading'
import './chat-launcher.css'

const Chat = lazy(() => import('./ChatPage').then(module => ({ default: module.ChatPage })))
export function ChatLauncher() {
  const { profile } = useAuth()
  const location = useLocation()
  const [opened, setOpened] = useState(false)
  const [visited, setVisited] = useState(false)
  const launcher = useRef<HTMLElement>(null)
  function close() { setOpened(false); launcher.current?.querySelector<HTMLButtonElement>('[aria-controls]')?.focus() }
  if (!profile || profile.profile_type === 'ADMIN' || location.pathname.endsWith('/chat')) return null
  return <aside ref={launcher} className="proa-chat-launcher" aria-label="Assistente PROA">
    {visited && <section id="proa-floating-chat" hidden={!opened} className="proa-chat-popup" aria-label="Conversa com PROA" onKeyDown={e=>{if(e.key==='Escape')close()}}>
      <header><strong>Assistente PROA</strong><Button variant="outline" onClick={close}>Minimizar</Button></header>
      <Suspense fallback={<Loading compact title="Abrindo assistente" />}><Chat /></Suspense>
    </section>}
    <Button aria-label={opened ? 'Minimizar assistente PROA' : 'Abrir assistente PROA'} aria-expanded={opened} aria-controls={visited ? 'proa-floating-chat' : undefined} onClick={()=>{setVisited(true);setOpened(!opened)}}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16v11H9l-5 4V5Z"/><path d="M8 10h8M8 13h5"/></svg><span>{opened ? 'Minimizar' : 'Assistente PROA'}</span></Button>
  </aside>
}
