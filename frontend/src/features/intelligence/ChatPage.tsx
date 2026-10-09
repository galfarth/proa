import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/feedback/Loading'
import { useOrganization } from '../organization/useOrganization'
import { request, errorMessage } from '../quotation/api'
import { labels } from '../quotation/format'
import { Field, Heading } from '../quotation/ui'
import './intelligence.css'
type Reply = { intent: string; answer: string; items: Record<string, string | number>[]; links: { label: string; to: string }[]; examples: string[] }
export function ChatPage() {
  const org = useOrganization()
  return <ChatSession key={org.scopeKey} company={org.activeCompany?.id} branch={org.activeBranch?.id} />
}
function ChatSession({ company, branch }: { company?: string; branch?: string }) {
  const [message, setMessage] = useState(''), [history, setHistory] = useState<{ question: string; reply: Reply }[]>([])
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  async function send() {
    if (busy || !message.trim()) return
    const pending = new AbortController(); controller.current = pending
    setBusy(true); setError('')
    try { const reply = await request<Reply>('/chat/messages', { message, company_id: company, branch_id: branch }, 'POST', pending.signal); if (!pending.signal.aborted) { setHistory(h => [...h, { question: message, reply }]); setMessage('') } }
    catch (e) { if (!pending.signal.aborted) setError(errorMessage(e)) }
    finally { if (!pending.signal.aborted) setBusy(false) }
  }
  const examples = ['Resumo da operação', 'Quais Bids vencem esta semana?', 'Quais contratos estão ativos?', 'Tenho faturas com divergência?', 'Quais pendências críticas estão abertas?', 'Qual o Piso ANTT desta operação?']
  return <section className="quote-page"><Heading title="Chatbot PROA" subtitle="Consulte os dados autorizados da empresa e filial ativas."><Button variant="outline" disabled={busy} onClick={() => setHistory([])}>Limpar conversa</Button></Heading><div className="intelligence-grid"><section className="quote-panel"><h2>Conversa</h2><div className="proa-chat-history" role="log" aria-live="polite">{!history.length && <p>Como posso ajudar? Escolha um exemplo ou escreva sua consulta.</p>}{history.map((entry, index) => <article key={index}><strong>Você</strong><p>{entry.question}</p><strong>PROA</strong><p>{entry.reply.answer}</p>{entry.reply.items.map((row, i) => <p key={i} className="quote-info">{Object.entries(row).filter(([key]) => key !== 'id').map(([key, value]) => `${({ code: 'Código', contract_number: 'Contrato', invoice_number: 'Fatura', number: 'Documento', status: 'Situação', title: 'Pendência', deadline: 'Prazo', carrier_name: 'Transportadora', proposal_count: 'Propostas', contract_count: 'Contratos', explanation: 'Histórico' } as Record<string, string>)[key] ?? key}: ${key === 'status' ? labels[String(value)] ?? value : value}`).join(' • ')}</p>)}{entry.reply.links.map(link => <Link key={link.to} to={link.to}>{link.label}</Link>)}{entry.reply.examples.length > 0 && <p>Exemplos: {entry.reply.examples.slice(0, 3).join(' • ')}</p>}</article>)}</div>{busy && <Loading title="Consultando sua operação" compact />}{error && <p role="alert">{error}</p>}<form onSubmit={e => { e.preventDefault(); void send() }}><Field label="Sua mensagem"><textarea required maxLength={1500} value={message} onChange={e => setMessage(e.target.value)} disabled={busy} /></Field><div className="quote-actions"><Button type="submit" disabled={busy || !company || !branch || !message.trim()}>Enviar consulta</Button></div></form></section><aside className="quote-panel"><h2>Consultas rápidas</h2>{examples.map(example => <Button key={example} variant="outline" disabled={busy} onClick={() => setMessage(example)}>{example}</Button>)}<h3>Fontes e limites</h3><p>Respostas calculadas pelos serviços do PROA no contexto autorizado. Nenhum SQL livre ou resposta inventada.</p><p>Histórico apenas desta sessão; trocar empresa ou filial limpa a conversa.</p></aside></div></section>
}
