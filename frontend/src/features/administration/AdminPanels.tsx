import { SortableHead } from '../../components/ui/SortableHead'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Field, Heading, State } from '../quotation/ui'
import { useResource } from '../quotation/api'
export function AdminPanels({ kind }: { kind: 'integrations' | 'logs' | 'permissions' }) {
  const [q,setQ]=useState(''),[page,setPage]=useState(1),[sort,setSort]=useState('')
  const data=useResource<{ items: Record<string,string>[];total?:number }>(`/admin/${kind}?event=${encodeURIComponent(q)}&page=${page}${sort ? `&sort=${sort}` : ''}`)
  const title={integrations:'Integrações',logs:'Logs',permissions:'Perfis e permissões'}[kind]
  return <section className="quote-page"><Heading title={title} subtitle={kind==='permissions'?'Matriz dos perfis implementados. O acesso é validado no backend.':kind==='integrations'?'Estado das integrações configuradas; nenhum segredo é exibido.':'Histórico real das alterações administrativas.'}><Button variant="outline" onClick={data.reload}>Atualizar</Button></Heading>{kind==='logs'&&<Field label="Filtrar evento" value={q} onChange={e=>{setQ(e.target.value);setPage(1)}}/>}
    {data.loading||data.error||!data.data?.items.length?<State loading={data.loading} error={data.error} retry={data.reload}>Nenhum registro disponível.</State>:kind==='logs'?<div className="quote-table-wrap"><table className="quote-table"><SortableHead columns={[['created', 'Data/hora'], ['event', 'Evento'], ['resource', 'Recurso'], ['summary', 'Detalhes']]} sort={sort} onSort={value => { setSort(value); setPage(1) }} /><tbody>{data.data.items.map(row=><tr key={row.id}><td>{new Date(row.created_at).toLocaleString('pt-BR')}</td><td>{row.event}</td><td>{row.resource_type}</td><td>{row.summary}</td></tr>)}</tbody></table><div className="quote-actions"><Button disabled={page===1} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span>Página {page}</span><Button disabled={page*20>=(data.data.total??0)} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div></div>:<div className="quote-grid">{data.data.items.map((row,i)=><section className="quote-panel" key={i}><h2>{row.name||row.profile}</h2><p>{row.status||row.access}</p></section>)}</div>}
    {kind==='integrations'&&<p className="quote-caption">ERP, SEFAZ e rastreamento externo não estão conectados nesta entrega. A importação de CT-e ocorre por XML emitido externamente.</p>}
  </section>
}
