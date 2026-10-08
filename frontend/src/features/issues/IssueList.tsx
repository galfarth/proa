import { Badge } from '../../components/ui/Badge'
import { ActiveFilters } from '../../components/ui/ActiveFilters'
import { IssueFilters } from './IssueFilters'
import { useState } from 'react'
import { Link } from 'react-router'
import { Heading, State } from '../quotation/ui'
import { useResource } from '../quotation/api'
import { useOrganization } from '../organization/useOrganization'
import { dateLabel } from '../quotation/format'
import { Button } from '../../components/ui/Button'
import { issueStatuses,severities,type Issue } from './types'
import '../quotation/quotation.css'
import '../audits/audits.css'
export function IssueList({carrier=false}:{carrier?:boolean}){
 const org=useOrganization(),[filters,setFilters]=useState<Record<string,string>>({}),[page,setPage]=useState(1),[show,setShow]=useState(false)
 const params=new URLSearchParams({...filters,page:String(page),...(org.activeCompany?{company_id:org.activeCompany.id}:{}),...(org.activeBranch?{branch_id:org.activeBranch.id}:{})})
 const resource=useResource<{items:Issue[];total:number;summary?:{critical:number;due_today:number;in_progress:number}}>(`/issues?${params}`),base=carrier?'/carrier':'/app'
 return <section className="quote-page"><Heading title={carrier?'Pendências da transportadora':'Pendências'} subtitle="Trate exceções com responsável, prioridade, prazo e histórico."><Button variant="outline" onClick={()=>setShow(!show)}>Filtros</Button></Heading><ActiveFilters filters={filters} onChange={value => { setFilters(value); setPage(1) }} />{show&&<IssueFilters value={filters} close={()=>setShow(false)} apply={v=>{setFilters(v);setPage(1)}}/>}{resource.data?.summary&&<div className="audit-metrics">{[['Críticas',resource.data.summary.critical,'danger'],['Vencendo hoje',resource.data.summary.due_today,'sla'],['Em tratamento',resource.data.summary.in_progress,'info']].map(([label,value,style])=><article className={`audit-metric audit-metric--${style}`} key={String(label)}><h2>{label}</h2><strong>{value}</strong><p>Conforme os filtros aplicados</p></article>)}<article className="audit-metric"><h2>Filtros ativos</h2><p>{Object.keys(filters).length || 'Nenhum'} • origem Auditoria</p><Button variant="outline" onClick={()=>setShow(true)}>Alterar filtros</Button></article></div>}{resource.loading||resource.error?<State loading={resource.loading} error={resource.error} retry={resource.reload}/>:!resource.data?.items.length?<State>Nenhuma pendência encontrada.</State>:<section className="quote-panel"><div className="quote-table-wrap"><table className="quote-table"><thead><tr>{['Pendência / origem','Categoria','Responsável','Prazo','Severidade','Status'].map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>{resource.data.items.map(row=><tr key={row.id}><td><Link className="quote-link" to={`${base}/issues/${row.id}`}>{row.code}</Link><small>{row.invoice_number}</small></td><td>{row.title}</td><td>{row.responsible_name??(row.responsible_party==='CARRIER'?'Transportadora':'Embarcador')}</td><td>{row.due_date?dateLabel(row.due_date):'Não definido'}</td><td><Badge status={row.severity}>{severities[row.severity]}</Badge></td><td><Badge status={row.status}>{issueStatuses[row.status]}</Badge></td></tr>)}</tbody></table></div><div className="quote-actions"><span>{resource.data.total} pendência(s)</span><Button variant="outline" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span>Página {page}</span><Button variant="outline" disabled={page*20>=resource.data.total} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div></section>}</section>
}
