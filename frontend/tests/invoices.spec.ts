import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockMasterData } from './master-data-fixtures'
import { mockQuotation } from './quotation-fixtures'
for (const carrier of [true, false]) test(`Faturamento ${carrier ? 'CARRIER' : 'SHIPPER'}: permissões e proteção`, async ({ page }) => {
  const role = carrier ? 'CARRIER' : 'SHIPPER'
  await mockAuth(page, role); await mockQuotation(page, role, true); await mockMasterData(page)
  const docs = ['1', '2'].map(id => ({ id, number: `DEV-${id}`, contract_id: 'contract-1', contract_number: 'CTR-DEV-01', company_name: 'Embarcador Teste', carrier_name: 'Transportadora Teste', origin: 'Santos/SP', destination: 'Campinas/SP', issue_date: '2026-10-03', freight_value: '26000.00', volume: '48.000', unit: 't' }))
  let row = { id: 'invoice-1', invoice_number: 'FAT-2026-000001', company_name: 'Embarcador Teste', carrier_name: 'Transportadora Teste', issue_date: '2026-10-03', due_date: '2026-12-25', total_value: '52000.00', ctes_total: '52000.00', difference: '0.00', notes: '', submitted_at: null as string | null, status: carrier ? 'DRAFT' : 'SUBMITTED', cte_count: 2, ctes: docs }
  let fail = true; let creates = 0; let submits = 0
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    if (path === '/ctes') return route.fulfill({ json: { items: docs, total: 2, page: 1, page_size: 20 } })
    if (path === '/invoices' && route.request().method() === 'POST') {
      creates++; const payload = route.request().postDataJSON()
      expect(payload.cte_ids).toEqual(['1', '2']); expect(payload.total_value).toBeUndefined(); expect(payload.invoice_number).toBeUndefined()
      if (fail) { fail = false; return route.fulfill({ status: 500, json: { detail: 'Falha temporária' } }) }
      return route.fulfill({ json: row })
    }
    if (path === '/invoices') return route.fulfill({ json: { items: [row], total: 1, page: 1, page_size: 20 } })
    if (path === '/invoices/invoice-1/corrections') return route.fulfill({ json: [] })
    if (path === '/invoices/invoice-1/audits') return route.fulfill({ json: [] })
    if (path.startsWith('/invoices/invoice-1')) {
      if (route.request().method() === 'POST') { submits++; await new Promise(r => setTimeout(r, 250)); row = { ...row, status: route.request().postDataJSON().status, submitted_at: new Date().toISOString() } }
      return route.fulfill({ json: row })
    }
    return route.fallback()
  })
  await login(page, role); await expect(page).toHaveURL(new RegExp(carrier ? '/carrier$' : '/app$')); await page.goto(`${carrier ? '/carrier' : '/app'}/invoices`)
  if (carrier) {
    await page.getByRole('link', { name: '+ Nova cobrança', exact: true }).click()
    await page.getByRole('link', { name: 'Voltar', exact: true }).click()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await page.getByRole('link', { name: '+ Nova cobrança', exact: true }).click()
    await page.getByLabel('Vencimento', { exact: true }).fill('2026-12-25')
    for (const box of await page.getByRole('checkbox').all()) await box.check()
    await page.getByRole('link', { name: 'Voltar', exact: true }).click()
    await expect(page.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeVisible()
    await page.getByRole('button', { name: 'Continuar editando' }).click()
    await expect(page.getByLabel('Vencimento', { exact: true })).toHaveValue('2026-12-25')
    expect(await page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented })).toBe(true)
    await page.getByRole('button', { name: 'Salvar rascunho' }).click()
    await expect(page.getByRole('alert')).toContainText('Não foi possível concluir')
    await expect(page.getByLabel('Vencimento', { exact: true })).toHaveValue('2026-12-25')
    await page.getByRole('button', { name: 'Salvar rascunho' }).click()
    await expect(page.getByRole('heading', { name: row.invoice_number })).toBeVisible()
    expect(creates).toBe(2)
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    expect(await page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented })).toBe(false)
    await page.getByRole('button', { name: 'Revisar e enviar' }).click()
    expect(submits).toBe(0)
    const review = page.getByRole('alertdialog', { name: 'Enviar cobrança?' })
    await expect(review).toContainText('R$ 52.000,00')
    await expect(review).toContainText('Embarcador Teste')
    await review.getByRole('button', { name: 'Enviar cobrança', exact: true }).dblclick()
    await expect(page.getByText('Enviada', { exact: true })).toBeVisible(); expect(submits).toBe(1)
    await expect(page.getByText('Rascunho salvo. Revise os dados antes de enviar a cobrança.')).toHaveCount(0)
  } else {
    await expect(page.getByRole('link', { name: /Nova cobrança|Cadastrar fatura/ })).toHaveCount(0)
    await page.getByRole('link', { name: row.invoice_number }).click()
    await expect(page.getByRole('button', { name: 'Revisar e enviar' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'CT-es da fatura' })).toBeVisible()
  }
  for (const width of [1600, 1366, 1024, 768]) { await page.setViewportSize({ width, height: 1000 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true) }
  await page.screenshot({ path: `../docs/validation/sprint/invoices-${role}-detail.png`, fullPage: true })
})

