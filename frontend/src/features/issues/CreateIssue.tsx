import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { AuditItem } from '../audits/types'
import { Field } from '../quotation/ui'
import { request } from '../quotation/api'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { Button } from '../../components/ui/Button'
import { severities, type Issue } from './types'
export function CreateIssue({ item }: { item: AuditItem }) {
 const [open,setOpen]=useState(false), [party,setParty]=useState(item.suggested_responsible_party ?? ''),[severity,setSeverity]=useState(item.severity ?? 'HIGH'),[due,setDue]=useState('')
 const navigate=useNavigate()
 return <><Button variant="outline" onClick={()=>setOpen(true)}>Gerar pendência</Button>{open&&<ActionReviewDialog title="Gerar pendência" confirmLabel="Criar pendência" confirmDisabled={!party} onClose={()=>setOpen(false)} onConfirm={async()=>{if(!party)throw new Error('Selecione o perfil responsável.');const row=await request<Issue>('/issues',{audit_item_id:item.id,responsible_party:party,severity,due_date:due||null});navigate(`/app/issues/${row.id}`)}}><h3>{item.title}</h3><p>{item.resolution_guidance}</p><Field label="Perfil responsável"><select required value={party} onChange={e=>setParty(e.target.value)}><option value="">Definir após verificar a origem</option><option value="SHIPPER">Embarcador</option><option value="CARRIER">Transportadora</option></select></Field><Field label="Severidade"><select value={severity} onChange={e=>setSeverity(e.target.value)}>{Object.entries(severities).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></Field><Field label="Prazo (opcional)" type="date" value={due} onChange={e=>setDue(e.target.value)} /><p>O contexto da divergência será vinculado automaticamente. Uma pendência já criada para este item será reaberta para consulta.</p></ActionReviewDialog>}</>
}
