import {test,expect} from '@playwright/test'
import {login,mockAuth} from './auth-fixtures'
import {mockQuotation} from './quotation-fixtures'

test('Análise: consulta sob demanda, período e detalhamento autorizado',async({page})=>{
 await mockAuth(page,'CARRIER');await mockQuotation(page,'CARRIER')
 const requests:string[]=[]
 await page.route('**/api/v1/dashboard/analytics?*',r=>{
  requests.push(r.request().url())
  return r.fulfill({json:{current:{contracted_freight:'1000',invoiced_value:'900',contracted_volume_t:'10',average_per_ton:'100'},previous:{},monthly:[],contract_status:{ACTIVE:1},invoice_status:{DIVERGENT:1},issue_severity:{},financial_difference:'100',average_resolution_hours:null,carriers:[],invoice_details:[{id:'invoice-own',number:'FAT-TESTE',status:'DIVERGENT',value:'900',difference:'100'}],limitations:['Somente registros autorizados.']}})
 })
 await login(page,'CARRIER',true);await expect(page).toHaveURL('/carrier')
 expect(requests).toHaveLength(0)
 await page.getByRole('button',{name:'Abrir análise por período'}).click()
 await expect(page.getByRole('link',{name:'FAT-TESTE'})).toHaveAttribute('href','/carrier/invoices/invoice-own')
 await page.getByLabel('Análise — início',{exact:true}).fill('2026-10-01')
 await page.getByLabel('Análise — fim',{exact:true}).fill('2026-10-15')
 await page.getByRole('button',{name:'Aplicar período'}).click()
 await expect.poll(()=>requests.at(-1)).toContain('date_from=2026-10-01')
 await expect(page.getByRole('button',{name:'Exportar Excel'})).toBeEnabled()
 await page.getByLabel('Situação das faturas',{exact:true}).selectOption('DIVERGENT')
 await page.getByRole('button',{name:'Aplicar período'}).click()
 await expect.poll(()=>requests.at(-1)).toContain('invoice_status=DIVERGENT')
 await page.getByRole('button',{name:'Limpar filtros',exact:true}).click()
 await expect.poll(()=>requests.at(-1)).not.toContain('invoice_status=')
})
