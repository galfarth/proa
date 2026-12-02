import { expect, test, type Page } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { bid, demand, carrierCompany, mockQuotation, shipperCompany } from './quotation-fixtures'
import { catalogIds, mockMasterData, selectCatalog } from './master-data-fixtures'

const postal = { provider: 'BrasilAPI CEP', postal_code: '01001000', street: 'Praça da Sé', district: 'Sé', city: 'São Paulo', state: 'SP', legal_name: '', trade_name: '', number: '', complement: '', tax_id: '' }
const company = { ...postal, provider: 'BrasilAPI CNPJ', tax_id: '11222333000181', legal_name: 'Empresa de Teste LTDA', trade_name: 'Empresa de Teste', number: '10', complement: 'Sala 2' }
const secondTax = '11444777000161'
async function setup(page: Page, role: 'SHIPPER' | 'ADMIN' | 'CARRIER' = 'SHIPPER') {
  await mockAuth(page, role); await mockQuotation(page, role === 'ADMIN' ? 'SHIPPER' : role, true)
  const catalogs = await mockMasterData(page)
  await page.route('**/api/v1/integrations/postal-code/*', route => route.fulfill({ json: postal }))
  await page.route('**/api/v1/integrations/cnpj/*', route => route.fulfill({ json: company }))
  await page.route('**/api/v1/integrations/municipalities?**', route => route.fulfill({ json: { items: [{ ibge_code: '3550308', name: 'São Paulo', state: 'SP' }] } }))
  return catalogs
}
async function enter(page: Page, role: 'SHIPPER' | 'ADMIN' | 'CARRIER' = 'SHIPPER') {
  await login(page, role)
  await expect(page).toHaveURL(new RegExp(`/${role === 'SHIPPER' ? 'app' : role === 'CARRIER' ? 'carrier' : 'admin'}$`))
}
async function capture(page: Page, name: string) {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `../docs/validation/autofill-20261029/${name}-${width}.png`, fullPage: false })
  }
}
function adminCompany() {
  return { id: 'company', legal_name: 'Empresa existente', trade_name: 'Empresa existente', tax_id: '', company_type: 'SHIPPER', is_active: true, details: {}, branches: [], vehicle_types: [] }
}

