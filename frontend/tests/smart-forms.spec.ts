import { test, expect, type Page } from '@playwright/test'
import { mockAuth, login } from './auth-fixtures'
import { mockQuotation, shipperCompany } from './quotation-fixtures'
import { mockMasterData, selectCatalog, catalogIds } from './master-data-fixtures'

const address = { provider: 'BrasilAPI CEP', postal_code: '01001000', street: 'Praça da Sé', district: 'Sé', city: 'São Paulo', state: 'SP', legal_name: '', trade_name: '', number: '', complement: '', tax_id: '' }
const company = { ...address, provider: 'BrasilAPI CNPJ', tax_id: '11222333000181', legal_name: 'Empresa Exemplo LTDA', trade_name: 'Exemplo', number: '10', complement: 'Sala 2' }
async function setup(page: Page) {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER')
  const catalogs = await mockMasterData(page)
  // Public services are never used by browser tests.
  await page.route(/https:\/\/(brasilapi\.com\.br|viacep\.com\.br)\//, r => r.abort())
  await login(page, 'SHIPPER')
  await expect(page).toHaveURL('/app')
  return catalogs
}
async function local(page: Page) {
  await page.goto('/app/master-data/locations')
  await page.getByRole('button', { name: 'Cadastrar local', exact: true }).click()
  return page.getByRole('dialog')
}

test('CEP completo: loading, edição preservada, cache e número manual', async ({ page }) => {
  await setup(page); let calls = 0
  await page.route('**/integrations/postal-code/*', async r => { calls++; await new Promise(resolve => setTimeout(resolve, 1200)); await r.fulfill({ json: address }) })
  const d = await local(page)
  await d.getByLabel('Logradouro', { exact: true }).fill('Rua manual')
  await d.getByLabel('Número', { exact: true }).fill('42')
  await d.getByLabel('CEP', { exact: true }).fill('01001')
  await expect(d.getByText(/CEP brasileiro completo/)).toBeVisible()
  await d.getByLabel('CEP', { exact: true }).fill('01001-000')
  await expect(d.getByText('Consultando CEP…')).toBeVisible()
  await expect(d.getByLabel('Cidade', { exact: true })).toHaveValue('São Paulo')
  await expect(d.getByLabel('Logradouro', { exact: true })).toHaveValue('Rua manual')
  await expect(d.getByLabel('Número', { exact: true })).toHaveValue('42')
  await d.getByLabel('Cidade', { exact: true }).fill('Cidade corrigida')
  await d.getByLabel('Bairro', { exact: true }).fill('')
  await d.getByLabel('CEP', { exact: true }).fill('')
  await d.getByLabel('CEP', { exact: true }).fill('01001000')
  await expect(d.getByLabel('Cidade', { exact: true })).toHaveValue('Cidade corrigida')
  await expect(d.getByLabel('Bairro', { exact: true })).toHaveValue('')
  expect(calls).toBe(1)
  await page.screenshot({ path: '../docs/validation/smart-forms/cep-desktop.png' })
})

for (const status of [404, 503]) test(`CEP ${status}: salvar endereço manual sem perder campos`, async ({ page }) => {
  await setup(page)
  await page.route('**/integrations/postal-code/*', r => r.fulfill({ status, json: { detail: 'Consulta falhou' } }))
  const d = await local(page)
  await expect(d.getByLabel('Código', { exact: true })).toHaveAttribute('readonly', '')
  await d.getByLabel('Nome', { exact: true }).fill('Local manual')
  await d.getByLabel('CEP', { exact: true }).fill('99999999')
  await expect(d.getByText(/Preencha manualmente/)).toBeVisible()
  await d.getByLabel('Logradouro', { exact: true }).fill('Rua preservada')
  await d.getByLabel('Cidade', { exact: true }).fill('Joinville')
  await d.getByLabel('UF', { exact: true }).fill('SC')
  const request = page.waitForRequest(r => r.url().endsWith('/locations') && r.method() === 'POST')
  await d.getByRole('button', { name: 'Salvar cadastro' }).click()
  const data = (await request).postDataJSON()
  expect(data.street).toBe('Rua preservada'); expect(data.company_id).toBe(shipperCompany)
  await expect(d).toHaveCount(0)
})

test('CEP obsoleto nunca substitui o endereço mais recente', async ({ page }) => {
  await setup(page)
  let release: () => void = () => {}
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/integrations/postal-code/*', async r => {
    if (r.request().url().endsWith('01001000')) { await gate; await r.fulfill({ json: address }).catch(() => {}) }
    else await r.fulfill({ json: { ...address, postal_code: '89201000', city: 'Joinville', state: 'SC' } })
  })
  const d = await local(page)
  await d.getByLabel('CEP', { exact: true }).fill('01001000'); await expect(d.getByText('Consultando CEP…')).toBeVisible()
  await d.getByLabel('CEP', { exact: true }).fill('89201000')
  await expect(d.getByLabel('Cidade', { exact: true })).toHaveValue('Joinville'); release()
  await d.getByLabel('Número', { exact: true }).fill('12')
  await expect(d.getByLabel('Cidade', { exact: true })).toHaveValue('Joinville')
})

test('CNPJ validado: preenchimento automático, campos manuais e mobile', async ({ page }) => {
  await setup(page); let calls = 0
  await page.route('**/integrations/cnpj/*', r => { calls++; return r.fulfill({ json: company }) })
  await page.route('**/integrations/postal-code/*', r => r.fulfill({ json: address }))
  const d = await local(page)
  await d.getByLabel('Nome', { exact: true }).fill('Nome escolhido')
  await d.getByLabel('CNPJ / CPF', { exact: true }).fill('11222333000180')
  await expect(d.getByText(/CNPJ inválido para consulta/)).toBeVisible(); expect(calls).toBe(0)
  await d.getByLabel('CNPJ / CPF', { exact: true }).fill('11.222.333/0001-81')
  await d.getByLabel('Número', { exact: true }).fill('99')
  await expect(d.getByText('Dados sugeridos pelo CNPJ')).toBeVisible()
  await expect(d.getByRole('button', { name: 'Aplicar sugestões aos campos disponíveis' })).toHaveCount(0)
  await expect(d.getByLabel('Cidade', { exact: true })).toHaveValue('São Paulo')
  await expect(d.getByLabel('Número', { exact: true })).toHaveValue('99')
  await expect(d.getByLabel('Nome', { exact: true })).toHaveValue('Nome escolhido')
  await expect(d.getByLabel('Complemento', { exact: true })).toHaveValue('Sala 2')
  await page.setViewportSize({ width: 390, height: 844 })
  await d.getByText('Dados sugeridos pelo CNPJ').scrollIntoViewIfNeeded()
  expect(await d.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.screenshot({ path: '../docs/validation/smart-forms/cnpj-mobile.png' })
  expect(calls).toBe(1)
})

test('CNPJ offline preserva preenchimento manual', async ({ page }) => {
  await setup(page)
  await page.route('**/integrations/cnpj/*', r => r.abort('internetdisconnected'))
  const d = await local(page)
  await d.getByLabel('CNPJ / CPF', { exact: true }).fill('11222333000181')
  await expect(d.getByText(/CNPJ: Consulta indisponível/)).toBeVisible()
  await d.getByLabel('Cidade', { exact: true }).fill('Joinville')
  await expect(d.getByLabel('Cidade', { exact: true })).toHaveValue('Joinville')
})

test('produto sugere unidade/embalagem e preserva escolha manual e re-render', async ({ page }) => {
  const catalogs = await setup(page)
  catalogs.products[0].default_unit_id = catalogIds.unit_id; catalogs.products[0].default_packaging_id = catalogIds.packaging_id
  catalogs.units.push({ id: 'kg', code: 'KG', name: 'Quilogramas', symbol: 'kg', is_active: true })
  await page.goto('/app/demands/new')
  await selectCatalog(page, 'Produto', 'KCL', 'KCL')
  await expect(page.getByRole('combobox', { name: /^Unidade/ })).toHaveValue('Toneladas (t)')
  await expect(page.getByRole('combobox', { name: 'Embalagem compatível' })).toHaveValue(catalogIds.packaging_id)
  await selectCatalog(page, 'Unidade', 'KG', 'Quilogramas')
  await page.getByLabel('Volume total').fill('96')
  await selectCatalog(page, 'Produto', 'KCL', 'KCL')
  await expect(page.getByRole('combobox', { name: /^Unidade/ })).toHaveValue('KG • Quilogramas')
  await expect(page.getByLabel('Volume total')).toHaveValue('96')
})

test('produto com uma única embalagem compatível já a deixa selecionada', async ({ page }) => {
  await setup(page)
  await page.goto('/app/demands/new')
  await selectCatalog(page, 'Produto', 'KCL', 'KCL')
  await expect(page.getByRole('combobox', { name: 'Embalagem compatível' })).toHaveValue(catalogIds.packaging_id)
})

test('rota preenche endpoints, mostra distância e invalida somente ao mudar combinação', async ({ page }) => {
  const catalogs = await setup(page)
  catalogs.routes.push({ id: 'route1', code: 'ROTA', name: 'Rota cadastrada', is_active: true, company_id: shipperCompany, origin_location_id: catalogIds.origin_location_id, destination_location_id: catalogIds.destination_location_id, distance_km: '1234.500' })
  await page.goto('/app/demands/new')
  await selectCatalog(page, 'Rota cadastrada', 'ROTA', 'Rota cadastrada')
  await expect(page.getByRole('combobox', { name: /^Origem/ })).toHaveValue('PORTO • São Francisco do Sul/SC')
  await expect(page.getByText('Distância cadastrada da rota: 1.234,5 km.')).toBeVisible()
  await selectCatalog(page, 'Origem', 'PORTO', 'São Francisco')
  await expect(page.getByRole('combobox', { name: 'Rota cadastrada' })).toHaveValue('ROTA • Rota cadastrada')
  await page.screenshot({ path: '../docs/validation/smart-forms/route-desktop.png' })
  await selectCatalog(page, 'Origem', 'DESTINO', 'Campo Verde')
  await expect(page.getByRole('combobox', { name: 'Rota cadastrada' })).toHaveValue('')
  await expect(page.getByText(/Rota removida/)).toBeVisible()
  await expect(page.getByText(/Distância cadastrada/)).toHaveCount(0)
})

test('resposta atrasada de rota não sobrescreve local manual', async ({ page }) => {
  const catalogs = await setup(page)
  catalogs.routes.push({ id: 'route1', code: 'ROTA', name: 'Rota cadastrada', is_active: true, company_id: shipperCompany, origin_location_id: catalogIds.origin_location_id, destination_location_id: catalogIds.destination_location_id })
  let release: () => void = () => {}
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route(`**/locations/${catalogIds.origin_location_id}*`, async r => { await gate; await r.fulfill({ json: catalogs.locations[0] }).catch(() => {}) })
  await page.goto('/app/demands/new')
  await selectCatalog(page, 'Rota cadastrada', 'ROTA', 'Rota cadastrada')
  await expect(page.getByText('Consultando os locais da rota…')).toBeVisible()
  await selectCatalog(page, 'Origem', 'DESTINO', 'Campo Verde'); release()
  await expect(page.getByRole('combobox', { name: /^Origem/ })).toHaveValue('DESTINO • Campo Verde/MT')
  await expect(page.getByRole('combobox', { name: 'Rota cadastrada' })).toHaveValue('')
})

test('padrão inativo não entra na nova demanda', async ({ page }) => {
  const catalogs = await setup(page)
  catalogs.products[0].default_packaging_id = catalogIds.packaging_id
  catalogs.packagings[0].is_active = false
  await page.goto('/app/demands/new')
  await selectCatalog(page, 'Produto', 'KCL', 'KCL')
  await expect(page.getByText(/padrão do produto está inativo/)).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Embalagem compatível' })).toHaveValue('')
})

test('falha ao carregar rota preserva endpoints existentes', async ({ page }) => {
  const catalogs = await setup(page)
  catalogs.routes.push({ id: 'route-broken', code: 'FALHA', name: 'Rota indisponível', is_active: true, company_id: shipperCompany, origin_location_id: 'unavailable', destination_location_id: catalogIds.destination_location_id })
  await page.route('**/locations/unavailable*', r => r.fulfill({ status: 503, json: {} }))
  await page.goto('/app/demands/new')
  await selectCatalog(page, 'Origem', 'PORTO', 'São Francisco')
  await selectCatalog(page, 'Rota cadastrada', 'FALHA', 'Rota indisponível')
  await expect(page.getByText(/Não foi possível consultar a rota/)).toBeVisible()
  await expect(page.getByRole('combobox', { name: /^Origem/ })).toHaveValue('PORTO • São Francisco do Sul/SC')
  await expect(page.getByRole('combobox', { name: 'Rota cadastrada' })).toHaveValue('')
})

test('quick-create com CEP mantém volume/contexto e combobox aceita teclado', async ({ page }) => {
  await setup(page)
  await page.route('**/integrations/postal-code/*', r => r.fulfill({ json: address }))
  await page.goto('/app/demands/new')
  await page.getByLabel('Volume total').fill('96')
  await page.getByRole('combobox', { name: /^Origem/ }).fill('Novo local CEP')
  await page.getByRole('button', { name: 'Cadastrar novo…' }).click()
  const d = page.getByRole('dialog')
  await expect(d.getByLabel('Código', { exact: true })).toHaveAttribute('readonly', '')
  await d.getByLabel('CEP', { exact: true }).fill('01001000')
  await expect(d.getByLabel('Cidade', { exact: true })).toHaveValue('São Paulo')
  await d.getByRole('button', { name: 'Salvar cadastro' }).click()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('combobox', { name: /^Origem/ })).toHaveValue('LOC-000001 • Novo local CEP')
  await expect(page.getByLabel('Volume total')).toHaveValue('96')
  const vehicle = page.getByRole('combobox', { name: 'Tipo de veículo (opcional)' })
  await vehicle.fill('CARRETA'); await expect(page.getByRole('option', { name: 'CARRETA • Carreta' })).toBeVisible()
  await vehicle.press('Enter'); await vehicle.press('Tab')
  await expect(vehicle).toHaveValue('CARRETA • Carreta')
})

for (const [symbol, name] of [['l', 'Litros'], ['sc', 'Sacos']]) {
  test(`produto preserva a unidade de ${name} sem presumir massa`, async ({ page }) => {
    const catalogs = await setup(page)
    catalogs.units[0].symbol = symbol
    catalogs.units[0].name = name
    catalogs.products[0].default_unit_id = catalogIds.unit_id
    await page.goto('/app/demands/new')
    await selectCatalog(page, 'Produto', 'KCL', 'KCL')
    await expect(page.getByRole('combobox', { name: /^Unidade/ })).toHaveValue(`${name} (${symbol})`)
    await expect(page.getByText('Um padrão do produto está inativo ou não é suportado na cotação. Selecione o cadastro manualmente.')).toHaveCount(0)
  })
}
