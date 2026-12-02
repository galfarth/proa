import { expect, test, type Page } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockMasterData } from './master-data-fixtures'
import { mockQuotation } from './quotation-fixtures'

type Role = 'ADMIN' | 'SHIPPER' | 'CARRIER'

async function prepareCatalogs(page: Page, role: Role = 'ADMIN') {
  await mockAuth(page, role)
  if (role !== 'ADMIN') await mockQuotation(page, role)
  const catalogs = await mockMasterData(page)
  // The shared fixture also serves private catalogs. Global API responses have no company.
  for (const resource of ['units', 'vehicle-types']) {
    for (const record of catalogs[resource]) delete record.company_id
  }
  return catalogs
}

function catalogRow(page: Page, code: string) {
  return page.getByRole('row').filter({ has: page.getByRole('cell', { name: code, exact: true }) })
}

async function loginToCatalogs(page: Page, role: Role = 'ADMIN', remember = false) {
  await login(page, role, remember)
  const destinations = { ADMIN: '/admin', SHIPPER: '/app', CARRIER: '/carrier' }
  await expect(page).toHaveURL(new RegExp(`${destinations[role]}$`))
  if (role === 'ADMIN') await expect(page.getByRole('heading', { name: 'Unidades', exact: true })).toBeVisible()
}