test('CNPJ preenche empresa e filial sem clicar em aplicar nem salvar automaticamente', async ({ page }) => {
  await setup(page, 'ADMIN')
  let writes = 0
  await page.route('**/api/v1/admin/companies**', route => {
    if (route.request().method() !== 'GET') writes++
    return route.fulfill({ json: { items: [adminCompany()], total: 1 } })
  })
  await page.route('**/api/v1/companies/company', route => route.fulfill({ json: adminCompany() }))
  await enter(page, 'ADMIN'); await page.goto('/admin/companies')
  await page.getByRole('button', { name: 'Nova empresa', exact: true }).click()
  await page.getByLabel('CNPJ', { exact: true }).fill(company.tax_id)
  await expect(page.getByLabel('Razão social', { exact: true })).toHaveValue(company.legal_name)
  await expect(page.getByLabel('Nome fantasia', { exact: true })).toHaveValue(company.trade_name)
  expect(writes).toBe(0)
  await capture(page, 'company-cnpj')
  await page.getByRole('button', { name: 'Voltar', exact: true }).click()
  await page.getByRole('button', { name: 'Sair sem salvar', exact: true }).click()
  await page.getByRole('button', { name: 'Editar empresa e filiais' }).click()
  await page.getByLabel('CNPJ da filial (opcional)').fill(company.tax_id)
  await expect(page.getByLabel('Nome da filial', { exact: true })).toHaveValue(company.trade_name)
  await expect(page.getByLabel('Cidade', { exact: true })).toHaveValue('São Paulo')
  await expect(page.getByLabel('UF', { exact: true })).toHaveValue('SP')
  await page.getByLabel('Cidade', { exact: true }).fill('Cidade revisada')
  await page.getByLabel('CNPJ da filial (opcional)').fill('123')
  await expect(page.getByLabel('Nome da filial', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Cidade', { exact: true })).toHaveValue('Cidade revisada')
  expect(writes).toBe(0)
})

test('mudança de CNPJ limpa sugestões antigas e preserva campos editados, inclusive vazios', async ({ page }) => {
  await setup(page, 'ADMIN')
  await page.route('**/api/v1/admin/companies**', route => route.fulfill({ json: { items: [], total: 0 } }))
  await page.route('**/api/v1/integrations/cnpj/*', route => route.fulfill({ json: route.request().url().endsWith(secondTax) ? { ...company, tax_id: secondTax, legal_name: 'Outra Empresa LTDA', trade_name: '' } : company }))
  await enter(page, 'ADMIN'); await page.goto('/admin/companies')
  await page.getByRole('button', { name: 'Nova empresa', exact: true }).click()
  await page.getByLabel('CNPJ', { exact: true }).fill(company.tax_id)
  await expect(page.getByLabel('Razão social', { exact: true })).toHaveValue(company.legal_name)
  await page.getByLabel('Nome fantasia', { exact: true }).fill('')
  await page.getByLabel('CNPJ', { exact: true }).fill(secondTax)
  await expect(page.getByLabel('Razão social', { exact: true })).toHaveValue('Outra Empresa LTDA')
  await expect(page.getByLabel('Nome fantasia', { exact: true })).toHaveValue('')
})

test('CNPJ atrasado não preenche dados de outra empresa', async ({ page }) => {
  await setup(page)
  let release: () => void = () => {}
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/v1/integrations/cnpj/*', async route => {
    if (route.request().url().endsWith(company.tax_id)) { await gate; await route.fulfill({ json: company }).catch(() => {}) }
    else await route.fulfill({ json: { ...company, tax_id: secondTax, trade_name: 'Segunda Empresa', street: 'Rua da Segunda Empresa', postal_code: '', complement: '' } })
  })
  await enter(page); await page.goto('/app/master-data/locations')
  await page.getByRole('button', { name: 'Cadastrar local', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('CNPJ / CPF', { exact: true }).fill(company.tax_id)
  await expect(dialog.getByText('Consultando CNPJ…')).toBeVisible()
  await dialog.getByLabel('CNPJ / CPF', { exact: true }).fill(secondTax)
  await expect(dialog.getByLabel('Nome', { exact: true })).toHaveValue('Segunda Empresa')
  release()
  await expect(dialog.getByLabel('Logradouro', { exact: true })).toHaveValue('Rua da Segunda Empresa')
  await expect(dialog.getByLabel('Complemento', { exact: true })).toHaveValue('')
})

test('CEP novo indisponível limpa somente valores automáticos do endereço anterior', async ({ page }) => {
  await setup(page)
  await page.route('**/api/v1/integrations/postal-code/*', route => route.request().url().endsWith('01001000') ? route.fulfill({ json: postal }) : route.fulfill({ status: 503, json: {} }))
  await enter(page); await page.goto('/app/master-data/locations')
  await page.getByRole('button', { name: 'Cadastrar local', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('CEP', { exact: true }).fill('01001000')
  await expect(dialog.getByLabel('Cidade', { exact: true })).toHaveValue('São Paulo')
  await dialog.getByLabel('Logradouro', { exact: true }).fill('Rua revisada')
  await dialog.getByLabel('CEP', { exact: true }).fill('99999999')
  await expect(dialog.getByText(/Consulta indisponível/)).toBeVisible()
  await expect(dialog.getByLabel('Cidade', { exact: true })).toHaveValue('')
  await expect(dialog.getByLabel('Logradouro', { exact: true })).toHaveValue('Rua revisada')
})

const partner = { id: 'partner', name: 'Parceiro Teste', code: 'PAR-000001', roles: ['CUSTOMER'], identity_status: 'PENDING', is_active: true }
async function operational(page: Page) {
  const writes: Record<string, unknown>[] = []
  await page.route('**/api/v1/operational/**', route => {
    if (route.request().method() !== 'GET') { writes.push(route.request().postDataJSON()); return route.fulfill({ json: { id: 'saved', code: 'TEST-1' } }) }
    return route.fulfill({ json: new URL(route.request().url()).pathname.endsWith('/partners') ? [partner] : [] })
  })
  return writes
}
test('CNPJ do parceiro preenche nomes sem confirmar identidade ou escolher papéis', async ({ page }) => {
  await setup(page); const writes = await operational(page)
  await enter(page); await page.goto('/app/master-data/partners')
  await page.getByRole('button', { name: 'Cadastrar parceiro', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Cadastrar parceiro' })
  await dialog.getByLabel('CNPJ', { exact: true }).fill(company.tax_id)
  await expect(dialog.getByLabel('Nome', { exact: true })).toHaveValue(company.trade_name)
  await expect(dialog.getByLabel('Razão social', { exact: true })).toHaveValue(company.legal_name)
  await expect(dialog.getByLabel('Validação de identidade')).toHaveValue('PENDING')
  await expect(dialog.getByRole('checkbox', { name: 'Cliente', exact: true })).not.toBeChecked()
  expect(writes).toHaveLength(0)
  await dialog.getByRole('checkbox', { name: 'Cliente', exact: true }).check()
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(writes[0]).toMatchObject({ name: company.trade_name, legal_name: company.legal_name, tax_id: company.tax_id })
  expect(writes[0]).not.toHaveProperty('street')
})

for (const kind of ['addresses', 'warehouses'] as const) test(`CEP preenche ${kind} e identifica município IBGE por nome e UF exatos`, async ({ page }) => {
  await setup(page); const writes = await operational(page)
  await enter(page)
  if (kind === 'warehouses') {
    await page.goto('/app/master-data/warehouses')
    await page.getByRole('button', { name: 'Cadastrar armazém', exact: true }).click()
  } else {
    await page.goto('/app/master-data/partners')
    await page.getByRole('button', { name: 'Ver destinos', exact: true }).click()
    await page.getByRole('heading', { name: 'Endereços de entrega', exact: true }).locator('..').getByRole('button', { name: 'Adicionar', exact: true }).click()
  }
  const dialog = page.getByRole('dialog', { name: kind === 'warehouses' ? 'Cadastrar armazém' : 'Cadastrar endereço' })
  await dialog.getByLabel(kind === 'warehouses' ? 'Nome' : 'Nome do local', { exact: true }).fill('Local de teste')
  if (kind === 'warehouses') await dialog.getByLabel('Identificador operacional', { exact: true }).fill('ARM-TESTE')
  await dialog.getByLabel('Número', { exact: true }).fill('99')
  await dialog.getByLabel('CEP', { exact: true }).fill(postal.postal_code)
  await expect(dialog.getByRole('combobox', { name: 'Município / UF' })).toHaveValue('São Paulo/SP')
  await expect(dialog.getByLabel('Logradouro', { exact: true })).toHaveValue(postal.street)
  await expect(dialog.getByLabel('Número', { exact: true })).toHaveValue('99')
  await capture(page, kind)
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(writes).toHaveLength(1)
  expect(writes[0]).toMatchObject({ city: 'São Paulo', state: 'SP', postal_code: postal.postal_code, street: postal.street, number: '99', company_id: shipperCompany })
  if (kind === 'addresses') expect(writes[0].ibge_code).toBe('3550308')
  else expect(writes[0]).not.toHaveProperty('ibge_code')
  expect(writes[0].latitude).toBeUndefined()
})

test('armazém por CNPJ preenche nome e endereço e salva o CNPJ sem máscara', async ({ page }) => {
  await setup(page); const writes = await operational(page)
  await enter(page)
  await page.goto('/app/master-data/warehouses')
  await page.getByRole('button', { name: 'Cadastrar armazém', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Cadastrar armazém' })
  await dialog.getByLabel('CNPJ do armazém', { exact: true }).fill('11.222.333/0001-81')
  await expect(dialog.getByLabel('Nome', { exact: true })).toHaveValue(company.trade_name)
  await expect(dialog.getByLabel('Logradouro', { exact: true })).toHaveValue(company.street)
  await expect(dialog.getByRole('combobox', { name: 'Município / UF' })).toHaveValue('São Paulo/SP')
  await dialog.getByLabel('Identificador operacional', { exact: true }).fill('ARM-CNPJ')
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(writes[0]).toMatchObject({ tax_id: company.tax_id, name: company.trade_name, street: company.street, number: company.number, city: 'São Paulo', state: 'SP' })
  expect(writes[0]).not.toHaveProperty('contact_phone')
})

test('rota preenche nome por locais e preserva um nome revisado', async ({ page }) => {
  await setup(page); await enter(page); await page.goto('/app/master-data/routes')
  await page.getByRole('button', { name: 'Cadastrar rota', exact: true }).click()
  await selectCatalog(page, 'Origem da rota', 'PORTO', 'São Francisco')
  await selectCatalog(page, 'Destino da rota', 'DESTINO', 'Campo Verde')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Nome', { exact: true })).toHaveValue('São Francisco do Sul/SC → Campo Verde/MT')
  await expect(dialog.getByLabel('Distância (km)', { exact: true })).toHaveValue('')
  await dialog.getByLabel('Nome', { exact: true }).fill('Nome revisado')
  await selectCatalog(page, 'Destino da rota', 'PORTO', 'São Francisco')
  await expect(dialog.getByLabel('Nome', { exact: true })).toHaveValue('Nome revisado')
})

test('proposta preenche veículo exigido somente quando consta na declaração da transportadora', async ({ page }) => {
  await setup(page, 'CARRIER')
  await page.route(`**/api/v1/opportunities/${bid.id}`, route => route.fulfill({ json: { ...bid, demand: { ...demand, vehicle_type_id: catalogIds.vehicle_type_id }, my_proposals: [] } }))
  await page.route(`**/api/v1/companies/${carrierCompany}`, route => route.fulfill({ json: { vehicle_types: [{ id: catalogIds.vehicle_type_id, name: 'Carreta', is_active: true }] } }))
  await enter(page, 'CARRIER'); await page.goto(`/carrier/opportunities/${bid.id}/proposal`)
  await expect(page.getByLabel('Tipo de veículo da proposta', { exact: true })).toHaveValue(catalogIds.vehicle_type_id)
  await expect(page.getByLabel('Capacidade disponível (t)', { exact: true })).toHaveValue('')
  await page.getByLabel('Tipo de veículo da proposta', { exact: true }).selectOption('')
  await page.getByLabel('Observações (opcional)', { exact: true }).fill('Conferir frota')
  await expect(page.getByLabel('Tipo de veículo da proposta', { exact: true })).toHaveValue('')
})

test('Empresa CARRIER: CNPJ preenche endereço e contato público, sem inventar responsável', async ({ page }) => {
  await setup(page, 'CARRIER')
  await page.route(`**/api/v1/companies/${carrierCompany}`, route => route.fulfill({ json: { ...adminCompany(), id: carrierCompany, company_type: 'CARRIER', tax_id: company.tax_id, details: { contact_name: '' } } }))
  await page.route('**/api/v1/integrations/cnpj/*', route => route.fulfill({ json: { ...company, contact_email: 'contato@example.test', contact_phone: '11900000000' } }))
  await enter(page, 'CARRIER'); await page.goto('/carrier/company')
  await page.getByLabel('Telefone', { exact: true }).fill('11911111111')
  await expect(page.getByLabel('E-mail de contato', { exact: true })).toHaveValue('contato@example.test')
  await expect(page.getByLabel('Logradouro', { exact: true })).toHaveValue(company.street)
  await expect(page.getByLabel('Telefone', { exact: true })).toHaveValue('11911111111')
  await expect(page.getByLabel('Contato', { exact: true })).toHaveValue('')
})

test('CEP não seleciona um município de outra UF ou nome apenas parecido', async ({ page }) => {
  await setup(page); const writes = await operational(page)
  await page.route('**/api/v1/integrations/municipalities?**', route => {
    expect(new URL(route.request().url()).searchParams.get('state')).toBe('SP')
    return route.fulfill({ json: { items: [{ ibge_code: '0000001', name: 'São Paulo', state: 'MG' }, { ibge_code: '0000002', name: 'São Paulo do Teste', state: 'SP' }] } })
  })
  await enter(page); await page.goto('/app/master-data/warehouses')
  await page.getByRole('button', { name: 'Cadastrar armazém', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Cadastrar armazém' })
  await dialog.getByLabel('Nome', { exact: true }).fill('Local de teste')
  await dialog.getByLabel('Identificador operacional', { exact: true }).fill('ARM-TESTE')
  const response = page.waitForResponse(r => r.url().includes('/integrations/municipalities?'))
  await dialog.getByLabel('CEP', { exact: true }).fill(postal.postal_code)
  await response
  await expect(dialog.getByRole('combobox', { name: 'Município / UF' })).toHaveValue('')
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  expect(writes).toHaveLength(0)
})

test('trocar CEP após CNPJ limpa endereço antigo e mantém a identificação da empresa', async ({ page }) => {
  await setup(page)
  await page.route('**/api/v1/integrations/postal-code/*', route => route.request().url().endsWith(postal.postal_code) ? route.fulfill({ json: postal }) : route.fulfill({ status: 503, json: {} }))
  await enter(page); await page.goto('/app/master-data/locations')
  await page.getByRole('button', { name: 'Cadastrar local', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('CNPJ / CPF', { exact: true }).fill(company.tax_id)
  await expect(dialog.getByLabel('Número', { exact: true })).toHaveValue(company.number)
  await dialog.getByLabel('CEP', { exact: true }).fill('99999999')
  await expect(dialog.getByText(/Consulta indisponível/)).toBeVisible()
  await expect(dialog.getByLabel('Número', { exact: true })).toHaveValue('')
  await expect(dialog.getByLabel('Cidade', { exact: true })).toHaveValue('')
  await expect(dialog.getByLabel('Nome', { exact: true })).toHaveValue(company.trade_name)
})

test('CNPJ não mistura endereço empresarial com outro CEP informado manualmente', async ({ page }) => {
  await setup(page)
  await page.route('**/api/v1/integrations/postal-code/*', route => route.fulfill({ json: { ...postal, postal_code: '89201000', city: 'Joinville', state: 'SC' } }))
  await enter(page); await page.goto('/app/master-data/locations')
  await page.getByRole('button', { name: 'Cadastrar local', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('CEP', { exact: true }).fill('89201000')
  await expect(dialog.getByLabel('Cidade', { exact: true })).toHaveValue('Joinville')
  await dialog.getByLabel('CNPJ / CPF', { exact: true }).fill(company.tax_id)
  await expect(dialog.getByLabel('Nome', { exact: true })).toHaveValue(company.trade_name)
  await expect(dialog.getByLabel('Cidade', { exact: true })).toHaveValue('Joinville')
  await expect(dialog.getByLabel('Número', { exact: true })).toHaveValue('')
})

test('retirar vínculo de frota remove veículo que não consta na declaração da empresa', async ({ page }) => {
  await setup(page, 'CARRIER')
  await page.route(`**/api/v1/companies/${carrierCompany}`, route => route.fulfill({ json: { vehicle_types: [] } }))
  await page.route(`**/api/v1/companies/${carrierCompany}/fleet/capabilities`, route => route.fulfill({ json: { items: [{ id: 'capacity', vehicle_type_id: 'fleet-vehicle', vehicle_type_name: 'Carreta da capacidade', capacity_t: '32', is_active: true }] } }))
  await enter(page, 'CARRIER'); await page.goto(`/carrier/opportunities/${bid.id}/proposal`)
  await page.getByLabel('Capacidade comercial da frota').selectOption('capacity')
  await expect(page.getByLabel('Tipo de veículo da proposta', { exact: true })).toHaveValue('fleet-vehicle')
  await page.getByLabel('Capacidade comercial da frota').selectOption('')
  await expect(page.getByLabel('Tipo de veículo da proposta', { exact: true })).toHaveValue('')
})

test('armazém permite pesquisar e selecionar município e UF sem CEP', async ({ page }) => {
  await setup(page); const writes = await operational(page)
  await page.route('**/api/v1/integrations/municipalities?**', route => {
    expect(new URL(route.request().url()).searchParams.get('query')).toBe('blumenau')
    return route.fulfill({ json: { items: [{ ibge_code: '4202404', name: 'Blumenau', state: 'SC' }] } })
  })
  await enter(page); await page.goto('/app/master-data/warehouses')
  await page.getByRole('button', { name: 'Cadastrar armazém', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Cadastrar armazém' })
  await dialog.getByLabel('Nome', { exact: true }).fill('Armazém de teste')
  await dialog.getByLabel('Identificador operacional', { exact: true }).fill('ARM-TESTE')
  await dialog.getByRole('combobox', { name: 'Município / UF' }).fill('blumenau')
  await dialog.getByRole('option', { name: /Blumenau\/SC/ }).click()
  await expect(dialog.getByRole('combobox', { name: 'Município / UF' })).toHaveValue('Blumenau/SC')
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(writes).toHaveLength(1)
  expect(writes[0]).toMatchObject({ city: 'Blumenau', state: 'SC', company_id: shipperCompany })
})

test('busca de município encerra carregamento na falha e permite tentar novamente', async ({ page }) => {
  await setup(page); await operational(page)
  let calls = 0
  await page.route('**/api/v1/integrations/municipalities?**', route => {
    calls++
    return calls === 1
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: { items: [{ ibge_code: '4202404', name: 'Blumenau', state: 'SC' }] } })
  })
  await enter(page); await page.goto('/app/master-data/warehouses')
  await page.getByRole('button', { name: 'Cadastrar armazém', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Cadastrar armazém' })
  await dialog.getByRole('combobox', { name: 'Município / UF' }).fill('blumenau')
  await expect(dialog.getByRole('alert')).toBeVisible({ timeout: 2000 })
  expect(calls).toBe(1)
  await expect(dialog.getByText('Consultando IBGE…', { exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Tentar novamente', exact: true }).click()
  await dialog.getByRole('option', { name: /Blumenau\/SC/ }).click()
  await expect(dialog.getByRole('combobox', { name: 'Município / UF' })).toHaveValue('Blumenau/SC')
})
