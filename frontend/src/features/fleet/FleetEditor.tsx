import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { SearchableSelect } from '../master-data/SearchableSelect'
import { Field, State } from '../quotation/ui'
import { request, useResource } from '../quotation/api'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import type { Capability, Vehicle } from './FleetPanel'
export function FleetEditor({companyId,kind,initial,capabilities,close}:{companyId:string;kind:'capabilities'|'vehicles';initial?:Capability|Vehicle;capabilities:Capability[];close:()=>void}) {
  const capability = initial && 'capacity_t' in initial ? initial : undefined
  const vehicle = initial && 'plate' in initial ? initial : undefined
  const [form,setForm] = useState({vehicle_type_id:capability?.vehicle_type_id??'',implement_id:capability?.implement_id??'',ownership:capability?.ownership??'OWN',capacity_t:capability?.capacity_t??'',axle_count:String(capability?.axle_count??''),axle_configuration:capability?.axle_configuration??'',body_type:capability?.body_type??'',restrictions:capability?.restrictions??'',available_from:capability?.available_from??'',available_until:capability?.available_until??'',capability_id:vehicle?.capability_id??'',plate:vehicle?.plate??'',description:vehicle?.description??'',is_available:vehicle?.is_available??true,is_active:initial?.is_active??true})
  const [review,setReview] = useState(false)
  const guard=useUnsavedChangesGuard(form)
  const implementsData=useResource<{items:{id:string;code:string;name:string;is_active:boolean}[]}>(kind==='capabilities'?`/companies/${companyId}/fleet/implements`:null)
  function set(key:keyof typeof form,value:string|boolean){setForm(f=>({...f,[key]:value}))}
  return <><form onSubmit={e=>{e.preventDefault();setReview(true)}}><h3>{kind==='capabilities'?'Capacidade comercial':'Veículo individual'}</h3><div className="quote-grid">
    {kind==='capabilities'?<><SearchableSelect resource="vehicle-types" label="Tipo de veículo" value={form.vehicle_type_id} required onChange={v=>set('vehicle_type_id',v?.id??'')} companyId={companyId}/>
    <Field label="Implemento"><select value={form.implement_id} onChange={e=>set('implement_id',e.target.value)}><option value="">Não informado</option>{implementsData.data?.items.filter(i=>i.is_active||i.id===form.implement_id).map(i=><option key={i.id} value={i.id}>{i.code} • {i.name}</option>)}</select></Field>
    <Field label="Vínculo"><select value={form.ownership} onChange={e=>set('ownership',e.target.value)}><option value="OWN">Própria</option><option value="AGGREGATED">Agregada</option><option value="OUTSOURCED">Terceirizada</option></select></Field>
    <Field label="Capacidade declarada (t)" type="number" min="0.001" step="0.001" required value={form.capacity_t} onChange={e=>set('capacity_t',e.target.value)}/>
    <Field label="Quantidade de eixos" type="number" min="1" max="30" value={form.axle_count} onChange={e=>set('axle_count',e.target.value)}/>
    <Field label="Configuração de eixos" maxLength={60} value={form.axle_configuration} onChange={e=>set('axle_configuration',e.target.value)}/>
    <Field label="Carroceria" maxLength={100} value={form.body_type} onChange={e=>set('body_type',e.target.value)}/>
    <Field label="Disponível desde" type="date" value={form.available_from} onChange={e=>set('available_from',e.target.value)}/>
    <Field label="Disponível até" type="date" min={form.available_from||undefined} value={form.available_until} onChange={e=>set('available_until',e.target.value)}/>
    <Field label="Restrições operacionais" maxLength={2000} value={form.restrictions} onChange={e=>set('restrictions',e.target.value)}/></>:<>
    <Field label="Capacidade vinculada"><select required value={form.capability_id} onChange={e=>set('capability_id',e.target.value)}><option value="">Selecione</option>{capabilities.filter(c=>c.is_active||c.id===form.capability_id).map(c=><option key={c.id} value={c.id}>{c.vehicle_type_name} • {c.capacity_t} t • {c.implement_name??'Sem implemento'}</option>)}</select></Field>
    <Field label="Placa" required maxLength={8} value={form.plate} onChange={e=>set('plate',e.target.value.toUpperCase())}/><Field label="Descrição do veículo" maxLength={200} value={form.description} onChange={e=>set('description',e.target.value)}/>
    <label><input type="checkbox" checked={form.is_available} onChange={e=>set('is_available',e.target.checked)}/> Disponível</label></>}
    <label><input type="checkbox" checked={form.is_active} onChange={e=>set('is_active',e.target.checked)}/> Ativo</label></div>
    {implementsData.error&&<State error={implementsData.error} retry={implementsData.reload}/>}
    <p className="quote-caption">Dados declarados pela transportadora. Não substituem limites legais ou a confirmação dos eixos reais para ANTT.</p>
    <div className="quote-actions"><Button variant="outline" onClick={()=>guard.requestLeave(close)}>Cancelar edição</Button><Button type="submit">Revisar cadastro</Button></div></form>
    {review&&<ActionReviewDialog title="Confirmar cadastro de frota" confirmLabel="Salvar cadastro" onClose={()=>setReview(false)} onConfirm={async()=>{const body=kind==='capabilities'?{vehicle_type_id:form.vehicle_type_id,implement_id:form.implement_id||null,ownership:form.ownership,capacity_t:form.capacity_t,axle_count:form.axle_count?Number(form.axle_count):null,axle_configuration:form.axle_configuration,body_type:form.body_type,restrictions:form.restrictions,available_from:form.available_from||null,available_until:form.available_until||null,is_active:form.is_active}:{capability_id:form.capability_id,plate:form.plate,description:form.description,is_available:form.is_available,is_active:form.is_active};await request(`/companies/${companyId}/fleet/${kind}${initial?`/${initial.id}`:''}`,body,initial?'PUT':'POST');guard.markSaved();close()}}><p>{kind==='capabilities'?`Capacidade declarada: ${form.capacity_t} t.`:`Veículo: ${form.plate}.`} Confira os dados antes de salvar.</p></ActionReviewDialog>}
  </>
}
