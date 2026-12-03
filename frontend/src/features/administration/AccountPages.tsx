import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { useAuth } from '../auth/hooks/useAuth'
import { profileRoutes } from '../auth/types'
import { useOrganization } from '../organization/useOrganization'
import { Field, Heading, State } from '../quotation/ui'
import { request, useResource } from '../quotation/api'
import { NotificationCenter } from '../notifications/NotificationCenter'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
export function MyProfile() {
  const {profile}=useAuth(),org=useOrganization()
  const [name,setName]=useState(profile?.display_name??''),[review,setReview]=useState(false),[saved,setSaved]=useState(false)
  const guard=useUnsavedChangesGuard(name)
  return <section className="quote-page"><Heading title="Meu perfil" subtitle="Dados da conta, empresa e segurança."/><form className="quote-panel" onSubmit={e=>{e.preventDefault();setReview(true)}}><div className="quote-grid"><Field label="Nome completo" required minLength={2} maxLength={160} value={name} onChange={e=>{setName(e.target.value);setSaved(false)}}/><Field label="E-mail" disabled value={profile?.email??''}/><Field label="Perfil de acesso" disabled value={profile?.profile_type??''}/><Field label="Empresa e filial" disabled value={`${org.activeCompany?.name??'Administração'} • ${org.activeBranch?.name??''}`}/></div><p className="quote-caption">A conta tem um perfil autorizado. Para usar outra conta, encerre a sessão. Empresas e filiais disponíveis podem ser trocadas na barra superior.</p><Button type="submit" disabled={!guard.dirty}>Revisar alterações</Button>{saved&&<p role="status">Perfil atualizado. O nome será atualizado na barra após recarregar.</p>}</form>{profile&&<Link to={`${profileRoutes[profile.profile_type]}/help`}>Ajuda e orientações de acesso</Link>}
    {review&&<ActionReviewDialog title="Atualizar meu perfil" confirmLabel="Salvar alterações" onClose={()=>setReview(false)} onConfirm={async()=>{await request('/me/profile',{display_name:name},'PATCH');guard.markSaved();setReview(false);setSaved(true)}}><p>Seu nome de exibição será alterado para {name}. E-mail e permissões permanecem vinculados à conta.</p></ActionReviewDialog>}
  </section>
}
const articles=[['Primeiros passos','Selecione a empresa e a filial na barra superior. Cada perfil acessa somente os dados permitidos.'],['Demanda, Bid e proposta','O Embarcador cria a demanda e publica o Bid. A Transportadora convidada envia sua proposta. A seleção exige justificativa.'],['Contrato e documentos','O contrato nasce da seleção. CT-es são emitidos externamente e importados por XML; confirme o vínculo quando houver mais de um contrato compatível.'],['Faturamento e auditoria','A Transportadora reúne CT-es elegíveis e envia a cobrança. O Embarcador audita e trata divergências antes de aprovar.'],['Pendências','Abra a pendência para consultar evidências e registrar tratamento. Resolver a pendência não altera documentos fiscais ou comerciais automaticamente. Reaudite após regularização.'],['Inteligência','Piso ANTT, previsão de mercado e histórico são referências diferentes. Modelo aguardando histórico não produz previsão fictícia.'],['Segurança','Não compartilhe senhas. O perfil de acesso é validado na API. Alterações não salvas exigem confirmação ao sair.']]
export function HelpPage(){const[q,setQ]=useState('');return <section className="quote-page"><Heading title="Ajuda" subtitle="Orientações para o fluxo operacional do PROA."/><Field label="Buscar ajuda" value={q} onChange={e=>setQ(e.target.value)}/><div className="quote-grid">{articles.filter(a=>a.join(' ').toLowerCase().includes(q.toLowerCase())).map(([title,text])=><details className="quote-panel" key={title}><summary>{title}</summary><p>{text}</p></details>)}</div></section>}
export function NotificationsPage() {
  const { profile } = useAuth()
  return profile?.profile_type === 'ADMIN' ? <AdminNotifications /> : <NotificationCenter />
}
function AdminNotifications() {
  const data = useResource<{ items: Record<string, string>[] }>('/admin/logs')
  return <section className="quote-page"><Heading title="Central de notificações" subtitle="Alterações administrativas recentes." />{data.loading || data.error || !data.data?.items.length ? <State loading={data.loading} error={data.error} retry={data.reload}>Nenhum alerta disponível.</State> : data.data.items.map(row => <section key={row.id} className="quote-panel"><h2>{row.event}</h2><p>{row.summary}</p></section>)}</section>
}
