import type { Page as BrowserPage } from '@playwright/test'
import type { Bid, Demand, Membership, Opportunity, Proposal } from '../src/features/quotation/types'
export const shipperCompany = '11111111-0000-4000-8000-000000000001'
export const carrierCompany = '22222222-0000-4000-8000-000000000001'
const branch = '33333333-0000-4000-8000-000000000001'
const member = '44444444-0000-4000-8000-000000000001'
export const demand: Demand = { id: 'aaaaaaaa-0000-4000-8000-000000000001', code: 'DEM-2026-AAAAAA', company_id: shipperCompany, company_name: 'Embarcador de teste', branch_id: branch, branch_name: 'Filial de teste', origin: 'São Francisco do Sul/SC', destination: 'Campo Verde/MT', product: 'KCL', packaging: 'Big Bag 1.000 kg', volume: '96.000', unit: 't', loading_date: '2026-12-20', loading_end_date: '2026-12-21', delivery_information: '', vehicle_requirements: '', payment_terms: '30 dias após entrega', adjustment: '', minimum_validity_days: 5, created_at: new Date().toISOString(), status: 'DRAFT', bids: [], proposal_count: 0, operational_notes: '', commercial_notes: '', target_value: null, created_by_name: 'Teste SHIPPER' }
export const bid: Bid = { id: 'bbbbbbbb-0000-4000-8000-000000000001', demand_id: demand.id, code: 'BID-2026-BBBBBB', round_number: 1, status: 'OPEN', deadline: '2026-12-18T23:00:00Z', publication_date: new Date().toISOString(), notes: '', created_at: new Date().toISOString() }
export const proposal: Proposal = { id: 'cccccccc-0000-4000-8000-000000000001', code: 'PROP-2026-CCCCCC', bid_id: bid.id, bid_code: bid.code, carrier_company_id: carrierCompany, carrier_name: 'Transportadora de teste', freight_value: '51840.00', price_per_ton: '540.00', available_capacity: '96.000', vehicle_type: 'Carreta', validity_date: '2026-12-23', loading_availability: '2026-12-20', notes: '', status: 'SUBMITTED', created_at: new Date().toISOString(), demand }
export async function mockQuotation(page: BrowserPage, role: 'SHIPPER' | 'CARRIER', initial = false) {
  let saved: Demand | undefined = initial ? { ...demand, status: 'QUOTATION', bids: [bid] } : undefined
  let quote: Bid | undefined = initial ? { ...bid } : undefined
  let sent: Proposal | undefined
  const company = role === 'SHIPPER' ? shipperCompany : carrierCompany
  const membership: Membership = { id: member, company_id: company, company_name: role === 'SHIPPER' ? 'Embarcador de teste' : 'Transportadora de teste', branch_id: branch, branches: [{ id: branch, name: 'Filial de teste' }] }
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url()); const path = url.pathname.replace('/api/v1', '')
    if (path === '/auth/me') return route.fallback()
    const body = route.request().postDataJSON() as Record<string, unknown> | null
    let json: unknown; let status = 200
    if (path === '/me/memberships') json = [membership]
    else if (path === `/companies/${company}`) json = { id: company, vehicle_types: [{ id: '50000000-0000-4000-8000-000000000001', name: 'Carreta', is_active: true }] }
    else if (path === '/dashboard/summary') json = { open_demands: saved ? 1 : 0, active_bids: quote?.status === 'OPEN' ? 1 : 0, received_proposals: sent ? 1 : 0, active_contracts: 0, ctes: 0, divergent_ctes: 0, invoices_pending_audit: 0, divergent_invoices: 0, value_in_divergent_invoices: '0.00', open_issues: 0, critical_issues: 0, opportunities: quote?.status === 'OPEN' ? 1 : 0, proposals: sent ? 1 : 0, selected_proposals: 0, sent_invoices: 0 }
    else if (path === '/vehicle-implements' || path.endsWith('/fleet/capabilities')) json = { items: [] }
    else if (path.endsWith('/compatibility')) json = { status: 'PARTIAL', checks: [{ code: 'FLEET_NOT_DECLARED', status: 'UNKNOWN', message: 'Frota não vinculada', expected: null, actual: null }], requires_acknowledgment: false, limitation: 'Dados declarados.' }
    else if (path === '/notifications') json = []
    else if (path.endsWith('/antt-reference')) json = { distance_km: '1800', cargo_type: 'Granel sólido', cargo_types: ['Carga Geral', 'Granel sólido'], reference: { vehicle_type: 'Carreta 5 eixos', per_vehicle: '12000.00', payload_t: '32', vehicles: 3, total: '36000.00', per_ton: '375.00', regulation: 'Resolução ANTT', exclusions: 'Não inclui pedágio.', requires_revalidation: false, validity_note: '' } }
    else if (path === '/quotation/carriers') json = [{ id: carrierCompany, name: 'Transportadora de teste' }]
    else if (path === '/quotation/responsibles') json = [{ id: member, name: 'Teste SHIPPER' }]
    else if (path === '/quotation/shippers') json = [{ id: shipperCompany, name: 'Embarcador de teste' }]
    else if (path === '/demands' && body) { saved = { ...demand, ...body } as Demand; json = saved; status = 201 }
    else if (path === `/demands/${demand.id}` && body) { saved = { ...saved!, ...body }; json = saved }
    else if (path === `/demands/${demand.id}/bids`) { quote = { ...bid, ...body, status: 'DRAFT' }; json = quote; status = 201 }
    else if (path === `/bids/${bid.id}/publish`) { quote = { ...quote!, status: 'OPEN' }; saved = { ...saved!, status: 'QUOTATION', bids: [quote] }; json = quote }
    else if (path === `/bids/${bid.id}`) { quote = { ...quote!, ...body }; json = quote }
    else if (path === `/demands/${demand.id}`) json = saved
    else if (path === `/bids/${bid.id}/selection`) json = { active: null, history: [], can_reverse: false }
    else if (path === `/bids/${bid.id}/comparison`) json = { bid: quote ?? bid, lowest_price: proposal.freight_value, proposals: (sent ? [sent] : initial ? [proposal] : []).map(p => ({ ...p, difference_from_lowest: "0.00", is_lowest_price: true, is_price_tied: false, is_highest_capacity: true, expires_first: true, is_expired: false, can_select: true })) }
    else if (path === `/bids/${bid.id}/proposals`) json = sent ? [sent] : initial ? [proposal] : []
    else if (path === `/opportunities/${bid.id}/proposals`) { sent = { ...proposal, ...body } as Proposal; json = sent; status = 201 }
    else if (path === `/opportunities/${bid.id}`) json = { ...bid, demand: saved ?? demand, my_proposals: sent ? [sent] : [] } satisfies Opportunity
    else if (['/demands', '/opportunities', '/me/proposals'].includes(path)) {
      let items: (Demand | Opportunity | Proposal)[] = path === '/demands' ? saved ? [saved] : [] : path === '/opportunities' ? quote?.status === 'OPEN' ? [{ ...quote, demand: saved ?? demand, my_proposals: sent ? [sent] : [] }] : [] : sent ? [sent] : []
      const search = url.searchParams.get('q')?.toLowerCase()
      if (search) items = items.filter(i => JSON.stringify(i).toLowerCase().includes(search))
      const originId = url.searchParams.get('origin_location_id'); if (originId) items = items.filter(i => ('demand' in i ? i.demand : i).origin_location_id === originId)
      const origin = url.searchParams.get('origin'); if (origin) items = items.filter(i => ('demand' in i ? i.demand : i).origin.includes(origin))
      const counts = Object.fromEntries(items.map(i => [i.status, 1]))
      if (url.searchParams.get('status')) items = items.filter(i => i.status === url.searchParams.get('status'))
      json = { items, total: items.length, counts, page: 1, page_size: 20 }
    } else return route.fulfill({ status: 404, json: { detail: 'Unknown test endpoint' } })
    await route.fulfill({ status, json })
  })
}
