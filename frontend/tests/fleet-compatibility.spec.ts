import { test, expect } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { bid, carrierCompany, mockQuotation } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'

for (const status of ['COMPATIBLE','PARTIAL','INCOMPATIBLE']) test(`Frota na cotação: ${status}`, async ({page}) => {
  await mockAuth(page,'CARRIER'); await mockQuotation(page,'CARRIER',true); await mockMasterData(page)
  await page.route(`**/api/v1/companies/${carrierCompany}/fleet/capabilities`,r=>r.fulfill({json:{items:[{id:'capability',vehicle_type_id:'vehicle',vehicle_type_name:'Carreta',capacity_t:'32',is_active:true}]}}))
  await page.route(`**/api/v1/opportunities/${bid.id}/compatibility`,async r=>{
    expect(r.request().postDataJSON().fleet_capability_id).toBe('capability')
    await r.fulfill({json:{status,requires_acknowledgment:status==='PARTIAL',checks:[{code:'AXLES',status:status==='COMPATIBLE'?'PASS':status==='PARTIAL'?'UNKNOWN':'FAIL',message:'Limite operacional de eixos',expected:'9',actual:status==='PARTIAL'?null:status==='INCOMPATIBLE'?'10':'6'}],limitation:'Restrições declaradas; sem certificação regulatória.'}})
  })
  await login(page,'CARRIER',true); await expect(page).toHaveURL('/carrier')
  await page.goto(`/carrier/opportunities/${bid.id}`)
  await page.getByRole('link',{name:'Enviar proposta',exact:true}).click()
  await page.getByLabel('Capacidade comercial da frota').selectOption('capability')
  for(const [label,value] of [['Valor total do frete (R$)','51840'],['Capacidade disponível (t)','96'],['Validade da proposta','2026-12-23'],['Disponibilidade para carregamento','2026-12-20']]) await page.getByLabel(label,{exact:true}).fill(value)
  await page.getByRole('button',{name:'Avançar',exact:true}).click()
  const panel=page.getByRole('region',{name:'Compatibilidade da frota'})
  await expect(panel).toBeVisible()
  if(status==='INCOMPATIBLE') {
    await expect(page.getByRole('heading',{name:'Condições comerciais'})).toBeVisible()
    await expect(panel).toContainText('Incompatível com a operação')
  } else {
    await expect(page.getByRole('heading',{name:'Revise sua proposta'})).toBeVisible()
    if(status==='PARTIAL') {
      await expect(page.getByRole('button',{name:'Avançar',exact:true})).toBeDisabled()
      await page.getByRole('checkbox',{name:/Conferi as restrições/}).check()
    }
    await expect(page.getByRole('button',{name:'Avançar',exact:true})).toBeEnabled()
  }
  for(const width of [1600,1366,1024,768]) {
    await page.setViewportSize({width,height:1000})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    await page.screenshot({path:`../docs/validation/fleet-compatibility/${status.toLowerCase()}-${width}.png`,fullPage:true})
  }
})
