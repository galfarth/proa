import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useAuth } from '../auth/hooks/useAuth'
import { Link } from 'react-router'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/feedback/Loading'
import { useOrganization } from '../organization/useOrganization'
import { request, errorMessage } from '../quotation/api'
import { invoiceStatuses } from '../invoices/types'
import { contractStatuses } from '../contracts/types'
import { issueStatuses } from '../issues/types'
import { labels } from '../quotation/format'
import { Heading } from '../quotation/ui'
import './intelligence.css'
import './chat.css'

type Reply = { plan?: Record<string, unknown>;  interpreted_query?: string; ai_interpreted?: boolean; intent: string; answer: string; items: Record<string, string | number>[]; links: { label: string; to: string }[]; examples: string[] }
type Entry = { question: string; reply: Reply; usedAi: boolean }

const shipperExamples = ['Resumo da operação', 'Quantos contratos abrimos hoje?', 'Quais faturas vencem esta semana?', 'Qual o frete estimado para Santos?', 'Qual transportadora tem mais contratos?', 'Qual o valor das faturas em aberto?', 'Qual a proposta mais barata deste mês?', 'Quais pendências críticas estão abertas?']
const carrierExamples = ['Resumo da operação', 'Quais oportunidades encerram esta semana?', 'Quantas propostas enviei este mês?', 'Qual o valor das faturas em aberto?', 'Tenho faturas com divergência?', 'Quais pendências estão abertas?']
// Usage questions answered by the AI from product knowledge only; clicking one is the consent.
const shipperAiExamples = ['Como abro uma demanda e publico o Bid?', 'Qual a diferença entre piso ANTT e frete de mercado?', 'Como funciona a auditoria de uma fatura?']
const carrierAiExamples = ['Como envio uma proposta?', 'Como importo o XML de um CT-e?', 'Como monto uma fatura para o embarcador?']

export function ChatPage() {
  const org = useOrganization()
  return <ChatSession key={org.scopeKey} company={org.activeCompany?.id} branch={org.activeBranch?.id} />
}

