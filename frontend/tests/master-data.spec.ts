import { expect, test } from '@playwright/test'
import { mockAuth, login } from './auth-fixtures'
import { mockQuotation, shipperCompany } from './quotation-fixtures'
import { mockMasterData, selectCatalog } from './master-data-fixtures'

test.beforeEach(async ({ page }) => { await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER'); await mockMasterData(page) })

test('CRUD, busca, paginação, inativação e menu acessível', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message))
  await login(page, 'SHIPPER')
  await page.getByRole('button', { name: 'Cadastros', exact: true }).click()
  await page.getByRole('link', { name: 'Produtos', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Produtos', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Próxima', exact: true }).click()
  await expect(page.getByText('Página 2')).toBeVisible()
  await page.getByLabel('Buscar cadastro').fill('KCL')
  await expect(page.getByRole('row')).toHaveCount(2)
  await page.getByRole('button', { name: 'Editar KCL', exact: true }).click()
  await page.getByRole('dialog').getByLabel('Nome', { exact: false }).fill('KCL revisado')
  await page.getByRole('button', { name: 'Salvar cadastro' }).click()
  await expect(page.getByRole('cell', { name: 'KCL revisado', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Inativar', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(page.getByText('Nenhum resultado para a busca.')).toBeVisible()
  await page.getByLabel('Situação', { exact: true }).selectOption('false')
  await expect(page.getByRole('cell', { name: 'KCL revisado', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Ativar', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await page.getByLabel('Situação', { exact: true }).selectOption('true')
  await expect(page.getByRole('cell', { name: 'KCL revisado', exact: true })).toBeVisible()
  await mockMasterData(page)
  for (const resource of ['locations', 'products', 'packagings', 'units', 'vehicle-types', 'routes']) {
    await page.goto('/app/master-data/' + resource)
    for (const width of [1440, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(page.locator('.md-page')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.screenshot({ path: `../docs/validation/master-data/catalogs/${resource}-${width}.png`, fullPage: false })
    }
  }
  expect(errors).toEqual([])
})

test('quick-create preserva demanda, seleciona ID e hidrata seleção', async ({ page }) => {
  await login(page, 'SHIPPER')
  await page.getByRole('banner').getByRole('button', { name: 'Nova demanda' }).click()
  await page.getByLabel('Volume total').fill('96')
  await page.getByRole('combobox', { name: /Produto/ }).fill('Novo produto')
  await page.getByRole('button', { name: 'Cadastrar novo…' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Nome', { exact: false })).toHaveValue('Novo produto')
  await expect(dialog.getByLabel('Código', { exact: false })).toHaveAttribute('readonly', '')
  await expect(dialog.getByLabel('Código', { exact: false })).toHaveAttribute('placeholder', 'Gerado ao salvar')
  const response = page.waitForResponse(r => r.url().endsWith('/products') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Salvar cadastro' }).click()
  expect((await (await response).json()).id).toContain('created-products-')
  await expect(page.getByLabel('Volume total')).toHaveValue('96')
  await expect(page.getByRole('combobox', { name: /Produto/ })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('combobox', { name: /Produto/ })).toHaveValue('PRD-000001 • Novo produto')
  await selectCatalog(page, 'Origem', 'PORTO', 'São Francisco')
  await selectCatalog(page, 'Destino', 'DESTINO', 'Campo Verde')
  await selectCatalog(page, 'Embalagem compatível', 'BAG', 'Big Bag')
  await selectCatalog(page, 'Unidade', 'TON', 'Toneladas')
  await page.getByLabel('Distância (km)', { exact: true }).fill('1800')
  await page.getByLabel('Carregamento — início').fill('2026-12-20')
  await page.getByLabel('Carregamento — fim').fill('2026-12-21')
  await page.getByRole('button', { name: 'Continuar para condições', exact: true }).click()
  await page.getByLabel('Prazo para propostas').fill('2026-12-18T18:00')
  await page.getByLabel('Condição de pagamento', { exact: true }).selectOption('30 dias após entrega')
  await page.getByRole('button', { name: 'Escolher transportadoras', exact: true }).click()
  await page.getByRole('checkbox', { name: /Transportadora de teste/ }).check()
  const request = page.waitForRequest(r => r.url().endsWith('/demands') && r.method() === 'POST')
  const draftBidRequest = page.waitForRequest(r => r.url().includes('/demands/') && r.url().endsWith('/bids') && r.method() === 'POST')
  let published = false
  page.on('request', outgoing => { if (outgoing.url().endsWith('/publish')) published = true })
  await page.getByRole('button', { name: 'Salvar cotação como rascunho' }).click()
  const body = (await request).postDataJSON()
  const bidBody = (await draftBidRequest).postDataJSON()
  expect(bidBody.carrier_company_ids).toHaveLength(1)
  expect(bidBody.pricing_basis).toBe('TOTAL')
  expect(published).toBe(false)
  expect(body.product_id).toContain('created-products-')
  expect(body.company_id).toBe(shipperCompany)
  expect(body).not.toHaveProperty('product')
  expect(body.vehicle_type_id).toBeNull()
})

test('múltiplas empresas/filiais exigem contexto explícito e limpam o catálogo', async ({ page }) => {
  const second = '11111111-0000-4000-8000-000000000002'
  await page.route('**/api/v1/me/memberships', route => route.fulfill({ json: [
    { id: 'm1', company_id: shipperCompany, company_name: 'Empresa A', branch_id: null, branches: [{ id: 'b1', name: 'Filial A1' }, { id: 'b2', name: 'Filial A2' }] },
    { id: 'm2', company_id: second, company_name: 'Empresa B', branch_id: null, branches: [{ id: 'b3', name: 'Filial B1' }] },
  ] }))
  await login(page, 'SHIPPER')
  await expect(page.getByRole('banner').getByRole('button', { name: 'Nova demanda' })).toHaveCount(0)
  await page.getByLabel('Empresa ativa').selectOption(shipperCompany)
  await expect(page.getByLabel('Filial ativa')).toHaveValue('')
  await page.getByLabel('Filial ativa').selectOption('b2')
  await expect(page.getByRole('banner').getByRole('button', { name: 'Nova demanda' })).toBeVisible()
  await page.getByRole('button', { name: 'Cadastros', exact: true }).click()
  await page.getByRole('link', { name: 'Produtos', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'KCL', exact: true }).first()).toBeVisible()
  await page.getByLabel('Empresa ativa').selectOption(second)
  await expect(page.getByText('Filial B1', { exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'KCL', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
})

test('troca de filial após falha na publicação não reutiliza rascunho anterior', async ({ page }) => {
  await page.route('**/api/v1/me/memberships', route => route.fulfill({ json: [
    { id: 'm1', company_id: shipperCompany, company_name: 'Empresa A', branch_id: null,
      branches: [{ id: 'b1', name: 'Filial A1' }, { id: 'b2', name: 'Filial A2' }] },
  ] }))
  let failBidCreation = true
  await page.route('**/api/v1/demands/*/bids', async route => {
    if (failBidCreation) { failBidCreation = false; await route.fulfill({ status: 503, json: { detail: 'Indisponível' } }); return }
    await route.fallback()
  })
  const created: Record<string, unknown>[] = []
  const updated: string[] = []
  page.on('request', request => {
    if (request.url().endsWith('/demands') && request.method() === 'POST') created.push(request.postDataJSON())
    if (request.url().includes('/demands/') && request.method() === 'PATCH') updated.push(request.url())
  })
  await login(page, 'SHIPPER')
  await page.getByLabel('Filial ativa').selectOption('b1')
  await page.getByRole('banner').getByRole('button', { name: 'Nova demanda' }).click()
  async function fillDemand() {
    for (const [label, term, option] of [
      ['Produto', 'KCL', 'KCL'], ['Origem', 'PORTO', 'São Francisco'],
      ['Destino', 'DESTINO', 'Campo Verde'], ['Embalagem compatível', 'BAG', 'Big Bag'],
      ['Unidade', 'TON', 'Toneladas'],
    ]) await selectCatalog(page, label, term, option)
    await page.getByLabel('Volume total').fill('96')
    await page.getByLabel('Distância (km)', { exact: true }).fill('1800')
    await page.getByLabel('Carregamento — início').fill('2026-12-20')
    await page.getByLabel('Carregamento — fim').fill('2026-12-21')
    await page.getByRole('button', { name: 'Continuar para condições', exact: true }).click()
    await page.getByLabel('Prazo para propostas').fill('2026-12-18T18:00')
    await page.getByLabel('Condição de pagamento', { exact: true }).selectOption('30 dias após entrega')
    await page.getByRole('button', { name: 'Escolher transportadoras', exact: true }).click()
  }
  await fillDemand()
  await page.getByRole('checkbox', { name: /Transportadora de teste/ }).check()
  await page.getByRole('button', { name: 'Revisar e publicar', exact: true }).click()
  await page.getByRole('alertdialog', { name: 'Confirmar publicação' }).getByRole('button', { name: 'Publicar Bid', exact: true }).click()
  await expect(page.getByRole('alertdialog').getByRole('alert')).toContainText('A API está temporariamente indisponível')
  await page.getByRole('button', { name: 'Voltar e revisar' }).click()
  expect(created).toHaveLength(1)
  expect(created[0].branch_id).toBe('b1')

  await page.getByLabel('Filial ativa').selectOption('b2')
  await page.getByRole('button', { name: 'Sair sem salvar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Informações da carga e da rota' })).toBeVisible()
  await expect(page.getByLabel('Volume total')).toHaveValue('')
  await expect(page.getByRole('combobox', { name: /Produto/ })).toHaveValue('')
  await fillDemand()
  await page.getByRole('checkbox', { name: /Transportadora de teste/ }).check()
  await page.getByRole('button', { name: 'Salvar cotação como rascunho' }).click()
  await expect(page).toHaveURL(/\/app\/demands\/[^/]+$/)
  expect(created).toHaveLength(2)
  expect(created[1].branch_id).toBe('b2')
  expect(updated).toEqual([])
})
