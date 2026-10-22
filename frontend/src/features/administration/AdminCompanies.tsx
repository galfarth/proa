import { Loading } from '../../components/feedback/Loading'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Field, Heading, State } from '../quotation/ui'
import { request, useResource } from '../quotation/api'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import { usePublicLookup } from '../integrations/usePublicLookup'
import { normalizeCnpj, validCnpj } from '../integrations/identifiers'
import { useSafety } from '../safety/context'
import type { CompanyView } from '../company/CompanyPage'
import { MaterialField } from '../../components/forms/MaterialField'
export function AdminCompanies() {
  const [q,setQ]=useState(''),[page,setPage]=useState(1),[editing,setEditing]=useState<CompanyView | 'new'>()
  const safety=useSafety()
  const data=useResource<{ items: CompanyView[]; total:number }>(`/admin/companies?q=${encodeURIComponent(q)}&page=${page}`)
  return <section className="quote-page"><Heading title="Empresas e filiais" subtitle="Cadastros organizacionais e identificação empresarial."><Button onClick={() => safety.requestLeave(() => setEditing('new'))}>Nova empresa</Button></Heading><Field label="Buscar empresa" value={q} onChange={e => {setQ(e.target.value);setPage(1)}} />
    {editing ? <CompanyEditor key={editing === 'new' ? 'new' : editing.id} company={editing === 'new' ? undefined : editing} close={() => {setEditing(undefined);data.reload()}} /> : data.loading || data.error || !data.data?.items.length ? <State loading={data.loading} error={data.error} retry={data.reload}>Nenhuma empresa encontrada.</State> : <div className="quote-table-wrap"><table className="quote-table"><thead><tr><th>Empresa</th><th>Tipo</th><th>CNPJ</th><th>Situação</th><th>Ação</th></tr></thead><tbody>{data.data.items.map(c => <tr key={c.id}><td>{c.trade_name}{c.code && <small>{c.code}</small>}</td><td>{c.company_type}</td><td>{c.tax_id}</td><td>{c.is_active ? 'Ativa' : 'Inativa'}</td><td><Button variant="outline" onClick={() => setEditing(c)}>Editar empresa e filiais</Button></td></tr>)}</tbody></table><div className="quote-actions"><Button disabled={page===1} onClick={() => setPage(p=>p-1)}>Anterior</Button><span>Página {page}</span><Button disabled={page*20>=data.data.total} onClick={() => setPage(p=>p+1)}>Próxima</Button></div></div>}
  </section>
}
function CompanyEditor({ company,close }: { company?:CompanyView;close:()=>void }) {
  const [form,setForm]=useState({legal_name:company?.legal_name??'',trade_name:company?.trade_name??'',tax_id:company?.tax_id??'',company_type:company?.company_type??'SHIPPER',is_active:company?.is_active??true}),[review,setReview]=useState(false)
  const guard=useUnsavedChangesGuard(form)
  const safety=useSafety()
  const tax=normalizeCnpj(form.tax_id), lookup=usePublicLookup('cnpj',tax,validCnpj(tax),true)
  return <><form className="quote-panel" onSubmit={e=>{e.preventDefault();setReview(true)}}><h2>{company?'Editar empresa':'Nova empresa'}</h2><div className="quote-grid">{[['legal_name','Razão social'],['trade_name','Nome fantasia'],['tax_id','CNPJ']].map(([key,label])=><Field key={key} required label={label} value={form[key as 'legal_name']} onChange={e=>setForm(f=>({...f,[key]:e.target.value}))} />)}<Field label="Tipo"><select disabled={!!company} value={form.company_type} onChange={e=>setForm(f=>({...f,company_type:e.target.value}))}><option value="SHIPPER">Embarcador</option><option value="CARRIER">Transportadora</option></select></Field></div>
    {lookup.isFetching && <Loading compact title="Consultando CNPJ…" message="" />}{lookup.data && <div className="quote-info"><p>{lookup.data.legal_name} • {lookup.data.trade_name}</p><Button variant="outline" onClick={()=>setForm(f=>({...f,legal_name:f.legal_name||lookup.data!.legal_name,trade_name:f.trade_name||lookup.data!.trade_name||lookup.data!.legal_name}))}>Aplicar nomes nos campos vazios</Button></div>}{lookup.error && <p>Consulta externa indisponível. Preencha os dados manualmente.</p>}<label><input type="checkbox" checked={form.is_active} onChange={e=>setForm(f=>({...f,is_active:e.target.checked}))}/> Empresa ativa</label><div className="quote-actions"><Button variant="outline" onClick={()=>safety.requestLeave(close)}>Voltar</Button><Button type="submit">Revisar cadastro</Button></div></form>
    {company && <BranchEditor companyId={company.id}/>}
    {review && <ActionReviewDialog title="Salvar empresa" confirmLabel="Confirmar cadastro" onClose={()=>setReview(false)} onConfirm={async()=>{await request(company?`/admin/companies/${company.id}`:'/admin/companies',form,company?'PUT':'POST');guard.markSaved();setReview(false);if (!company) close()}}><p>{form.legal_name} • CNPJ {form.tax_id} • {form.is_active?'Ativa':'Inativa'}.</p></ActionReviewDialog>}
  </>
}
function BranchEditor({companyId}:{companyId:string}) {
  const data=useResource<CompanyView>(`/companies/${companyId}`)
  const [id,setId]=useState(''),[form,setForm]=useState({name:'',tax_id:'',city:'',state:'',is_active:true}),[review,setReview]=useState(false),[notice,setNotice]=useState('')
  const guard=useUnsavedChangesGuard(form)
  return <form className="quote-panel" onSubmit={e=>{e.preventDefault();setNotice('');setReview(true)}}><h2>Filiais</h2>{data.data?.branches.map(b=><p key={b.id}><code>{b.code}</code> • {b.name} • {b.city}/{b.state} <Button variant="outline" onClick={()=>guard.requestLeave(()=>{setId(b.id);const next={name:b.name,tax_id:b.tax_id??'',city:b.city,state:b.state,is_active:b.is_active};setForm(next);guard.markSaved(next)})}>Editar filial</Button></p>)}<MaterialField label="Código"><input readOnly aria-label="Código da filial" value={data.data?.branches.find(b=>b.id===id)?.code ?? ''} placeholder={id ? '' : 'Gerado ao salvar'} /></MaterialField><div className="quote-grid">{[['name','Nome da filial'],['tax_id','CNPJ da filial (opcional)'],['city','Cidade'],['state','UF']].map(([key,label])=><Field key={key} label={label} required={key!=='tax_id'} maxLength={key==='state'?2:160} value={form[key as 'name']} onChange={e=>setForm(f=>({...f,[key]:e.target.value}))}/>)}</div><label><input type="checkbox" checked={form.is_active} onChange={e=>setForm(f=>({...f,is_active:e.target.checked}))}/> Filial ativa</label><Button type="submit">Revisar filial</Button>{notice&&<p role="status">{notice}</p>}
    {review && <ActionReviewDialog title="Salvar filial" confirmLabel="Confirmar filial" onClose={()=>setReview(false)} onConfirm={async()=>{const saved = await request<{id:string;code:string}>(`/admin/companies/${companyId}/branches${id?`/${id}`:''}`,{...form,tax_id:form.tax_id||null},id?'PUT':'POST');setId(saved.id);setNotice(`Filial salva. Código atribuído: ${saved.code}.`);guard.markSaved();setReview(false);data.reload()}}><p>{form.name} • {form.city}/{form.state}.</p></ActionReviewDialog>}
  </form>
}
