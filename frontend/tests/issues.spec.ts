import { expect,test } from '@playwright/test'
import { login,mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'
for(const carrier of [false,true])test(`Pendências ${carrier?'CARRIER':'SHIPPER'}: tratamento explícito e reauditoria`,async({page})=>{
 const role=carrier?'CARRIER':'SHIPPER',base=carrier?'/carrier':'/app'
 await mockAuth(page,role);await mockQuotation(page,role,true);await mockMasterData(page)
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message))
 const row={id:'issue-1',code:'PEN-2026-TEST',audit_id:'audit-1',audit_item_id:'item-1',invoice_id:'invoice-1',invoice_number:'FAT-2026-000001',cte_id:null,source_type:'AUDIT',category:'ROUTE_MISMATCH',title:'Rota divergente',description:'XML incompatível com o contrato.',context:{expected_data:'Joinville/SC → Curitiba/PR',actual_data:'Joinville/SC → Santos/SP',impact:'Impede aprovar a fatura.',resolution_guidance:'Confira o contrato e regularize o documento na origem.'},status:'OPEN',severity:'HIGH',responsible_party:role,responsible_name:null,due_date:null,created_at:'2026-10-05',resolved_at:null,resolution:'',can_manage:true,events:[] as {id:string;action:string;message:string;actor:string;created_at:string}[]}
 let mutations=0
 await page.route('**/api/v1/issues**',async route=>{if(route.request().method()==='POST'){mutations++;const body=route.request().postDataJSON();row.status=body.action==='RESOLVE'?'RESOLVED':'IN_PROGRESS';row.resolution=body.message;row.events.push({id:String(mutations),action:body.action,message:body.message,actor:'Responsável',created_at:'2026-10-05'})}await route.fulfill({json:route.request().url().includes('/issue-1')?row:{items:[row],total:1}})})
 await login(page,role);await expect(page).toHaveURL(new RegExp(base+'$'));await page.goto(base+'/issues')
 await page.getByRole('link',{name:row.code}).click();await expect(page.getByText('Joinville/SC → Santos/SP')).toBeVisible()
 for(const width of [1440,1024,768,390]){
  await page.setViewportSize({width,height:1000})
  const panel=page.locator('aside.audit-decision'), bounds=await panel.boundingBox()
  for(const button of await panel.getByRole('button').all()){
   const box=await button.boundingBox();expect(box).not.toBeNull()
   expect(box!.x).toBeGreaterThanOrEqual(bounds!.x)
   expect(box!.x+box!.width).toBeLessThanOrEqual(bounds!.x+bounds!.width)
  }
  await page.screenshot({path:`../docs/validation/sprint/issues-open-${role}-${width}.png`,fullPage:true})
 }
 await page.getByRole('button',{name:'Assumir pendência',exact:true}).click();expect(mutations).toBe(0)
 await page.getByRole('button',{name:'Confirmar',exact:true}).click();await expect(page.getByText('Em tratamento',{exact:true})).toBeVisible()
 await page.getByLabel('Resposta / ação realizada').fill('Documento conferido na origem; correção registrada.')
 await page.getByRole('button',{name:'Resolver pendência',exact:true}).click();await page.getByRole('button',{name:'Confirmar',exact:true}).click();await expect(page.getByText('Resolvida',{exact:true})).toBeVisible();expect(mutations).toBe(2)
 await expect(page.getByText('Resolver a pendência não aprova a fatura.',{exact:false})).toBeVisible()
 await expect(page.getByRole('button',{name:'Reexecutar auditoria'})).toHaveCount(carrier?0:1)
 for(const width of [1440,1024,768,390]){await page.setViewportSize({width,height:1000});expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);await page.screenshot({path:`../docs/validation/sprint/issues-${role}-${width}.png`,fullPage:true})}
 expect(errors).toEqual([])
})
