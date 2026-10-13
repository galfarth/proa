import { lazy, Suspense } from 'react'
import { Loading } from '../../components/feedback/Loading'
const Chat = lazy(() => import('./ChatPage').then(module => ({ default: module.ChatPage })))
export function ChatPage() { return <Suspense fallback={<Loading title="Abrindo assistente" />}><Chat /></Suspense> }
