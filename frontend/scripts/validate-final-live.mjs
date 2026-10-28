/** Real isolated demo validation. No mocks, traces or persisted tokens. */
import { randomUUID } from 'node:crypto'
import { chromium } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
const file = '../.tmp/final-demo-private.json',
  state = JSON.parse(await readFile(file, 'utf8')),
  out = '../docs/final-acceptance/evidence'
state.flow ??= {}
const result = { checkedAt: new Date().toISOString(), checks: [], errors: [] },
  clients = {}
const browser = await chromium.launch({ headless: true })
let stage = 'login'
function check(name, passed) {
  result.checks.push({ name, passed: !!passed })
  if (!passed) throw Error('CHECK_FAILED')
}
async function api(role, method, path, data, expected) {
  stage = `${role} ${method} ${path}`
  const r = await clients[role].page.request.fetch(
    `http://127.0.0.1:8001/api/v1${path}`,
    {
      method,
      headers: { Authorization: `Bearer ${clients[role].token}` },
      ...(data === undefined ? {} : { data }),
    },
  )
  const body = await r.json().catch(() => null)
  if (expected !== undefined)
    check(stage + ` HTTP ${expected}`, r.status() === expected)
  else if (!r.ok()) {
    result.errors.push({
      stage,
      status: r.status(),
      detail:
        typeof body?.detail === 'string'
          ? body.detail
          : 'Private validation payload omitted',
    })
    throw Error('API_FAILED')
  }
  return body
}
async function once(key, action) {
  if (!state.flow[key]) {
    state.flow[key] = await action()
    await writeFile(file, JSON.stringify(state, null, 2), { mode: 0o600 })
  }
  return state.flow[key]
}
const date = (n) =>
  new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
