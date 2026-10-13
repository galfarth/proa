import { lazy, Suspense, useState } from 'react'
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
  if (!profile || profile.profile_type === 'ADMIN' || location.pathname.endsWith('/chat')) return null
  return <aside className="proa-chat-launcher" aria-label="Assistente PROA">
    {visited && <section id="proa-floating-chat" hidden={!opened} className="proa-chat-popup" aria-label="Conversa com PROA" onKeyDown={e=>{if(e.key==='Escape')setOpened(false)}}>
      <header><strong>Assistente PROA</strong><Button variant="outline" onClick={()=>setOpened(false)}>Minimizar</Button></header>
      <Suspense fallback={<Loading compact title="Abrindo assistente" />}><Chat /></Suspense>
    </section>}
    <Button aria-expanded={opened} aria-controls={visited ? 'proa-floating-chat' : undefined} onClick={()=>{setVisited(true);setOpened(!opened)}}>{opened ? 'Minimizar assistente' : 'Chatbot PROA'}</Button>
  </aside>
}
