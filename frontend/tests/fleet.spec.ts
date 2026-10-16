import {test,expect} from '@playwright/test'
import {login,mockAuth} from './auth-fixtures'
import {mockQuotation} from './quotation-fixtures'
import {mockMasterData,selectCatalog} from './master-data-fixtures'

test('Frota: capacidade sem placa, veículo separado e persistência',async({page})=>{
 await mockAuth(page,'CARRIER');await mockQuotation(page,'CARRIER');await mockMasterData(page)
 await page.route('**/api/v1/companies/*',r=>r.fulfill({json:{id:'company',legal_name:'Transportadora teste',trade_name:'Transportadora teste',tax_id:null,company_type:'CARRIER',is_active:true,details:{},branches:[],vehicle_types:[]}}))
 const capabilities:Record<string,unknown>[]=[];const vehicles:Record<string,unknown>[]=[]
 await page.route('**/api/v1/companies/*/fleet/*',async r=>{
  const path=new URL(r.request().url()).pathname
  if(path.endsWith('/implements'))return r.fulfill({json:{items:[]}})
  const rows=path.endsWith('/capabilities')?capabilities:vehicles
  if(r.request().method()==='POST'){const body=r.request().postDataJSON();rows.push({...body,id:`id-${rows.length}`,code:'VEI-2026-000001',vehicle_type_name:'Carreta'});return r.fulfill({status:201,json:rows.at(-1)})}
  return r.fulfill({json:{items:rows}})
 })
 await login(page,'CARRIER',true);await expect(page).toHaveURL('/carrier');await page.goto('/carrier/company')
 await page.getByRole('button',{name:'Nova capacidade'}).click()
 await expect(page.getByLabel('Placa',{exact:true})).toHaveCount(0)
 await selectCatalog(page,'Tipo de veículo','Carreta','CARRETA')
 await page.getByLabel('Capacidade declarada (t)',{exact:true}).fill('32.5')
 await page.getByRole('button',{name:'Revisar cadastro'}).click()
 await page.getByRole('button',{name:'Salvar cadastro',exact:true}).click()
 await expect(page.getByRole('button',{name:'Editar capacidade'})).toBeVisible()
 await page.getByRole('button',{name:'Cadastrar veículo'}).click()
 await page.getByLabel('Capacidade vinculada',{exact:true}).selectOption('id-0')
 await page.getByLabel('Placa',{exact:true}).fill('ABC1D23')
 await page.getByRole('button',{name:'Revisar cadastro'}).click()
 await page.getByRole('button',{name:'Salvar cadastro',exact:true}).click()
 await expect(page.getByText('ABC1D23',{exact:true})).toBeVisible()
 await page.reload();await expect(page.getByText('VEI-2026-000001',{exact:true})).toBeVisible()
 for(const width of [1600,1366,1024,768]){await page.setViewportSize({width,height:1000});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`../docs/validation/fleet/company-${width}.png`,fullPage:true})}
})