function ChatSession({ company, branch }: { company?: string; branch?: string }) {
  const [message, setMessage] = useState(''), [history, setHistory] = useState<Entry[]>([])
  const { profile } = useAuth()
  const [useAi, setUseAi] = useState(false)
  const [busy, setBusy] = useState(false), [asking, setAsking] = useState(false), [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' }) }, [history.length, busy])
  const ready = !!company && !!branch

  // AI consent is explicit and per message: the checkbox or the retry button.
  async function send(text = message, ai = useAi) {
    const question = text.trim()
    if (busy || !question || !ready) return
    const pending = new AbortController(); controller.current = pending
    setBusy(true); setAsking(ai); setError('')
    try {
      const reply = await request<Reply>('/chat/messages', { message: question, company_id: company, branch_id: branch, use_ai: ai, context: history.at(-1)?.reply.plan }, 'POST', pending.signal)
      if (!pending.signal.aborted) { setHistory(h => [...h.slice(-29), { question, reply, usedAi: ai }]); setMessage(''); setUseAi(false) }
    } catch (e) { if (!pending.signal.aborted) setError(errorMessage(e)) }
    finally { if (!pending.signal.aborted) setBusy(false) }
  }
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send() }
  }
  const carrier = profile?.profile_type === 'CARRIER'
  const examples = carrier ? carrierExamples : shipperExamples
  const aiExamples = carrier ? carrierAiExamples : shipperAiExamples

  return <section className="quote-page proa-chat-page">
    <Heading title="Chatbot PROA" subtitle="Consulte os dados autorizados da empresa e filial ativas.">
      <Button variant="outline" disabled={busy || !history.length} onClick={() => setHistory([])}>Limpar conversa</Button>
    </Heading>
    <div className="proa-chat-layout">
      <section className="quote-panel proa-chat-panel" aria-labelledby="proa-chat-title">
        <h2 id="proa-chat-title">Conversa</h2>
        <div ref={log} className="proa-chat-history" role="log" aria-live="polite">
          {!history.length && <div className="proa-chat-welcome">
            <p><strong>Como posso ajudar?</strong> Pergunte com suas palavras, citando período, situação, empresa ou cidade. Depois continue: “e ontem?”, “quais são?”.</p>
            <div className="proa-chat-chips" aria-label="Sugestões">{examples.slice(0, 4).map(example => <button key={example} type="button" disabled={busy || !ready} onClick={() => void send(example, false)}>{example}</button>)}</div>
            <p><strong>Dúvidas de uso?</strong> A IA explica onde clicar e como fazer, sem acessar seus registros.</p>
            <div className="proa-chat-chips proa-chat-chips--ai" aria-label="Perguntar à IA">{aiExamples.map(example => <button key={example} type="button" disabled={busy || !ready} onClick={() => void send(example, true)}><span aria-hidden="true">✦ </span>{example}</button>)}</div>
          </div>}
          {history.map((entry, index) => <article key={index} className="proa-chat-turn">
            <div className="proa-chat-bubble proa-chat-bubble--user"><span className="sr-only">Você: </span>{entry.question}</div>
            <div className="proa-chat-bubble proa-chat-bubble--bot">
              <strong className={`proa-chat-author${entry.reply.intent === 'AI_GUIDANCE' ? ' proa-chat-author--ai' : ''}`}>{entry.reply.intent === 'AI_GUIDANCE' ? '✦ Orientação da IA (Groq)' : 'PROA — dados da operação'}</strong>
              <p className="proa-chat-answer">{entry.reply.answer}</p>
              {entry.reply.intent === 'AI_GUIDANCE' && <small className="proa-chat-meta">Orientação geral sobre o uso do PROA; não consulta seus registros. Confira na tela indicada.</small>}
              <ReplyItems reply={entry.reply} />
              {(entry.reply.ai_interpreted || entry.reply.interpreted_query) && <small className="proa-chat-meta">{entry.reply.ai_interpreted ? 'Pergunta interpretada pelo Groq; dados consultados pelo PROA. ' : ''}{entry.reply.interpreted_query && `Consulta autorizada: ${entry.reply.interpreted_query}`}</small>}
              {(entry.reply.links.length > 0 || (entry.reply.intent === 'UNKNOWN' && !entry.usedAi)) && <div className="proa-chat-actions">
                {entry.reply.links.map(link => <Link key={link.to} className="button button--outline" to={link.to}>{link.label}</Link>)}
                {entry.reply.intent === 'UNKNOWN' && !entry.usedAi && <Button variant="outline" disabled={busy || !ready} onClick={() => void send(entry.question, true)}>Tentar novamente com IA</Button>}
              </div>}
              {entry.reply.examples.length > 0 && <div className="proa-chat-chips" aria-label="Perguntas sugeridas">{entry.reply.examples.slice(0, 3).map(example => <button key={example} type="button" disabled={busy || !ready} onClick={() => void send(example, false)}>{example}</button>)}</div>}
            </div>
          </article>)}
          {busy && <Loading title={asking ? 'A IA está preparando a orientação' : 'Consultando sua operação'} compact />}
        </div>
        {error && <p role="alert" className="intel-alert">{error}</p>}
        {!ready && <p className="quote-caption" role="status">Selecione uma empresa e uma filial na barra superior para conversar.</p>}
        <form className="proa-chat-form" onSubmit={e => { e.preventDefault(); void send() }}>
          <label className="proa-chat-input">
            <span className="sr-only">Sua mensagem</span>
            <textarea required rows={2} maxLength={1500} value={message} placeholder={useAi ? 'Pergunte como fazer algo no PROA… (Enter envia)' : 'Escreva sua pergunta… (Enter envia, Shift+Enter quebra linha)'} onChange={e => setMessage(e.target.value)} onKeyDown={onKeyDown} readOnly={busy} aria-busy={busy} />
          </label>
          <Button type="submit" disabled={busy || !ready || !message.trim()}>{useAi ? 'Perguntar à IA' : 'Enviar consulta'}</Button>
          <label className={`proa-chat-consent${useAi ? ' is-on' : ''}`}><input type="checkbox" checked={useAi} disabled={busy} onChange={e => setUseAi(e.target.checked)} /><span><strong>✦ Usar Groq nesta mensagem</strong> Entende perguntas livres e explica como usar o PROA. Só o texto da pergunta é enviado; seus registros ficam no PROA.</span></label>
        </form>
      </section>
      <aside className="quote-panel proa-chat-side">
        <h2>Consultas rápidas</h2>
        <div className="proa-chat-quick">{examples.map(example => <Button key={example} variant="outline" disabled={busy || !ready} onClick={() => void send(example, false)}>{example}</Button>)}</div>
        <h2 className="proa-chat-side-title">Dúvidas de uso <small>com IA</small></h2>
        <div className="proa-chat-chips proa-chat-chips--ai" aria-label="Dúvidas de uso com IA">{aiExamples.map(example => <button key={example} type="button" disabled={busy || !ready} onClick={() => void send(example, true)}><span aria-hidden="true">✦ </span>{example}</button>)}</div>
        <details className="proa-chat-limits">
          <summary>Fontes e limites</summary>
          <p>Consultas operacionais são executadas pelo PROA no banco, com o perfil e a empresa/filial ativos. Quando o Groq é autorizado, recebe somente a pergunta para identificar uma consulta permitida; os registros retornados pelo banco não são enviados à IA. Orientações gerais podem não refletir dados atuais. O chatbot não executa alterações ou aprovações e informa quando não consegue responder com segurança.</p>
          <p>O histórico existe apenas nesta sessão; trocar empresa ou filial limpa a conversa.</p>
        </details>
      </aside>
    </div>
  </section>
}