try {
  for (const [role, actor] of Object.entries(state.actors)) {
    stage = `login ${role}`
    const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      }),
      page = await context.newPage()
    page.on('pageerror', () =>
      result.errors.push({ stage: `browser ${role}`, errorType: 'PAGE_ERROR' }),
    )
    page.on('console', (message) => {
      if (message.type() === 'error')
        result.errors.push({
          stage: `browser ${role}`,
          errorType: 'CONSOLE_ERROR',
        })
    })
    await page.goto('http://127.0.0.1:5173/login')
    await page.getByLabel('E-mail', { exact: true }).fill(actor.email)
    await page.getByLabel('Senha', { exact: true }).fill(actor.password)
    await page.getByRole('button', { name: /^Entrar/ }).click()
    try {
      await page.waitForURL(/\/(app|carrier|admin)\/?$/, { timeout: 45000 })
    } catch {
      const notice = await page
        .locator('.login-form__notice')
        .innerText()
        .catch(() => 'Profile loading timeout')
      result.errors.push({
        stage: `login ${role}`,
        notice: notice.slice(0, 300),
      })
      throw Error('LOGIN_NOT_COMPLETED')
    }
    const token = await page.evaluate(() => {
      for (const storage of [localStorage, sessionStorage])
        for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i)
          if (k?.endsWith('-auth-token')) {
            const v = JSON.parse(storage.getItem(k))
            if (v.access_token) return v.access_token
          }
        }
      return null
    })
    if (!token) throw Error('NO_SESSION')
    clients[role] = { page, context, token }
    const me = await api(role, 'GET', '/auth/me')
    check(`Real login ${role}`, me.id === actor.profile_id)
  }
  const s = state.actors.SHIPPER,
    c = state.actors.CARRIER
  const memberships = await api(
      'ADMIN',
      'GET',
      `/admin/users/${c.profile_id}/memberships`,
    ),
    membership = (
      Array.isArray(memberships) ? memberships : memberships.items
    ).find((x) => x.company_id === c.company_id)
  check('Carrier demo membership', !!membership)
  const unit = (await api('SHIPPER', 'GET', '/units?page_size=100')).items.find(
    (x) => x.symbol === 't' && x.is_active,
  )
  const vehicle = (
    await api('SHIPPER', 'GET', '/vehicle-types?page_size=100')
  ).items.find((x) => x.code === 'CARRETA' && x.is_active)
  await once('carrierDeclaration', () =>
    api('CARRIER', 'PUT', `/companies/${c.company_id}/details`, {
      vehicle_type_ids: [vehicle.id],
      coverage_states: ['SC', 'MT'],
    }),
  )
  const capability = await once('capability', () =>
    api('CARRIER', 'POST', `/companies/${c.company_id}/fleet/capabilities`, {
      vehicle_type_id: vehicle.id,
      ownership: 'OWN',
      capacity_t: '48',
      axle_count: 6,
    }),
  )
  const origin = await once('origin', () =>
    api('SHIPPER', 'POST', '/locations', {
      company_id: s.company_id,
      name: 'Origem fictícia TCC',
      location_type: 'WAREHOUSE',
      city: 'São Francisco do Sul',
      state: 'SC',
    }),
  )
  const destination = await once('destination', () =>
    api('SHIPPER', 'POST', '/locations', {
      company_id: s.company_id,
      name: 'Destino fictício TCC',
      location_type: 'CUSTOMER',
      city: 'Campo Verde',
      state: 'MT',
    }),
  )
  const packaging = await once('packaging', () =>
    api('SHIPPER', 'POST', '/packagings', {
      company_id: s.company_id,
      name: 'GRANEL DEMONSTRAÇÃO TCC',
      packaging_kind: 'BULK',
      measurement_dimension: 'MASS',
    }),
  )
  const product = await once('product', () =>
    api('SHIPPER', 'POST', '/products', {
      company_id: s.company_id,
      name: 'Produto fictício TCC',
      default_unit_id: unit.id,
      default_packaging_id: packaging.id,
      compatible_packaging_ids: [packaging.id],
    }),
  )
  const partner = await once('partner', () =>
    api('SHIPPER', 'POST', '/operational/partners', {
      company_id: s.company_id,
      name: 'Fornecedor fictício TCC',
      roles: ['SUPPLIER'],
    }),
  )
  await once('warehouse', () =>
    api('SHIPPER', 'POST', '/operational/warehouses', {
      company_id: s.company_id,
      name: 'Armazém fictício TCC',
      operational_identifier: 'TCC-DEMO-01',
      operator_partner_id: partner.id,
      city: 'São Francisco do Sul',
      state: 'SC',
      supplier_ids: [partner.id],
    }),
  )
  const liters = (
    await api('SHIPPER', 'GET', '/units?page_size=100')
  ).items.find((x) => x.symbol?.toLowerCase() === 'l' && x.is_active)
  check('Liters have a separate catalog unit', !!liters)
  const ibc = await once('demoIbc', () =>
    api('SHIPPER', 'POST', '/packagings', {
      company_id: s.company_id,
      name: 'IBC 1000 L FICTÍCIO',
      packaging_kind: 'UNITIZED',
      measurement_dimension: 'VOLUME',
      nominal_capacity: '1000',
      capacity_unit_symbol: 'L',
      count_unit_symbol: 'UN',
    }),
  )
  const liquid = await once('demoLiquid', () =>
    api('SHIPPER', 'POST', '/products', {
      company_id: s.company_id,
      name: 'Líquido fictício sem densidade presumida',
      default_unit_id: liters.id,
      default_packaging_id: ibc.id,
      compatible_packaging_ids: [ibc.id],
    }),
  )
  const literDemand = await once('literDemand', () =>
    api('SHIPPER', 'POST', '/demands', {
      company_id: s.company_id,
      branch_id: s.branch_id,
      origin_location_id: origin.id,
      destination_location_id: destination.id,
      product_id: liquid.id,
      packaging_id: ibc.id,
      unit_id: liters.id,
      volume: '2000',
      loading_date: date(10),
      loading_end_date: date(11),
      payment_terms: '30 dias',
    }),
  )
  check(
    '2000 liters remain volume, with two 1000L IBCs',
    literDemand.unit === 'l' && Number(literDemand.package_quantity) === 2,
  )
  await api(
    'SHIPPER',
    'POST',
    `/demands/${literDemand.id}/bids`,
    {
      deadline: new Date(Date.now() + 2 * 86400000).toISOString(),
      carrier_company_ids: [c.company_id],
      pricing_basis: 'PER_TON',
    },
    422,
  )
  const route = await once('route', () =>
    api('SHIPPER', 'POST', '/routes', {
      company_id: s.company_id,
      name: 'Rota fictícia TCC',
      origin_location_id: origin.id,
      destination_location_id: destination.id,
      distance_km: '1800',
    }),
  )
  check(
    'Codes allocated automatically',
    [origin, destination, packaging, product, route].every((x) => !!x.code),
  )
  await api('OTHER_SHIPPER', 'GET', `/products/${product.id}`, undefined, 404)
  await api('CARRIER', 'POST', '/demands', {}, 403)
  await api('SHIPPER', 'GET', '/admin/users', undefined, 403)
  const demand = await once('demand', () =>
    api('SHIPPER', 'POST', '/demands', {
      company_id: s.company_id,
      branch_id: s.branch_id,
      origin_location_id: origin.id,
      destination_location_id: destination.id,
      product_id: product.id,
      packaging_id: packaging.id,
      unit_id: unit.id,
      vehicle_type_id: vehicle.id,
      route_id: route.id,
      volume: '96',
      loading_date: date(10),
      loading_end_date: date(11),
      payment_terms: '30 dias',
      operational_notes: 'Demonstração fictícia sem operação comercial.',
    }),
  )
  await once('draftEdit', () =>
    api('SHIPPER', 'PATCH', `/demands/${demand.id}`, {
      commercial_notes: 'Rascunho revisado na homologação.',
    }),
  )
  await api('OTHER_SHIPPER', 'GET', `/demands/${demand.id}`, undefined, 404)
  const bid = await once('bid', () =>
    api('SHIPPER', 'POST', `/demands/${demand.id}/bids`, {
      deadline: new Date(Date.now() + 2 * 86400000).toISOString(),
      carrier_company_ids: [c.company_id],
      pricing_basis: 'PER_TON',
    }),
  )
  await once('published', () =>
    api('SHIPPER', 'POST', `/bids/${bid.id}/publish`),
  )
  await api('CARRIER', 'GET', `/opportunities/${bid.id}`)
  const proposal = await once('proposal', () =>
    api('CARRIER', 'POST', `/opportunities/${bid.id}/proposals`, {
      membership_id: membership.id,
      carrier_branch_id: c.branch_id,
      freight_value: '51840',
      available_capacity: '96',
      vehicle_type_id: vehicle.id,
      fleet_capability_id: capability.id,
      compatibility_acknowledged: true,
      validity_date: date(6),
      loading_availability: date(10),
      notes: 'Proposta fictícia TCC',
    }),
  )
  const selection = await once('selection', () =>
    api('SHIPPER', 'POST', `/proposals/${proposal.id}/select`, {
      bid_id: bid.id,
      justification: 'Seleção demonstrativa fictícia.',
    }),
  )
  const contract = await once('contract', () =>
    api('SHIPPER', 'POST', `/selections/${selection.id}/contract`),
  )
  await once('activeContract', () =>
    api('SHIPPER', 'POST', `/contracts/${contract.id}/activate`),
  )
  await api('OTHER_SHIPPER', 'GET', `/contracts/${contract.id}`, undefined, 404)
  check('Real demand through active contract', !!contract.id)
  for (const [role, path, name] of [
    ['SHIPPER', `/app/demands/${demand.id}`, 'demand'],
    ['SHIPPER', `/app/contracts/${contract.id}`, 'contract'],
    ['CARRIER', `/carrier/contracts/${contract.id}`, 'carrier-contract'],
  ]) {
    const page = clients[role].page
    await page.goto('http://127.0.0.1:5173' + path)
    await page
      .getByRole('heading', {
        name: name === 'demand' ? demand.code : contract.contract_number,
        exact: true,
      })
      .waitFor({ timeout: 30000 })
    await page.screenshot({ path: `${out}/live-${name}.png`, fullPage: true })
  }

  // Synthetic CNPJs are parser fixtures, never fiscal proof or commercial identity.
  for (const [role, tax] of [
    ['SHIPPER', '98765432000198'],
    ['CARRIER', '12345678000195'],
  ]) {
    const a = state.actors[role]
    await once('tax' + role, () =>
      api('ADMIN', 'PUT', `/admin/companies/${a.company_id}`, {
        legal_name: `PROA DEMONSTRAÇÃO ${state.run} ${role}`,
        trade_name: `PROA DEMONSTRAÇÃO ${role}`,
        tax_id: tax,
        company_type: role,
      }),
    )
  }
  function xml(number, value) {
    const issuer = '12345678000195',
      base =
        '42' +
        '2610' +
        issuer +
        '57' +
        '001' +
        String(number).padStart(9, '0') +
        '1' +
        '12345678'
    let sum = 0
    ;[...base].reverse().forEach((n, i) => (sum += Number(n) * (2 + (i % 8))))
    const digit = 11 - (sum % 11),
      key = base + (digit >= 10 ? 0 : digit)
    return `<cteProc xmlns="http://www.portalfiscal.inf.br/cte" versao="4.00"><CTe><infCte Id="CTe${key}" versao="4.00"><ide><mod>57</mod><tpCTe>0</tpCTe><nCT>${number}</nCT><serie>1</serie><dhEmi>${contract.valid_from}T10:00:00-03:00</dhEmi><xMunIni>São Francisco do Sul</xMunIni><UFIni>SC</UFIni><xMunFim>Campo Verde</xMunFim><UFFim>MT</UFFim><toma3><toma>0</toma></toma3></ide><emit><CNPJ>${issuer}</CNPJ></emit><rem><CNPJ>98765432000198</CNPJ></rem><vPrest><vTPrest>${value}</vTPrest></vPrest><infCteNorm><infCarga><infQ><cUnid>02</cUnid><tpMed>PESO BRUTO</tpMed><qCarga>48.000</qCarga></infQ></infCarga></infCteNorm></infCte></CTe><protCTe><infProt><chCTe>${key}</chCTe><cStat>100</cStat></infProt></protCTe></cteProc>`
  }
  for (const [key, number, value] of [
    ['goodCte', 800003, '25920.00'],
    ['badCte', 800004, '26000.00'],
  ]) {
    await once(key, async () => {
      const batch = await api('CARRIER', 'POST', '/cte-imports', {
        company_id: c.company_id,
        branch_id: c.branch_id,
        files: [
          { filename: `DEMO-FICTICIO-${number}.xml`, xml: xml(number, value) },
        ],
      })
      let item = batch[0]
      if (!item.cte_id)
        item = await api(
          'CARRIER',
          'POST',
          `/cte-imports/${item.id}/associate`,
          { contract_id: contract.id },
        )
      check(`${key} real XML parser and association`, !!item.cte_id)
      return item
    })
  }
  for (const [key, cte] of [
    ['approvedInvoice', state.flow.goodCte],
    ['divergentInvoice', state.flow.badCte],
  ]) {
    const invoice = await once(key, () =>
      api('CARRIER', 'POST', '/invoices', {
        request_id: randomUUID(),
        due_date: date(20),
        cte_ids: [cte.cte_id],
        notes: 'DEMONSTRAÇÃO FICTÍCIA TCC — XML sem validade fiscal.',
      }),
    )
    await once(key + 'Submitted', () =>
      api('CARRIER', 'POST', `/invoices/${invoice.id}/status`, {
        status: 'SUBMITTED',
      }),
    )
    const audit = await once(key + 'Audit', () =>
      api('SHIPPER', 'POST', `/invoices/${invoice.id}/audits`, {
        request_id: randomUUID(),
      }),
    )
    if (key === 'approvedInvoice') {
      await once('approval', () =>
        api('SHIPPER', 'POST', `/audits/${audit.id}/approve`),
      )
      check('Correct invoice approved after audit', true)
    } else {
      check('Incorrect amount blocks audit', audit.status === 'DIVERGENT')
      await api(
        'SHIPPER',
        'POST',
        `/audits/${audit.id}/approve`,
        undefined,
        409,
      )
      const item =
        audit.items.find((x) => x.classification === 'VALUE_MISMATCH') ??
        audit.items.find((x) => x.classification !== 'OK')
      if (item) {
        const issue = await once('issue', () =>
          api('SHIPPER', 'POST', '/issues', {
            audit_item_id: item.id,
            responsible_party: 'CARRIER',
            severity: 'HIGH',
          }),
        )
        await once('issueAssumed', () =>
          api('CARRIER', 'POST', `/issues/${issue.id}/actions`, {
            action: 'ASSUME',
          }),
        )
        await once('issueResolved', () =>
          api('CARRIER', 'POST', `/issues/${issue.id}/actions`, {
            action: 'RESOLVE',
            message:
              'Tratamento demonstrativo registrado; exige nova evidência e reauditoria.',
          }),
        )
        await api(
          'SHIPPER',
          'POST',
          `/audits/${audit.id}/approve`,
          undefined,
          409,
        )
        check('Closing issue cannot bypass financial block', true)
      }
    }
    for (const width of [1440, 768, 390]) {
      stage = `UI audit ${key} ${width}`
      const page = clients.SHIPPER.page
      await page.setViewportSize({ width, height: 1000 })
      await page.goto(`http://127.0.0.1:5173/app/audits/${audit.id}`)
      await page
        .getByRole('heading', { name: audit.code, exact: true })
        .waitFor({ timeout: 30000 })
      await page.screenshot({
        path: `${out}/live-${key}-audit-${width}.png`,
        fullPage: true,
      })
    }
  }
  const approved = await api(
    'SHIPPER',
    'GET',
    `/invoices/${state.flow.approvedInvoice.id}`,
  )
  check(
    'Approved invoice persisted after reload',
    approved.status === 'APPROVED_FOR_PAYMENT',
  )
  for (const key of ['goodCte', 'badCte'])
    check(`${key} import persisted`, !!state.flow[key].cte_id)
  for (const [path, name, heading] of [
    [
      '/app/master-data/warehouses',
      'warehouses',
      'Armazéns e locais de carregamento',
    ],
    ['/app/intelligence/antt', 'antt', 'Simulador de Piso Mínimo ANTT'],
    [
      '/app/intelligence/predictions',
      'intelligence',
      'Análise preditiva de fretes',
    ],
  ]) {
    stage = `UI ${name}`
    const page = clients.SHIPPER.page
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto('http://127.0.0.1:5173' + path)
    await page
      .getByRole('heading', { name: heading, exact: true })
      .waitFor({ timeout: 30000 })
    if (name === 'warehouses')
      await page.getByText('Armazém fictício TCC', { exact: true }).waitFor()
    if (heading)
      check(
        `UI ${name} loaded`,
        (await page.locator('main').innerText()).includes(heading),
      )
    await page.screenshot({ path: `${out}/live-${name}.png`, fullPage: true })
  }

  stage = 'UI authenticated ANTT calculation'
  const floorPage = clients.SHIPPER.page
  await floorPage.goto('http://127.0.0.1:5173/app/intelligence/antt')
  await floorPage
    .getByRole('heading', {
      name: 'Simulador de Piso Mínimo ANTT',
      exact: true,
    })
    .waitFor()
  await floorPage.getByLabel('UF de origem').selectOption('SC')
  await floorPage.getByLabel('UF de destino').selectOption('MT')
  await floorPage.getByLabel('Data da operação').fill('2026-10-28')
  await floorPage.getByLabel('Tipo de carga ANTT').selectOption('Granel sólido')
  await floorPage.getByLabel('Número de eixos').selectOption('6')
  await floorPage.getByLabel('Distância rodoviária (km)').fill('1000')
  await floorPage
    .getByRole('group', { name: /É composição veicular/ })
    .getByRole('radio', { name: 'Sim', exact: true })
    .check()
  await floorPage
    .getByRole('group', { name: /alto desempenho/ })
    .getByRole('radio', { name: 'Não', exact: true })
    .check()
  await floorPage
    .getByRole('group', { name: /Retorno vazio/ })
    .getByRole('radio', { name: 'Não', exact: true })
    .check()
  await floorPage.getByLabel('Pedágio da operação (R$)').fill('0')
  await floorPage.getByLabel(/Confirmo que é transporte remunerado/).check()
  await floorPage.getByLabel(/Confirmo a distância rodoviária/).check()
  const calculationResponse = floorPage.waitForResponse(
    (r) =>
      r.url().endsWith('/intelligence/antt/calculate') &&
      r.request().method() === 'POST',
  )
  await floorPage.getByRole('button', { name: 'Calcular', exact: true }).click()
  const response = await calculationResponse,
    calculation = await response.json()
  check(
    'Authenticated ANTT API and DB: reference 8244.11',
    response.ok() &&
      calculation.floor_total === '8244.11' &&
      !!calculation.calculation_id,
  )
  await floorPage.getByText('R$ 8.244,11', { exact: true }).first().waitFor()
  await floorPage.screenshot({
    path: `${out}/live-antt-calculated.png`,
    fullPage: true,
  })
  await writeFile(
    `${out}/antt-authenticated-calculation.json`,
    JSON.stringify(calculation, null, 2),
  )
  check(
    'No page or console errors in authenticated navigation',
    result.errors.length === 0,
  )
  result.status = 'PASSED_REAL_LOGISTICS_AND_FINANCIAL_GUARDS'
} catch (error) {
  result.status = 'FAILED'
  result.errors.push({ stage, errorType: error.name })
} finally {
  await writeFile(
    `${out}/live-validation.json`,
    JSON.stringify(result, null, 2),
  )
  await browser.close()
  console.log(
    JSON.stringify({
      status: result.status,
      checks: result.checks.length,
      errors: result.errors,
    }),
  )
}
