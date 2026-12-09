import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { SearchableSelect } from '../master-data/SearchableSelect'
import { Field, State } from '../quotation/ui'
import { request, useResource } from '../quotation/api'
import { payloadError, payloadHint, payloadRange } from '../quotation/payloadRange'
import { ApiError } from '../../services/api'
import type { MasterDataRecord } from '../master-data/types'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
import { quantity } from '../quotation/format'
import './fleet.css'
import type { Capability, Vehicle } from './FleetPanel'

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="fleet-toggle"><input type="checkbox" aria-label={label} checked={checked} onChange={event => onChange(event.target.checked)} /><span><strong>{label}</strong><small>{hint}</small></span></label>
}

export function FleetEditor({companyId,kind,initial,capabilities,close}:{companyId:string;kind:'capabilities'|'vehicles';initial?:Capability|Vehicle;capabilities:Capability[];close:()=>void}) {
  const capability = initial && 'capacity_t' in initial ? initial : undefined
  const vehicle = initial && 'plate' in initial ? initial : undefined
  const available = capabilities.filter(item => item.is_active)
  const [form,setForm] = useState({vehicle_type_id:capability?.vehicle_type_id??'',implement_id:capability?.implement_id??'',ownership:capability?.ownership??'OWN',capacity_t:capability?.capacity_t??'',axle_count:String(capability?.axle_count??''),axle_configuration:capability?.axle_configuration??'',body_type:capability?.body_type??'',restrictions:capability?.restrictions??'',available_from:capability?.available_from??'',available_until:capability?.available_until??'',capability_id:vehicle?.capability_id??(available.length===1?available[0].id:''),plate:vehicle?.plate??'',description:vehicle?.description??'',is_available:vehicle?.is_available??true,is_active:initial?.is_active??true})
  const [review,setReview] = useState(false)
  const [capacityError,setCapacityError] = useState<string>()
  const vehicleType=useResource<MasterDataRecord>(kind==='capabilities'&&form.vehicle_type_id?`/vehicle-types/${form.vehicle_type_id}`:null)
  const capacityRange=payloadRange(vehicleType.data)
  const guard=useUnsavedChangesGuard(form)
  const implementsData=useResource<{items:{id:string;code:string;name:string;is_active:boolean}[]}>(kind==='capabilities'?`/companies/${companyId}/fleet/implements`:null)
  function set(key:keyof typeof form,value:string|boolean){setForm(f=>({...f,[key]:value}));if(key==='capacity_t'||key==='vehicle_type_id')setCapacityError(undefined)}
  const noun = kind === 'capabilities' ? 'capacidade' : 'veículo'
  const options = capabilities.filter(item => item.is_active || item.id === form.capability_id)
  return <><form className="fleet-form" onSubmit={e=>{e.preventDefault();const problem=kind==='capabilities'?payloadError(String(form.capacity_t),capacityRange):undefined;if(problem){setCapacityError(problem);return}setReview(true)}}>
    <header><h3>{initial ? `Editar ${noun}` : kind === 'capabilities' ? 'Nova capacidade' : 'Cadastrar veículo'}</h3><p className="quote-caption">{kind === 'capabilities' ? 'Um tipo de conjunto que a transportadora opera, sem placa.' : 'Um veículo da frota, identificado pela placa.'}</p></header>
    {kind === 'capabilities' ? <>
      <fieldset><legend>Conjunto</legend><div className="fleet-form__grid">
        <SearchableSelect resource="vehicle-types" label="Tipo de veículo" value={form.vehicle_type_id} required onChange={v => { setCapacityError(undefined); setForm(f => ({ ...f, vehicle_type_id: v?.id ?? '', axle_count: f.axle_count || String(v?.axle_count ?? '') })) }} companyId={companyId} />
        <Field label="Implemento"><select value={form.implement_id} onChange={e=>set('implement_id',e.target.value)}><option value="">Não informado</option>{implementsData.data?.items.filter(i=>i.is_active||i.id===form.implement_id).map(i=><option key={i.id} value={i.id}>{i.code} • {i.name}</option>)}</select></Field>
        <Field label="Vínculo"><select value={form.ownership} onChange={e=>set('ownership',e.target.value)}><option value="OWN">Própria</option><option value="AGGREGATED">Agregada</option><option value="OUTSOURCED">Terceirizada</option></select></Field>
        <Field label="Carroceria" maxLength={100} value={form.body_type} onChange={e=>set('body_type',e.target.value)}/>
      </div></fieldset>
      <fieldset><legend>Capacidade e eixos</legend><div className="fleet-form__grid fleet-form__grid--three">
        <Field error={capacityError} helper={payloadHint(capacityRange)} label="Capacidade declarada (t)" aria-label="Capacidade declarada (t)" type="number" min={capacityRange?.min ?? 1} max={capacityRange?.max} step="0.001" required value={form.capacity_t} onChange={e=>set('capacity_t',e.target.value)}/>
        <Field label="Quantidade de eixos" type="number" min="1" max="30" value={form.axle_count} onChange={e=>set('axle_count',e.target.value)}/>
        <Field label="Configuração de eixos" maxLength={60} value={form.axle_configuration} onChange={e=>set('axle_configuration',e.target.value)}/>
      </div></fieldset>
      <fieldset><legend>Disponibilidade</legend><div className="fleet-form__grid">
        <Field label="Disponível desde" type="date" value={form.available_from} onChange={e=>set('available_from',e.target.value)}/>
        <Field label="Disponível até" type="date" min={form.available_from||undefined} value={form.available_until} onChange={e=>set('available_until',e.target.value)}/>
        <div className="fleet-form__wide"><Field label="Restrições operacionais" maxLength={2000} value={form.restrictions} onChange={e=>set('restrictions',e.target.value)}/></div>
        <Toggle label="Ativo" hint="Desmarque para retirar a capacidade de novas propostas." checked={form.is_active} onChange={value => set('is_active', value)} />
      </div></fieldset>
    </> : <>
      <fieldset><legend>Identificação</legend><div className="fleet-form__grid">
        <Field label="Placa" required maxLength={8} placeholder="ABC1D23" value={form.plate} onChange={e=>set('plate',e.target.value.toUpperCase())}/>
        <Field label="Capacidade vinculada"><select required value={form.capability_id} onChange={e=>set('capability_id',e.target.value)}><option value="">Selecione</option>{options.map(c=><option key={c.id} value={c.id}>{[c.vehicle_type_name, `${quantity(c.capacity_t)} t`, c.implement_name].filter(Boolean).join(' • ')}</option>)}</select></Field>
        <div className="fleet-form__wide"><Field label="Descrição do veículo" maxLength={200} placeholder="Modelo, cor ou outra identificação (opcional)" value={form.description} onChange={e=>set('description',e.target.value)}/></div>
      </div></fieldset>
      <fieldset><legend>Situação</legend><div className="fleet-form__grid">
        <Toggle label="Disponível" hint="O veículo está livre para operar agora." checked={form.is_available} onChange={value => set('is_available', value)} />
        <Toggle label="Ativo" hint="Desmarque quando o veículo sair da frota." checked={form.is_active} onChange={value => set('is_active', value)} />
      </div></fieldset>
    </>}
    {implementsData.error&&<State error={implementsData.error} retry={implementsData.reload}/>}
    <footer><p className="quote-caption">Dados declarados pela transportadora. Não substituem limites legais ou a confirmação dos eixos reais para ANTT.</p>
    <div className="quote-actions"><Button variant="outline" onClick={()=>guard.requestLeave(close)}>Cancelar edição</Button><Button type="submit">Revisar cadastro</Button></div></footer></form>
    {review&&<ActionReviewDialog title="Confirmar cadastro de frota" confirmLabel="Salvar cadastro" onClose={()=>setReview(false)} onConfirm={async()=>{const body=kind==='capabilities'?{vehicle_type_id:form.vehicle_type_id,implement_id:form.implement_id||null,ownership:form.ownership,capacity_t:form.capacity_t,axle_count:form.axle_count?Number(form.axle_count):null,axle_configuration:form.axle_configuration,body_type:form.body_type,restrictions:form.restrictions,available_from:form.available_from||null,available_until:form.available_until||null,is_active:form.is_active}:{capability_id:form.capability_id,plate:form.plate,description:form.description,is_available:form.is_available,is_active:form.is_active};try{await request(`/companies/${companyId}/fleet/${kind}${initial?`/${initial.id}`:''}`,body,initial?'PUT':'POST')}catch(error){const field=error instanceof ApiError?error.fieldErrors.capacity_t:undefined;if(!field)throw error;setCapacityError(field);setReview(false);return}guard.markSaved();close()}}><p>{kind==='capabilities'?`Capacidade declarada: ${form.capacity_t} t.`:`Veículo: ${form.plate}.`} Confira os dados antes de salvar.</p></ActionReviewDialog>}
  </>
}
