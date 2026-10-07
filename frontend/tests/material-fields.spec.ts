import { expect,test } from '@playwright/test'
import { login,mockAuth } from './auth-fixtures'
import { mockQuotation } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'
test('Material: rótulos permanentes, erros locais e estados de senha',async({page})=>{
 await page.goto('/login')
 const email=page.getByLabel('E-mail',{exact:true})
 await email.fill('usuario@empresa.com');expect(await email.evaluate(el=>parseFloat(getComputedStyle(el).paddingLeft))).toBeGreaterThanOrEqual(50);await expect(email.locator('xpath=ancestor::label').locator('.material-field__label')).toHaveText('E-mail')
 await page.getByLabel('Senha',{exact:true}).fill('Senha1234')
 await page.getByRole('button',{name:'Mostrar senha'}).click();await expect(page.getByLabel('Senha',{exact:true})).toHaveAttribute('type','text')
 for(const width of [1440,768,390]){await page.setViewportSize({width,height:1000});expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);await page.screenshot({path:`../docs/validation/sprint/material-login-${width}.png`,fullPage:true})}
})
test('Material: volume inválido mostra erro no campo de demanda',async({page})=>{
 await mockAuth(page,'SHIPPER');await mockQuotation(page,'SHIPPER',true);await mockMasterData(page);await login(page,'SHIPPER');await expect(page).toHaveURL(/\/app$/);await page.goto('/app/demands/new')
 const product=page.getByRole('combobox',{name:'Produto',exact:true})
 const inputBox=await product.boundingBox(), labelBox=await product.locator('xpath=ancestor::label').locator('.material-field__label').boundingBox()
 expect(labelBox!.y).toBeLessThan(inputBox!.y)
 expect(labelBox!.y+labelBox!.height).toBeGreaterThan(inputBox!.y)
 await page.screenshot({path:'../docs/validation/sprint/material-demand-corrected.png',fullPage:true})
 const volume=page.getByLabel('Volume total');await volume.fill('0');await volume.evaluate((input:HTMLInputElement)=>input.reportValidity())
 await expect(volume.locator('xpath=ancestor::label').getByRole('alert')).toContainText('0.001')
 await volume.fill('96.25');await expect(volume.locator('xpath=ancestor::label').getByRole('alert')).toHaveCount(0)
})
