import { SortableHead } from '../../components/ui/SortableHead'
import { useSortedRows } from '../../hooks/useSortedRows'
import { chartNumber } from '../../components/charts/values'
import { DataChart, ChartValue } from '../../components/charts/DataChart'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { apiRequest } from '../../services/api'
import { useResource, errorMessage } from '../quotation/api'
import { Field, State } from '../quotation/ui'
import { invoiceStatuses } from '../invoices/types'
import { contractStatuses } from '../contracts/types'
import { money, quantity, labels } from '../quotation/format'
import { KpiCard } from '../dashboard/components/KpiCard'
import { SearchableSelect } from '../master-data/SearchableSelect'
import './analytics.css'
type Operations = { demands:Record<string,number>; bids:Record<string,number>; proposals:Record<string,number>; proposal_success_percent:string|null; fleet:{registered:number;available:number}|null; scope_note:string }
type Report = { carrier_options?:{id:string;code:string;name:string}[]; operations?:Operations; current:Record<string,string|number|null>;previous:Record<string,string|number|null>;monthly:{month:string;contracted:string;invoiced:string}[];contract_status:Record<string,number>;invoice_status:Record<string,number>;issue_severity:Record<string,number>;financial_difference:string;average_resolution_hours:number|null;carriers:{id:string;name:string;contracts:number;value:string}[];invoice_details:{id:string;number:string;status:string;value:string;difference:string|null}[];limitations:string[] }
function CarrierTable({rows}:{rows:Report['carriers']}){
 const table=useSortedRows(rows,{name:r=>r.name,contracts:r=>r.contracts,value:r=>Number(r.value)})
 return <table className="quote-table"><SortableHead columns={[['name','Transportadora'],['contracts','Contratos'],['value','Valor aceito']]} sort={table.sort} onSort={table.onSort}/><tbody>{table.rows.map(r=><tr key={r.id}><td>{r.name}</td><td>{r.contracts}</td><td>{money(r.value)}</td></tr>)}</tbody></table>
}
function InvoiceTable({rows,base}:{rows:Report['invoice_details'];base:string}){
 const table=useSortedRows(rows,{number:r=>r.number,status:r=>invoiceStatuses[r.status]??r.status,value:r=>Number(r.value),difference:r=>r.difference==null?null:Number(r.difference)})
 return <table className="quote-table"><SortableHead columns={[['number','Fatura'],['status','Situação'],['value','Valor'],['difference','Diferença auditada']]} sort={table.sort} onSort={table.onSort}/><tbody>{table.rows.map(r=><tr key={r.id}><td><Link to={`${base}/invoices/${r.id}`}>{r.number}</Link></td><td>{invoiceStatuses[r.status]??r.status}</td><td>{money(r.value)}</td><td>{r.difference==null?'Não auditada':money(r.difference)}</td></tr>)}</tbody></table>
}
function dateString(date:Date){return date.toISOString().slice(0,10)}
export default function AnalyticsPanel({companyId,branchId,carrier}:{companyId:string;branchId:string;carrier:boolean}){
 const [filters,setFilters]=useState(()=>({date_from:dateString(new Date(Date.now()-29*86400000)),date_to:dateString(new Date()),origin:'',destination:'',pricing_basis:'',vehicle_type_id:'',contract_status:'',invoice_status:'',carrier_company_id:''}))
 const [applied,setApplied]=useState(filters)
 const [expanded,setExpanded]=useState(false)
 const filterCount=Object.entries(applied).filter(([key,value])=>!key.startsWith("date_")&&value).length
 const params=new URLSearchParams({company_id:companyId,branch_id:branchId,...Object.fromEntries(Object.entries(applied).filter(([,v])=>v))})
 const data=useResource<Report>(`/dashboard/analytics?${params}`)
 const [exporting,setExporting]=useState(false),[error,setError]=useState('')
 async function download(format:'csv'|'xlsx'){
  setExporting(true);setError('')
  try{const r=await apiRequest(`/dashboard/analytics/export/${format}?${params}`);const url=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=url;a.download=`proa-analytics.${format}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setError(errorMessage(e))}finally{setExporting(false)}
 }
 const report=data.data?.current?data.data:undefined
 const base=carrier?'/carrier':'/app'
 return <section className="analytics-panel"><h2>Análise por período</h2><p className="quote-caption">Empresa e filial ativas. Período pela data de criação; situação atual dos registros. Comparação com o intervalo anterior de mesma duração.</p>
 <form className="quote-panel analytics-filters" onSubmit={e=>{e.preventDefault();setApplied({...filters})}}><div className="analytics-filter-toolbar">
 <Field label="Análise — início" type="date" required value={filters.date_from} onChange={e=>setFilters(f=>({...f,date_from:e.target.value}))}/><Field label="Análise — fim" type="date" required min={filters.date_from} value={filters.date_to} onChange={e=>setFilters(f=>({...f,date_to:e.target.value}))}/>
 <Button variant="outline" aria-expanded={expanded} aria-controls="analytics-extra-filters" onClick={()=>setExpanded(v=>!v)}>{expanded ? "Menos filtros" : "Mais filtros"}{filterCount>0 ? ` (${filterCount})` : ""}</Button><Button type="submit">Aplicar período</Button></div>
 <div id="analytics-extra-filters" hidden={!expanded}><div className="quote-grid"><Field label="Origem dos contratos" value={filters.origin} onChange={e=>setFilters(f=>({...f,origin:e.target.value}))}/><Field label="Destino dos contratos" value={filters.destination} onChange={e=>setFilters(f=>({...f,destination:e.target.value}))}/>
 <Field label="Base de preço dos contratos"><select value={filters.pricing_basis} onChange={e=>setFilters(f=>({...f,pricing_basis:e.target.value}))}><option value="">Todas</option><option value="TOTAL">Total</option><option value="PER_TON">Por tonelada</option><option value="PER_TRIP">Por viagem</option></select></Field></div>
 <div className="quote-grid">{!carrier&&<Field label="Transportadora da análise"><select value={filters.carrier_company_id} onChange={e=>setFilters(f=>({...f,carrier_company_id:e.target.value}))}><option value="">Todas as relacionadas</option>{report?.carrier_options?.map(c=><option key={c.id} value={c.id}>{c.code} • {c.name}</option>)}</select></Field>}<SearchableSelect resource="vehicle-types" label="Veículo dos contratos" companyId={companyId} includeInactive value={filters.vehicle_type_id} onChange={r=>setFilters(f=>({...f,vehicle_type_id:r?.id??''}))}/><Field label="Situação dos contratos"><select value={filters.contract_status} onChange={e=>setFilters(f=>({...f,contract_status:e.target.value}))}><option value="">Todas</option>{Object.entries(contractStatuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></Field><Field label="Situação das faturas"><select value={filters.invoice_status} onChange={e=>setFilters(f=>({...f,invoice_status:e.target.value}))}><option value="">Todas</option>{Object.entries(invoiceStatuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></Field></div>
 <p className="quote-caption">Rota, veículo, base de preço e situação contratual afetam contratos. Situação das faturas afeta o detalhamento financeiro; a composição documental é preservada.</p></div><div className="analytics-filter-footer"><span className="quote-caption">{filterCount ? `${filterCount} filtros adicionais aplicados` : "Todas as operações no período"}</span><div className="quote-actions"><Button variant="outline" onClick={()=>{const clean={...filters,origin:"",destination:"",pricing_basis:"",vehicle_type_id:"",contract_status:"",invoice_status:"",carrier_company_id:""};setFilters(clean);setApplied(clean)}}>Limpar filtros</Button><Button variant="outline" onClick={data.reload}>Atualizar análise</Button>{(['csv','xlsx'] as const).map(format=><Button key={format} variant="outline" disabled={!report||exporting} onClick={()=>void download(format)}>Exportar {format==='xlsx'?'Excel':'CSV'}</Button>)}</div></div></form>
 {error&&<p role="alert">{error}</p>}
 {data.loading||data.error||!report?<State loading={data.loading} error={data.error} retry={data.reload}>Sem dados analíticos disponíveis.</State>:<>
 <div className="dashboard-metrics">{[['contracted_freight','Frete contratado','money'],['invoiced_value','Valor faturado','money'],['contracted_volume_t','Volume contratado (t)','number'],['average_per_ton','Custo contratado por tonelada','money']].map(([key,label,type])=><KpiCard key={key} metric={{label,value:report.current[key]==null?'Indisponível':type==='money'?money(String(report.current[key])):quantity(String(report.current[key])),detail:`Anterior: ${report.previous[key]==null?'indisponível':type==='money'?money(String(report.previous[key])):quantity(String(report.previous[key]))}`,tone:'info'}}/>)}<KpiCard metric={{label:'Diferença nas últimas auditorias',value:money(report.financial_difference),detail:'Diferenças absolutas; sem somar reanálises antigas',tone:'warning'}}/></div>
 {report.operations&&<section aria-label="Indicadores operacionais"><h3>Operação e propostas</h3><p className="quote-caption">{report.operations.scope_note}</p><p>Propostas selecionadas / enviadas no período: <strong>{report.operations.proposal_success_percent==null?'Sem propostas':`${quantity(report.operations.proposal_success_percent)}%`}</strong>. A proporção pode mudar com decisões posteriores.</p>{report.operations.fleet&&<p>Frota cadastrada no sistema: {report.operations.fleet.registered} veículos ativos; {report.operations.fleet.available} disponíveis. Inclui os vínculos declarados pela empresa.</p>}<div className="dashboard-panels">{!carrier&&<><Distribution title="Demandas por situação" values={report.operations.demands}/><Distribution title="Bids por situação" values={report.operations.bids}/></>}<Distribution title="Propostas por situação" values={report.operations.proposals}/><Distribution title="Pendências por severidade" values={report.issue_severity} translations={{LOW:'Baixa',MEDIUM:'Média',HIGH:'Alta',CRITICAL:'Crítica'}}/></div></section>}
 <section className="quote-panel"><h3>Evolução mensal dos valores</h3><p className="quote-caption">Contratos aceitos e faturas enviadas por mês de criação. Não representa conciliação entre documentos.</p><Trend rows={report.monthly}/></section>
 <div className="dashboard-panels"><Distribution title="Contratos por situação" values={report.contract_status} translations={contractStatuses}/><Distribution title="Faturas por situação" values={report.invoice_status} translations={invoiceStatuses}/></div>
 <section className="quote-panel"><h3>{carrier?'Meus contratos no período':'Transportadoras por valor contratado'}</h3><p className="quote-caption">Ordenação objetiva por valor; não indica qualidade ou recomendação.</p>{report.carriers.length?<div className="quote-table-wrap"><CarrierTable rows={report.carriers}/></div>:<p>Sem contratos aceitos neste período.</p>}</section>
 <section className="quote-panel"><h3>Detalhamento financeiro</h3><p>Tempo médio de resolução: {report.average_resolution_hours==null?'sem pendências resolvidas na coorte':`${quantity(String(report.average_resolution_hours))} horas`}</p>{report.invoice_details.length?<div className="quote-table-wrap"><InvoiceTable rows={report.invoice_details} base={base}/></div>:<p>Nenhuma fatura no período e contexto selecionados.</p>}</section>
 <details className="quote-panel"><summary>Critérios e indicadores indisponíveis</summary><ul>{report.limitations.map(text=><li key={text}>{text}</li>)}</ul></details>
 </>}
 </section>
}
function Distribution({title,values,translations=labels}:{title:string;values:Record<string,number>;translations?:Record<string,string>}){const max=Math.max(1,...Object.values(values));return <section className="quote-panel proa-distribution"><h3>{title}</h3>{Object.keys(values).length?<dl>{Object.entries(values).map(([key,value])=><div key={key}><dt>{translations[key]??key}</dt><dd><ChartValue label={`${translations[key]??key}: ${value} registros`}><span className="proa-bar"><span style={{width:`${value/max*100}%`}}/></span><strong>{value}</strong></ChartValue></dd></div>)}</dl>:<p>Sem registros neste período.</p>}</section>}
function Trend({rows}:{rows:Report['monthly']}){
 if(!rows.length)return <p>Sem valores contratados ou faturados no período.</p>
 return <DataChart label="Evolução mensal dos valores" axisLabel="Valor (R$)" rows={rows.map(row => ({ label:row.month, values:[chartNumber(row.contracted),chartNumber(row.invoiced)] }))} series={[{label:'Contratado',color:'#0872d6',format:value=>money(String(value))},{label:'Faturado',color:'#008fa1',format:value=>money(String(value))}]} />
}
