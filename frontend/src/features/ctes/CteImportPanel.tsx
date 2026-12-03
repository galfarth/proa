import { SortableHead } from '../../components/ui/SortableHead'
import { useSortedRows } from '../../hooks/useSortedRows'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { useOrganization } from '../organization/useOrganization'
import { request, errorMessage, useResource } from '../quotation/api'
import { Field, State } from '../quotation/ui'
import { dateLabel, money, quantity } from '../quotation/format'
import type { Page } from '../quotation/types'
import type { Contract } from '../contracts/types'
import { ActionReviewDialog } from '../safety/ActionReviewDialog'
import { useUnsavedChangesGuard } from '../safety/useUnsavedChangesGuard'
type Imported = { id: string; filename: string; status: string; error: string; cte_id: string | null; parsed: Record<string, string> }
const importResults: Record<string, string> = { IMPORTED: 'Importado', PENDING_ASSOCIATION: 'Pendente de associação', REJECTED: 'Rejeitado', DUPLICATE: 'Duplicado' }
export function CteImportPanel({ onImported }: { onImported: () => void }) {
  const org = useOrganization()
  const imports = useResource<Imported[]>('/cte-imports')
  const contracts = useResource<Page<Contract>>(`/contracts?page_size=100&carrier_company_id=${org.activeCompany?.id ?? ''}&branch_id=${org.activeBranch?.id ?? ''}`)
  const [files, setFiles] = useState<File[]>([])
  const [association, setAssociation] = useState({ importId: '', contractId: '' })
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const lock = useRef(false)
  const guard = useUnsavedChangesGuard({ files: files.map(f => `${f.name}:${f.size}:${f.lastModified}`), association })
  const imported = imports.data?.find(i => i.id === association.importId)
  const contract = contracts.data?.items.find(c => c.id === association.contractId)
  async function upload() {
    if (lock.current || !org.activeCompany || !org.activeBranch) return
    if (files.length > 20 || files.some(f => f.size > 2_000_000)) { setError('Selecione até 20 XMLs, cada um com até 2 MB.'); return }
    lock.current = true; setBusy(true); setError('')
    try {
      await request('/cte-imports', { company_id: org.activeCompany.id, branch_id: org.activeBranch.id, files: await Promise.all(files.map(async f => ({ filename: f.name, xml: await f.text() }))) })
      setFiles([]); guard.markSaved({ files: [], association }); imports.reload(); onImported()
    } catch (cause) { setError(errorMessage(cause)) } finally { lock.current = false; setBusy(false) }
  }
  async function syncEmail() {
    if (lock.current || !org.activeCompany || !org.activeBranch) return
    lock.current = true; setBusy(true); setError('')
    try { await request('/cte-imports/sync-email', { company_id: org.activeCompany.id, branch_id: org.activeBranch.id }); imports.reload() }
    catch (cause) { setError(errorMessage(cause)) } finally { lock.current = false; setBusy(false) }
  }
  async function associate() {
    await request(`/cte-imports/${association.importId}/associate`, { contract_id: association.contractId })
    setReview(false); setAssociation({ importId: '', contractId: '' }); guard.markSaved({ files: files.map(f => `${f.name}:${f.size}:${f.lastModified}`), association: { importId: '', contractId: '' } }); imports.reload(); onImported()
  }
  const table = useSortedRows(imports.data ?? [], { file: row => row.filename, result: row => importResults[row.status], association: row => row.cte_id ? 1 : 0 })
  return <section className="quote-panel proa-import-panel"><h2>Importar XML</h2><p className="quote-caption">CT-es emitidos externamente. O resultado de cada arquivo fica disponível abaixo.</p><div className="proa-upload-zone" onDragOver={e => { e.preventDefault() }} onDrop={e => { e.preventDefault(); if (!busy) setFiles(Array.from(e.dataTransfer.files)) }}><Field label="Arquivos XML"><input type="file" accept=".xml,application/xml,text/xml" multiple disabled={busy} onChange={e => setFiles(Array.from(e.target.files ?? []))} /></Field><p className="quote-caption">Arraste arquivos XML para esta área ou selecione no computador. Até 20 arquivos de 2 MB.</p>{files.length > 0 && <p className="quote-caption">{files.length} arquivo(s) selecionado(s): {files.map(f => f.name).join(', ')}</p>}</div><div className="quote-actions"><Button disabled={busy || !files.length || !org.activeBranch} onClick={() => void upload()}>{busy ? 'Importando…' : 'Importar arquivos'}</Button><Button variant="outline" disabled={busy || !org.activeBranch} onClick={() => void syncEmail()}>Sincronizar e-mail</Button></div>{error && <p className="quote-error" role="alert">{error}</p>}{imports.error && <State error={imports.error} retry={imports.reload} />}<div className="quote-table-wrap"><table className="quote-table"><SortableHead columns={[['file', 'Arquivo / CT-e'], ['result', 'Resultado'], ['association', 'Associação']]} sort={table.sort} onSort={table.onSort} /><tbody>{table.rows.map(row => <tr key={row.id}><td>{row.filename}<small>{row.parsed.number}</small></td><td>{importResults[row.status]}<small>{row.error}</small></td><td>{row.cte_id ? <><Link to={`/carrier/documents/${row.cte_id}`} className="quote-link">Ver CT-e</Link><Button variant="outline" onClick={() => setAssociation({ importId: row.id, contractId: '' })}>Corrigir associação</Button></> : row.status === 'PENDING_ASSOCIATION' && <Button variant="outline" onClick={() => setAssociation({ importId: row.id, contractId: '' })}>Associar contrato</Button>}</td></tr>)}</tbody></table></div>{imported && <div><h3>Associar CT-e {imported.parsed.number}</h3><p>{imported.parsed.origin} → {imported.parsed.destination} • {money(imported.parsed.freight_value)} • {quantity(imported.parsed.volume)} t</p><Field label="Contrato"><select aria-label="Contrato" value={association.contractId} onChange={e => setAssociation(a => ({ ...a, contractId: e.target.value }))}><option value="">Selecione o contrato</option>{contracts.data?.items.filter(c => ['ACTIVE', 'COMPLETED'].includes(c.status)).map(c => <option key={c.id} value={c.id}>{c.contract_number} • {c.company_name} • {c.origin} → {c.destination}</option>)}</select></Field><Button disabled={!contract} onClick={() => setReview(true)}>Revisar associação</Button></div>}{review && imported && contract && <ActionReviewDialog title="Confirmar associação" confirmLabel="Associar CT-e" onClose={() => setReview(false)} onConfirm={associate}><dl className="quote-facts">{[['CT-e', imported.parsed.number], ['Valor', money(imported.parsed.freight_value)], ['Contrato', contract.contract_number], ['Embarcador', contract.company_name], ['Rota do contrato', `${contract.origin} → ${contract.destination}`], ['Emissão', dateLabel(imported.parsed.issue_date)]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p>Confirme que o documento pertence a esta operação. A associação atualizará o saldo dos contratos envolvidos. Documentos faturados não podem ser reassociados.</p></ActionReviewDialog>}</section>
}