test('SHIPPER devolve fatura divergente com motivo e preserva histórico', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER')
  let status='DIVERGENT'; let reason=''
  const invoice={id:'correction-demo',invoice_number:'FAT-DEMO',company_name:'Embarcador',carrier_name:'Transportadora',issue_date:'2026-10-09',due_date:'2026-10-30',total_value:'100.00',ctes_total:'100.00',difference:'0.00',submitted_at:'2026-10-09T12:00:00Z',cte_count:0,ctes:[],notes:''}
  await page.route('**/api/v1/invoices/correction-demo**', async route=>{
    const path=new URL(route.request().url()).pathname
    if(path.endsWith('/return-for-correction')){reason=route.request().postDataJSON().reason;status='DRAFT';return route.fulfill({json:{...invoice,status}})}
    if(path.endsWith('/corrections'))return route.fulfill({json:reason?[{id:'history',reason,created_at:'2026-10-09T12:00:00Z',resubmitted_at:null,snapshot:invoice}]:[]})
    if(path.endsWith('/audits'))return route.fulfill({json:[]})
    return route.fulfill({json:{...invoice,status}})
  })
  await login(page,'SHIPPER',true);await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/invoices/correction-demo')
  await page.getByRole('button',{name:'Devolver para correção',exact:true}).click()
  const dialog=page.getByRole('alertdialog')
  await expect(dialog.getByRole('button',{name:'Confirmar devolução'})).toBeDisabled()
  await dialog.getByLabel('Motivo da devolução').fill('Substituir documento divergente')
  await dialog.getByRole('button',{name:'Confirmar devolução'}).click()
  await expect(page.getByText('Aguardando correção e reenvio pela transportadora.')).toBeVisible()
  await page.reload();await expect(page.getByText('Substituir documento divergente')).toBeVisible()
  await expect(page.getByRole('button',{name:'Devolver para correção',exact:true})).toHaveCount(0)
})

for (const [status, detail] of [
  [409, 'CT-e já vinculado a outra fatura.'],
  [422, 'Agrupe CT-es do mesmo Embarcador e contexto de filiais.'],
] as const) test(`Cobrança preserva dados e informa o motivo da recusa HTTP ${status}`, async ({ page }) => {
  await mockAuth(page, 'CARRIER'); await mockQuotation(page, 'CARRIER', true); await mockMasterData(page)
  await page.route('**/api/v1/ctes?**', route => route.fulfill({ json: {
    items: [{ id: 'document-1', number: 'DEV-1', freight_value: '26000.00', company_name: 'Embarcador Teste', contract_number: 'CTR-DEV-01', origin: 'Santos/SP', destination: 'Campinas/SP', issue_date: '2026-10-03' }], total: 1, page: 1, page_size: 20,
  } }))
  const requestIds: string[] = []
  await page.route('**/api/v1/invoices', route => {
    requestIds.push(route.request().postDataJSON().request_id)
    return route.fulfill({ status, json: { detail } })
  })
  await login(page, 'CARRIER'); await expect(page).toHaveURL(/\/carrier$/)
  await page.goto('/carrier/invoices/new')
  await page.getByRole('checkbox').check()
  await page.getByLabel('Vencimento', { exact: true }).fill('2026-12-25')
  await page.getByLabel('Observações (opcional)').fill('Conferir os documentos antes do envio')
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.getByRole('button', { name: 'Salvar rascunho', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText(detail)
    await expect(page.getByRole('button', { name: 'Salvar rascunho', exact: true })).toBeEnabled()
  }
  expect(requestIds).toHaveLength(2)
  expect(requestIds[1]).toBe(requestIds[0])
  await expect(page.getByRole('checkbox')).toBeChecked()
  await expect(page.getByLabel('Vencimento', { exact: true })).toHaveValue('2026-12-25')
  await expect(page.getByLabel('Observações (opcional)')).toHaveValue('Conferir os documentos antes do envio')
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.getByRole('alert').scrollIntoViewIfNeeded()
    await page.screenshot({ path: `../docs/validation/system-review-20261029/invoice-error-${status}-${width}.png`, fullPage: false })
  }
  await page.getByRole('link', { name: 'Voltar', exact: true }).click()
  await expect(page.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeVisible()
})

for (const role of ['SHIPPER', 'CARRIER'] as const) test(`Faturas ${role}: devolução aparece Em correção na lista e no detalhe`, async ({ page }) => {
  await mockAuth(page, role); await mockQuotation(page, role, true); await mockMasterData(page)
  const returned = { id: 'returned-invoice', invoice_number: 'FAT-DEV-CORRECAO', carrier_name: 'Transportadora Teste', company_name: 'Embarcador Teste', issue_date: '2026-10-03', due_date: '2026-12-25', total_value: '100.00', ctes_total: '100.00', difference: '0.00', status: 'DRAFT', submitted_at: '2026-10-03T12:00:00Z', cte_count: 0, ctes: [], notes: '' }
  const draft = { ...returned, id: 'new-draft', invoice_number: 'FAT-DEV-RASCUNHO', submitted_at: null }
  await page.route('**/api/v1/invoices**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/corrections') || path.endsWith('/audits')) return route.fulfill({ json: [] })
    if (path.endsWith('/returned-invoice')) return route.fulfill({ json: returned })
    return route.fulfill({ json: { items: role === 'CARRIER' ? [returned, draft] : [returned], total: role === 'CARRIER' ? 2 : 1, page: 1, page_size: 20 } })
  })
  const base = role === 'CARRIER' ? '/carrier' : '/app'
  await login(page, role); await expect(page).toHaveURL(new RegExp(`${base}$`))
  await page.goto(`${base}/invoices`)
  await expect(page.getByRole('row').filter({ hasText: returned.invoice_number })).toContainText('Em correção')
  if (role === 'CARRIER') await expect(page.getByRole('row').filter({ hasText: draft.invoice_number })).toContainText('Rascunho')
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `../docs/validation/system-review-20261029/invoices-${role}-${width}.png`, fullPage: false })
  }
  await page.getByRole('link', { name: returned.invoice_number }).click()
  await expect(page.locator('.invoice-detail > p .quote-badge')).toHaveText('Em correção')
  await expect(page.getByRole('button', { name: 'Cancelar cobrança', exact: true })).toHaveCount(0)
})
