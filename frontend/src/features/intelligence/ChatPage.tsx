import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/hooks/useAuth'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/feedback/Loading'
import { useOrganization } from '../organization/useOrganization'
import { request, errorMessage } from '../quotation/api'
import { invoiceStatuses } from '../invoices/types'
import { contractStatuses } from '../contracts/types'
import { issueStatuses } from '../issues/types'
import { labels } from '../quotation/format'
import { Field, Heading } from '../quotation/ui'
import './intelligence.css'
type Reply = { interpreted_query?: string; ai_interpreted?: boolean; intent: string; answer: string; items: Record<string, string | number>[]; links: { label: string; to: string }[]; examples: string[] }
export function ChatPage() {
  const org = useOrganization()
  return <ChatSession key={org.scopeKey} company={org.activeCompany?.id} branch={org.activeBranch?.id} />
}
function ChatSession({ company, branch }: { company?: string; branch?: string }) {
  const [message, setMessage] = useState(''), [history, setHistory] = useState<{ question: string; reply: Reply }[]>([])
  const { profile } = useAuth()
  const [useAi, setUseAi] = useState(false)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  async function send() {
    if (busy || !message.trim()) return
    const pending = new AbortController(); controller.current = pending
    setBusy(true); setError('')
    try { const reply = await request<Reply>('/chat/messages', { message, company_id: company, branch_id: branch, use_ai: useAi }, 'POST', pending.signal); if (!pending.signal.aborted) { setHistory(h => [...h.slice(-29), { question: message, reply }]); setMessage(''); setUseAi(false) } }
    catch (e) { if (!pending.signal.aborted) setError(errorMessage(e)) }
    finally { if (!pending.signal.aborted) setBusy(false) }
  }
  const examples = profile?.profile_type === 'CARRIER' ? ['Resumo da operação', 'Minhas propostas', 'Quais contratos estão ativos?', 'Tenho faturas com divergência?', 'Quais pendências críticas estão abertas?'] : ['Resumo da operação', 'Quantas demandas estão abertas?', 'Quantas ofertas recebemos?', 'Quais Bids vencem esta semana?', 'Quais contratos estão ativos?', 'Tenho faturas com divergência?', 'Quais pendências críticas estão abertas?', 'Qual o Piso ANTT desta operação?']
  return <section className="quote-page"><Heading title="Chatbot PROA" subtitle="Consulte os dados autorizados da empresa e filial ativas."><Button variant="outline" disabled={busy} onClick={() => setHistory([])}>Limpar conversa</Button></Heading><div className="intelligence-grid"><section className="quote-panel"><h2>Conversa</h2><div className="proa-chat-history" role="log" aria-live="polite">{!history.length && <p>Como posso ajudar? Pergunte sobre demandas, Bids, propostas, contratos, CT-es, faturas, auditorias, pendências ou indicadores. Se faltar um filtro, o PROA pedirá esclarecimento.</p>}{history.map((entry, index) => <article key={index}><strong>Você</strong><p>{entry.question}</p><strong>{entry.reply.intent === 'AI_GUIDANCE' ? 'Orientação geral da IA' : 'PROA — dados da operação'}</strong><p>{entry.reply.answer}</p>{entry.reply.ai_interpreted && <small className="quote-caption">Pergunta interpretada pelo Groq; dados consultados pelo PROA.</small>}{entry.reply.interpreted_query && <small className="quote-caption">Consulta autorizada: {entry.reply.interpreted_query}</small>}<ReplyItems reply={entry.reply} />{entry.reply.links.map(link => <Link key={link.to} to={link.to}>{link.label}</Link>)}{entry.reply.examples.length > 0 && <p>Exemplos: {entry.reply.examples.slice(0, 3).join(' • ')}</p>}</article>)}</div>{busy && <Loading title="Consultando sua operação" compact />}{error && <p role="alert">{error}</p>}<form onSubmit={e => { e.preventDefault(); void send() }}><Field label="Sua mensagem"><textarea required maxLength={1500} value={message} onChange={e => setMessage(e.target.value)} disabled={busy} /></Field><label className="proa-chat-consent"><input type="checkbox" checked={useAi} disabled={busy} onChange={e=>setUseAi(e.target.checked)} />Permitir que o Groq interprete esta mensagem. O PROA buscará os dados autorizados; os registros não são enviados à IA.</label><p className="quote-caption">A autorização vale só para esta mensagem. Perguntas que o PROA já reconhece podem ser respondidas diretamente pela API.</p><div className="quote-actions"><Button type="submit" disabled={busy || !company || !branch || !message.trim()}>Enviar consulta</Button></div></form></section><aside className="quote-panel"><h2>Consultas rápidas</h2>{examples.map(example => <Button key={example} variant="outline" disabled={busy} onClick={() => setMessage(example)}>{example}</Button>)}<h3>Fontes e limites</h3><p>Consultas operacionais são executadas pelo PROA no banco, com o perfil e a empresa/filial ativos. Quando o Groq é autorizado, recebe somente a pergunta para identificar uma consulta permitida; os registros retornados pelo banco não são enviados à IA. Orientações gerais podem não refletir dados atuais. O chatbot não executa alterações ou aprovações e informa quando não consegue responder com segurança.</p><p>O histórico existe apenas nesta sessão; trocar empresa ou filial limpa a conversa.</p></aside></div></section>
}

function ReplyItems({ reply }: { reply: Reply }) {
  const fields: Record<string, string> = {
    code: 'Código', contract_number: 'Contrato', invoice_number: 'Fatura', number: 'Documento',
    status: 'Situação', title: 'Pendência', deadline: 'Prazo', carrier_name: 'Transportadora',
    proposal_count: 'Propostas', contract_count: 'Contratos', explanation: 'Histórico',
  }
  const statuses = reply.intent === 'INVOICE_STATUS' ? invoiceStatuses : reply.intent === 'CONTRACT_STATUS' ? contractStatuses : reply.intent === 'ISSUE_STATUS' ? issueStatuses : labels
  return <>{reply.items.map((row, index) => {
    if (reply.intent === 'DASHBOARD_SUMMARY') return <p key={index} className="quote-info"><strong>{row.metric}</strong>{row.value}</p>
    return <p key={index} className="quote-info">{Object.entries(row).filter(([key]) => key !== 'id').map(([key, value]) => `${fields[key] ?? key}: ${key === 'status' ? statuses[String(value)] ?? value : value}`).join(' • ')}</p>
  })}</>
}