const fields: Record<string, string> = {
  code: 'Código', contract_number: 'Contrato', invoice_number: 'Fatura', number: 'Documento',
  status: 'Situação', title: 'Pendência', deadline: 'Prazo', carrier_name: 'Transportadora',
  proposal_count: 'Propostas', contract_count: 'Contratos', explanation: 'Histórico',
  route: 'Rota', estimate: 'Estimativa', reference: 'Referência CONAB',
  total_value: 'Valor', due_date: 'Vencimento',
}

function ReplyItems({ reply }: { reply: Reply }) {
  if (!reply.items.length) return null
  if ('metric' in reply.items[0]) {
    return <dl className="proa-chat-metrics">{reply.items.map((row, index) => <div key={index}><dt>{row.metric}</dt><dd>{row.value}</dd></div>)}</dl>
  }
  if (reply.items[0].to) return <ul className="proa-chat-records">{reply.items.map(row => <li key={row.id}><Link to={String(row.to)}>
    <span><strong>{row.code}</strong><Badge status={String(row.status)}>{row.status_label}</Badge></span>
    {(row.party || row.route) && <span>{[row.party, row.route].filter(Boolean).join(' • ')}</span>}
    <span>{[row.value, row.volume, row.due || row.created].filter(Boolean).join(' • ')}</span>
  </Link></li>)}</ul>
  const statuses = reply.intent === 'INVOICE_STATUS' ? invoiceStatuses : reply.intent === 'CONTRACT_STATUS' ? contractStatuses : reply.intent === 'ISSUE_STATUS' ? issueStatuses : labels
  return <ul className="proa-chat-items">{reply.items.map((row, index) => <li key={index}>
    {Object.entries(row).filter(([key]) => key !== 'id' && typeof row[key] !== 'object').map(([key, value]) => <span key={key}><small>{fields[key] ?? key}</small>{key === 'status' ? statuses[String(value)] ?? value : value}</span>)}
  </li>)}</ul>
}
