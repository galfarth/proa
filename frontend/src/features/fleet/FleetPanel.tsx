import { SortableHead } from '../../components/ui/SortableHead'
import { useSortedRows } from '../../hooks/useSortedRows'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { useResource } from '../quotation/api'
import { State } from '../quotation/ui'
import { quantity } from '../quotation/format'
import { FleetEditor } from './FleetEditor'
export type Capability = { id: string; vehicle_type_id: string; vehicle_type_name: string; implement_id: string | null; implement_name: string | null; ownership: string; capacity_t: string; axle_count: number | null; axle_configuration: string; body_type: string; restrictions: string; available_from: string | null; available_until: string | null; is_active: boolean }
export type Vehicle = { id: string; code: string; capability_id: string; plate: string; description: string; is_active: boolean; is_available: boolean }
const ownershipLabels: Record<string,string> = { OWN: 'Própria', AGGREGATED: 'Agregada', OUTSOURCED: 'Terceirizada' }
export function FleetPanel({companyId}: {companyId:string}) {
  const root = `/companies/${companyId}/fleet`
  const capacities = useResource<{items:Capability[]}>(`${root}/capabilities`)
  const vehicles = useResource<{items:Vehicle[]}>(`${root}/vehicles`)
  const [editing,setEditing] = useState<{kind:'capabilities'|'vehicles'; row?:Capability|Vehicle}>()
  const capacityTable = useSortedRows(capacities.data?.items ?? [], { type: c => c.vehicle_type_name, ownership: c => ownershipLabels[c.ownership], capacity: c => Number(c.capacity_t), axles: c => c.axle_count, status: c => c.is_active ? 0 : 1 })
  const vehicleTable = useSortedRows(vehicles.data?.items ?? [], { plate: v => v.plate, description: v => v.description, status: v => !v.is_active ? 2 : v.is_available ? 0 : 1 })
  return <section className="quote-panel"><h2>Capacidades e frota</h2><p className="quote-caption">Declare os conjuntos que opera sem informar placas. O cadastro individual é opcional e permanece privado à sua empresa.</p>
    {editing ? <FleetEditor key={`${editing.kind}:${editing.row?.id??'new'}`} companyId={companyId} kind={editing.kind} initial={editing.row} capabilities={capacities.data?.items??[]} close={()=>{setEditing(undefined);capacities.reload();vehicles.reload()}} /> : <>
    <div className="quote-actions"><Button onClick={()=>setEditing({kind:'capabilities'})}>Nova capacidade</Button><Button variant="outline" disabled={!capacities.data?.items.some(c=>c.is_active)} onClick={()=>setEditing({kind:'vehicles'})}>Cadastrar veículo</Button></div>
    <h3>Capacidades comerciais</h3>{capacities.loading || capacities.error ? <State loading={capacities.loading} error={capacities.error} retry={capacities.reload}/> : !capacities.data?.items.length ? <p>Nenhuma capacidade declarada. Informe tipo, capacidade e disponibilidade para apoiar novas cotações.</p> : <div className="quote-table-wrap"><table className="quote-table"><SortableHead columns={[['type', 'Tipo / implemento'], ['ownership', 'Vínculo'], ['capacity', 'Capacidade'], ['axles', 'Eixos'], ['status', 'Situação'], ['', 'Ação']]} sort={capacityTable.sort} onSort={capacityTable.onSort} /><tbody>{capacityTable.rows.map(c=><tr key={c.id}><td><strong>{c.vehicle_type_name}</strong><small>{c.implement_name??'Implemento não informado'}</small></td><td>{ownershipLabels[c.ownership]}</td><td>{quantity(c.capacity_t)} t</td><td>{c.axle_count??'Não informado'}</td><td><Badge status={c.is_active?'ACTIVE':'EXPIRED'}>{c.is_active?'Ativa':'Inativa'}</Badge></td><td><Button variant="outline" onClick={()=>setEditing({kind:'capabilities',row:c})}>Editar capacidade</Button></td></tr>)}</tbody></table></div>}
    <h3>Veículos individuais</h3>{vehicles.loading || vehicles.error ? <State loading={vehicles.loading} error={vehicles.error} retry={vehicles.reload}/> : !vehicles.data?.items.length ? <p>Nenhum veículo individual cadastrado.</p> : <div className="quote-table-wrap"><table className="quote-table"><SortableHead columns={[['plate', 'Código / placa'], ['description', 'Descrição'], ['status', 'Disponibilidade'], ['', 'Ação']]} sort={vehicleTable.sort} onSort={vehicleTable.onSort} /><tbody>{vehicleTable.rows.map(v=><tr key={v.id}><td><strong>{v.plate}</strong><small>{v.code}</small></td><td>{v.description||'—'}</td><td>{!v.is_active?'Inativo':v.is_available?'Disponível':'Indisponível'}</td><td><Button variant="outline" onClick={()=>setEditing({kind:'vehicles',row:v})}>Editar veículo</Button></td></tr>)}</tbody></table></div>}
    </>}
  </section>
}