test('ADMIN: navegação própria, F5, isolamento das rotas e logout', async ({ page }) => {
  await prepareCatalogs(page)
  const catalogRequests: URL[] = []
  page.on('request', request => {
    const url = new URL(request.url())
    if (/\/api\/v1\/(units|vehicle-types)$/.test(url.pathname)) catalogRequests.push(url)
  })
  await loginToCatalogs(page, 'ADMIN', true)
  await expect(page).toHaveURL(/\/admin$/)
  await expect(page.getByRole('heading', { name: 'Unidades', exact: true })).toBeVisible()
  const sidebar = page.getByRole('complementary', { name: 'Menu Administrador' })
  const catalogs = page.getByRole('navigation', { name: 'Catálogos globais', exact: true })
  await expect(sidebar).toBeVisible()
  await expect(page.getByRole('banner').getByText('Teste ADMIN', { exact: true })).toBeVisible()
  await expect(sidebar.getByRole('link', { name: 'Config. operacional', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(catalogs.getByRole('link', { name: 'Unidades', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('button', { name: 'Nova demanda', exact: true })).toHaveCount(0)
  await expect(sidebar.getByRole('link', { name: /Demandas|Oportunidades|Minhas propostas/ })).toHaveCount(0)
  await expect(page.getByLabel('Empresa ativa')).toHaveCount(0)
  await expect(page.getByLabel('Filial ativa')).toHaveCount(0)

  await catalogs.getByRole('link', { name: 'Tipos de veículo', exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/vehicle-types$/)
  await expect(page.getByRole('heading', { name: 'Tipos de veículo', exact: true })).toBeVisible()
  await expect(catalogs.getByRole('link', { name: 'Tipos de veículo', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(catalogs.getByRole('link', { name: 'Unidades', exact: true })).not.toHaveAttribute('aria-current', 'page')
  await expect(sidebar.getByRole('link', { name: 'Config. operacional', exact: true })).toHaveAttribute('aria-current', 'page')
  await page.reload()
  await expect(catalogRow(page, 'CARRETA')).toBeVisible()
  for (const path of ['/app', '/carrier']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/admin$/)
    await expect(catalogRow(page, 'TON')).toBeVisible()
  }
  expect(catalogRequests.length).toBeGreaterThan(0)
  expect(catalogRequests.every(url => !url.searchParams.has('company_id'))).toBe(true)
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/admin/vehicle-types')
  await expect(page).toHaveURL(/\/login$/)
  expect(await page.evaluate(() => [...Object.values(localStorage), ...Object.values(sessionStorage)]
    .some(value => value.includes('test-refresh-token')))).toBe(false)
})

test('unidades: cadastro global, edição imutável e inativação reversível', async ({ page }) => {
  const catalogs = await prepareCatalogs(page)
  await loginToCatalogs(page)
  await page.getByRole('button', { name: 'Cadastrar unidade', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Código', { exact: false })).toHaveAttribute('readonly', '')
  await expect(dialog.getByLabel('Código', { exact: false })).not.toHaveAttribute('required', '')
  await dialog.getByLabel('Nome', { exact: false }).fill('Litros')
  await dialog.getByLabel('Símbolo', { exact: false }).fill('l')
  await dialog.getByLabel('Dimensão', { exact: false }).selectOption('VOLUME')
  await dialog.getByLabel('Casas decimais', { exact: false }).fill('2')
  const creation = page.waitForRequest(request => request.url().endsWith('/units') && request.method() === 'POST')
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  expect((await creation).postDataJSON()).toEqual({ name: 'Litros', symbol: 'l', measurement_dimension: 'VOLUME', decimal_precision: 2 })
  const row = catalogRow(page, 'UNI-000001')
  await expect(row).toContainText('Litros')
  await expect(page.getByText('Cadastro salvo. Código atribuído: UNI-000001.', { exact: true })).toBeVisible()
  await row.getByRole('button', { name: 'Editar Litros', exact: true }).click()
  await expect(dialog.getByLabel('Código', { exact: false })).toHaveAttribute('readonly', '')
  await expect(dialog.getByLabel('Código', { exact: false })).toHaveValue('UNI-000001')
  for (const label of ['Símbolo', 'Dimensão', 'Casas decimais']) {
    await expect(dialog.getByLabel(label, { exact: false })).toBeDisabled()
  }
  await expect(dialog.getByLabel('Símbolo', { exact: false })).toHaveValue('l')
  await expect(dialog.getByLabel('Dimensão', { exact: false })).toHaveValue('VOLUME')
  await expect(dialog.getByLabel('Casas decimais', { exact: false })).toHaveValue('2')
  await dialog.getByLabel('Nome', { exact: false }).fill('Litro revisado')
  const update = page.waitForRequest(request => request.url().includes('/units/') && request.method() === 'PATCH')
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  expect((await update).postDataJSON()).toEqual({ name: 'Litro revisado' })
  await expect(row).toContainText('Litro revisado')

  await row.getByRole('button', { name: 'Inativar', exact: true }).click()
  await expect(page.getByRole('alertdialog')).toContainText('As operações anteriores manterão a referência a este cadastro.')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(row).toContainText('Ativo')
  await row.getByRole('button', { name: 'Inativar', exact: true }).click()
  const inactivation = page.waitForRequest(request => request.url().includes('/units/') && request.method() === 'PATCH')
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  expect((await inactivation).postDataJSON()).toEqual({ is_active: false })
  await expect(row).toHaveCount(0)
  await page.getByLabel('Situação', { exact: true }).selectOption('false')
  await expect(row).toContainText('Inativo')
  await row.getByRole('button', { name: 'Ativar', exact: true }).click()
  const activation = page.waitForRequest(request => request.url().includes('/units/') && request.method() === 'PATCH')
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  expect((await activation).postDataJSON()).toEqual({ is_active: true })
  await page.getByLabel('Situação', { exact: true }).selectOption('true')
  await expect(row).toContainText('Ativo')
  expect(catalogs.units.find(record => record.code === 'UNI-000001')).toMatchObject({ name: 'Litro revisado', symbol: 'l', measurement_dimension: 'VOLUME', decimal_precision: 2, is_active: true })
})

test('tipos de veículo: criar, editar, inativar e ativar sem vínculo de empresa', async ({ page }) => {
  await prepareCatalogs(page)
  await loginToCatalogs(page)
  await page.getByRole('link', { name: 'Tipos de veículo', exact: true }).click()
  await page.getByRole('button', { name: 'Cadastrar tipo de veículo', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Código', { exact: false })).toHaveAttribute('readonly', '')
  await dialog.getByLabel('Nome', { exact: false }).fill('Truck')
  await dialog.getByRole('textbox', { name: 'Descrição', exact: true }).fill('Veículo de três eixos')
  await expect(dialog.getByLabel('Categoria', { exact: true })).toHaveValue('RIGID')
  await dialog.getByLabel('Quantidade de eixos', { exact: true }).fill('3')
  const creation = page.waitForRequest(request => request.url().endsWith('/vehicle-types') && request.method() === 'POST')
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  expect((await creation).postDataJSON()).toEqual({ name: 'Truck', description: 'Veículo de três eixos', category: 'RIGID', axle_count: 3 })
  const row = catalogRow(page, 'VTP-000001')
  await expect(row).toContainText('Truck')
  await expect(row).toContainText('Caminhão rígido · 3 eixos')
  await row.getByRole('button', { name: 'Editar Truck', exact: true }).click()
  await expect(dialog.getByRole('textbox', { name: 'Descrição', exact: true })).toHaveValue('Veículo de três eixos')
  await dialog.getByLabel('Nome', { exact: false }).fill('Truck revisado')
  await dialog.getByRole('textbox', { name: 'Descrição', exact: true }).fill('Descrição revisada')
  const update = page.waitForRequest(request => request.url().includes('/vehicle-types/') && request.method() === 'PATCH')
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  expect((await update).postDataJSON()).toEqual({ name: 'Truck revisado', description: 'Descrição revisada' })
  await expect(row).toContainText('Truck revisado')
  for (const [action, status, active] of [['Inativar', 'Inativo', 'false'], ['Ativar', 'Ativo', 'true']]) {
    await row.getByRole('button', { name: action, exact: true }).click()
    const mutation = page.waitForRequest(request => request.url().includes('/vehicle-types/') && request.method() === 'PATCH')
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
    expect((await mutation).postDataJSON()).toEqual({ is_active: active === 'true' })
    await page.getByLabel('Situação', { exact: true }).selectOption(active)
    await expect(row).toContainText(status)
  }
})

test('unidades: código automático e precisão inteira entre zero e seis', async ({ page }) => {
  await prepareCatalogs(page)
  let mutations = 0
  page.on('request', request => { if (request.url().includes('/api/v1/units') && request.method() === 'POST') mutations++ })
  await loginToCatalogs(page)
  await page.getByRole('button', { name: 'Cadastrar unidade', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const save = dialog.getByRole('button', { name: 'Salvar cadastro', exact: true })
  const code = dialog.getByLabel('Código', { exact: false })
  await expect(code).toHaveAttribute('readonly', '')
  await expect(code).not.toHaveAttribute('required', '')
  for (const [label, value, maxLength] of [['Nome', 'Contagem', '160'], ['Símbolo', 'ct', '20']]) {
    const field = dialog.getByLabel(label, { exact: false })
    await expect(field).toHaveAttribute('required', '')
    await expect(field).toHaveAttribute('maxlength', maxLength)
    await save.click()
    await expect(field).toBeFocused()
    await field.fill(value)
  }
  const dimension = dialog.getByLabel('Dimensão', { exact: false })
  for (const value of ['MASS', 'COUNT', 'VOLUME', 'OTHER']) {
    await dimension.selectOption(value)
    await expect(dimension).toHaveValue(value)
  }
  const precision = dialog.getByLabel('Casas decimais', { exact: false })
  for (const value of ['-1', '7', '1.5']) {
    await precision.fill(value)
    await save.click()
    await expect(precision).toBeFocused()
    expect(await precision.evaluate(input => (input as HTMLInputElement).validity.valid)).toBe(false)
  }
  expect(mutations).toBe(0)
  for (const value of ['0', '6']) {
    await precision.fill(value)
    expect(await precision.evaluate(input => (input as HTMLInputElement).validity.valid)).toBe(true)
  }
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()
  expect(mutations).toBe(0)
})

test('tipo de veículo gera código e exige nome; limita descrição', async ({ page }) => {
  await prepareCatalogs(page)
  await loginToCatalogs(page)
  await page.goto('/admin/vehicle-types')
  await page.getByRole('button', { name: 'Cadastrar tipo de veículo', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const code = dialog.getByLabel('Código', { exact: false })
  await expect(code).toHaveAttribute('readonly', '')
  await expect(code).not.toHaveAttribute('required', '')
  const name = dialog.getByLabel('Nome', { exact: false })
  await expect(name).toHaveAttribute('required', '')
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  await expect(name).toBeFocused()
  await name.fill('Truck')
  await expect(dialog.getByRole('textbox', { name: 'Descrição', exact: true })).toHaveAttribute('maxlength', '4000')
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(catalogRow(page, 'VTP-000001')).toHaveCount(0)
})

test('falha na consulta permite tentar novamente e distinguir busca vazia', async ({ page }) => {
  await prepareCatalogs(page)
  let unavailable = true
  await page.route('**/api/v1/units?**', route => unavailable
    ? route.fulfill({ status: 503, json: { detail: 'Indisponível' } })
    : route.fallback())
  await loginToCatalogs(page)
  await expect(page.getByRole('alert')).toContainText('Não foi possível acessar os cadastros.')
  unavailable = false
  await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click()
  await expect(catalogRow(page, 'TON')).toBeVisible()
  await page.getByLabel('Buscar cadastro', { exact: true }).fill('unidade inexistente')
  await expect(page.getByText('Nenhum resultado para a busca.', { exact: true })).toBeVisible()
  await page.getByLabel('Buscar cadastro', { exact: true }).clear()
  await expect(catalogRow(page, 'TON')).toBeVisible()
  await page.getByLabel('Situação', { exact: true }).selectOption('false')
  await expect(page.getByText('Nenhum cadastro encontrado.', { exact: true })).toBeVisible()
})

test('conflito preserva o formulário e falha na inativação permite repetir', async ({ page }) => {
  await prepareCatalogs(page)
  await loginToCatalogs(page)
  await page.goto('/admin/vehicle-types')
  await page.getByRole('button', { name: 'Cadastrar tipo de veículo', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nome', { exact: false }).fill('Carreta')
  await dialog.getByLabel('Quantidade de eixos', { exact: true }).fill('5')
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('O cadastro já existe')
  await expect(dialog.getByLabel('Nome', { exact: false })).toHaveValue('Carreta')
  await dialog.getByLabel('Nome', { exact: false }).fill('Veículo novo')
  await dialog.getByRole('button', { name: 'Salvar cadastro', exact: true }).click()
  const row = catalogRow(page, 'VTP-000001')
  await expect(row).toBeVisible()
  let unavailable = true
  await page.route('**/api/v1/vehicle-types/*', route => unavailable && route.request().method() === 'PATCH'
    ? route.fulfill({ status: 503, json: { detail: 'Indisponível' } })
    : route.fallback())
  await row.getByRole('button', { name: 'Inativar', exact: true }).click()
  const confirmation = page.getByRole('alertdialog')
  await confirmation.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(confirmation.getByRole('alert')).toContainText('Não foi possível acessar os cadastros.')
  unavailable = false
  await confirmation.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(confirmation).toHaveCount(0)
  await expect(row).toHaveCount(0)
})

test('SHIPPER consulta catálogos globais sem manutenção ou acesso ADMIN', async ({ page }) => {
  await prepareCatalogs(page, 'SHIPPER')
  const mutations: string[] = []
  page.on('request', request => {
    if (/\/api\/v1\/(units|vehicle-types)/.test(request.url()) && request.method() !== 'GET') mutations.push(request.url())
  })
  await loginToCatalogs(page, 'SHIPPER')
  for (const [resource, code] of [['units', 'TON'], ['vehicle-types', 'CARRETA']]) {
    await page.goto(`/app/master-data/${resource}`)
    await expect(catalogRow(page, code)).toBeVisible()
    await expect(page.getByRole('button', { name: /^Cadastrar |^Editar |^Ativar$|^Inativar$/ })).toHaveCount(0)
    await expect(page.getByRole('columnheader', { name: 'Ações', exact: true })).toHaveCount(0)
  }
  for (const path of ['/admin', '/admin/vehicle-types']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/app$/)
  }
  expect(mutations).toEqual([])
})

test('CARRIER não acessa a manutenção administrativa', async ({ page }) => {
  await prepareCatalogs(page, 'CARRIER')
  await loginToCatalogs(page, 'CARRIER')
  for (const path of ['/admin', '/admin/vehicle-types']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/carrier$/)
    await expect(page.getByRole('heading', { name: 'Unidades', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Cadastrar / })).toHaveCount(0)
  }
})

for (const width of [1440, 1024, 768, 390]) {
  test(`admin: catálogos e formulários responsivos em ${width}px`, async ({ page }) => {
    await prepareCatalogs(page)
    await page.setViewportSize({ width, height: 900 })
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    await loginToCatalogs(page)
    for (const [path, resource, title, action, code] of [
      ['/admin', 'units', 'Unidades', 'Cadastrar unidade', 'TON'],
      ['/admin/vehicle-types', 'vehicle-types', 'Tipos de veículo', 'Cadastrar tipo de veículo', 'CARRETA'],
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
      await expect(catalogRow(page, code)).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.screenshot({ path: `../docs/validation/master-data/admin/${resource}-${width}.png`, fullPage: true })
      await page.getByRole('button', { name: action, exact: true }).click()
      const dialog = page.getByRole('dialog')
      await expect(dialog).toBeVisible()
      const bounds = await dialog.evaluate(element => {
        const { left, right } = element.getBoundingClientRect()
        return { left, right, fits: element.scrollWidth <= element.clientWidth }
      })
      expect(bounds.left).toBeGreaterThanOrEqual(0)
      expect(bounds.right).toBeLessThanOrEqual(width)
      expect(bounds.fits).toBe(true)
      await page.screenshot({ path: `../docs/validation/master-data/admin/${resource}-form-${width}.png`, fullPage: true })
      await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()
    }
    expect(errors).toEqual([])
  })
}

for (const resource of ['units', 'vehicle-types']) {
  test(`${resource}: busca e paginação administrativas consultam o catálogo global`, async ({ page }) => {
    const catalogs = await prepareCatalogs(page)
    catalogs[resource].push(...Array.from({ length: 22 }, (_, index) => ({
      ...catalogs[resource][0], id: `extra-${index}`, code: `EXTRA-${index}`, name: `Cadastro extra ${index}`,
    })))
    await loginToCatalogs(page)
    await page.goto(resource === 'units' ? '/admin' : '/admin/vehicle-types')
    await expect(page.getByText('23 registro(s)', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Próxima', exact: true }).click()
    await expect(page.getByText('Página 2', { exact: true })).toBeVisible()
    await expect(page.getByRole('row')).toHaveCount(4)
    await expect(page.getByRole('button', { name: 'Próxima', exact: true })).toBeDisabled()
    await page.getByLabel('Buscar cadastro', { exact: true }).fill('EXTRA-21')
    await expect(page.getByText('Página 1', { exact: true })).toBeVisible()
    await expect(page.getByRole('row')).toHaveCount(2)
    await expect(catalogRow(page, 'EXTRA-21')).toBeVisible()
    await page.getByLabel('Buscar cadastro', { exact: true }).clear()
    await expect(page.getByText('23 registro(s)', { exact: true })).toBeVisible()
    await page.getByLabel('Buscar nos catálogos', { exact: true }).fill('EXTRA-20')
    await expect(catalogRow(page, 'EXTRA-20')).toBeVisible()
    await expect(page.getByRole('row')).toHaveCount(2)
    await page.getByLabel('Buscar nos catálogos', { exact: true }).clear()
    await expect(page.getByText('23 registro(s)', { exact: true })).toBeVisible()
  })
}
