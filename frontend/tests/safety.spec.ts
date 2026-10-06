import { expect, test } from '@playwright/test'
import { login, mockAuth } from './auth-fixtures'
import { mockQuotation, bid } from './quotation-fixtures'
import { mockMasterData } from './master-data-fixtures'
for (const carrier of [false, true]) test(`Proteção de ${carrier ? 'Proposta' : 'Demanda'}: navegação e descarte`, async ({ page }) => {
  const role = carrier ? 'CARRIER' : 'SHIPPER'
  await mockAuth(page, role); await mockQuotation(page, role, true); await mockMasterData(page)
  await login(page, role); await expect(page).toHaveURL(new RegExp(carrier ? '/carrier$' : '/app$'))
  const path = carrier ? `/carrier/opportunities/${bid.id}/proposal` : '/app/demands/new'
  await page.goto(path)
  const field = page.getByLabel(carrier ? 'Valor total do frete (R$)' : 'Volume total', { exact: true })
  await expect(field).toBeVisible()
  await page.getByRole('link', { name: 'Voltar', exact: true }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await page.goto(path); await field.fill('96.25')
  await page.getByRole('link', { name: 'Voltar', exact: true }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Sair sem salvar?' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Continuar editando' }).click()
  await expect(field).toHaveValue(carrier ? /R\$\s96,25/ : '96.25')
  await page.getByRole('link', { name: 'Voltar', exact: true }).click()
  await dialog.getByRole('button', { name: 'Sair sem salvar', exact: true }).click()
  await expect(page).not.toHaveURL(new RegExp(path+'$'))
})

test('Drawer alterado preserva valores em ESC e Cancelar', async ({ page }) => {
  await mockAuth(page, 'SHIPPER'); await mockQuotation(page, 'SHIPPER', true); await mockMasterData(page)
  await login(page, 'SHIPPER'); await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/master-data/products')
  await page.getByRole('button', { name: /Novo produto|Cadastrar produto|Adicionar produto/ }).click()
  const drawer = page.getByRole('dialog')
  await drawer.getByLabel('Nome', { exact: true }).fill('Produto alterado')
  await page.keyboard.press('Escape')
  const warning = page.getByRole('alertdialog', { name: 'Sair sem salvar?' })
  await expect(warning).toBeVisible(); await warning.getByRole('button', { name: 'Continuar editando' }).click()
  await expect(drawer.getByLabel('Nome', { exact: true })).toHaveValue('Produto alterado')
  await drawer.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await warning.getByRole('button', { name: 'Sair sem salvar', exact: true }).click()
  await expect(drawer).toHaveCount(0)
})
