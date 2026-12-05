import { test, expect } from '@playwright/test'
import { createServer } from 'vite'

test('ненужную идею можно убрать и восстановить вместе с её публикацией', async ({ page }) => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, ws: false } })
  await server.listen()
  try {
    await page.goto(server.resolvedUrls!.local[0] + '?mode=demo')
    await page.getByRole('heading', { name: 'Городской сад' }).locator('..').getByRole('button', { name: 'Открыть проект' }).click()
    await page.getByRole('button', { name: 'Показать Telegram' }).click()
    await page.getByRole('button', { name: 'Уход за растениями на балконе' }).click()
    await page.getByRole('dialog', { name: 'Карточка' }).getByRole('button', { name: 'Удалить карточку' }).click()
    await page.getByRole('dialog', { name: 'Убрать карточку?' }).getByRole('button', { name: 'Убрать в архив' }).click()
    await expect(page.getByRole('button', { name: 'Уход за растениями на балконе' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Чек-лист по уходу за рассадой' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Ещё' }).click()
    await page.getByRole('menuitem', { name: 'Архив' }).click()
    await expect(page.getByRole('button', { name: 'Показать все площадки' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Показать Telegram' }).click()
    const row = page.getByRole('row').filter({ hasText: 'Уход за растениями на балконе' })
    await expect(row).toBeVisible()
    await row.getByRole('button', { name: 'Восстановить' }).click()
    await page.getByRole('button', { name: 'Вернуться к плану' }).click()
    await expect(page.getByRole('button', { name: 'Уход за растениями на балконе' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Чек-лист по уходу за рассадой' })).toBeVisible()
  } finally { await server.close() }
})

test('ранее архивированные материалы не восстанавливаются вместе с идеей, копия сохраняет связи', async ({ page }) => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, ws: false } })
  await server.listen()
  try {
    await page.goto(server.resolvedUrls!.local[0] + '?mode=demo')
    const result = await page.evaluate(async () => {
      const module = await import('/src/lib/stubs/workspace.ts')
      const workspace = module.createWorkspaceStub(new URLSearchParams('mode=demo'))
      await workspace.archiveCard('garden', 'seed-video', true)
      await workspace.archiveCard('garden', 'seed-idea', true)
      const backup = await workspace.previewBackup(await workspace.exportBackup())
      await workspace.restoreBackup(backup)
      const cards = await workspace.archiveCard('garden', 'seed-idea', false)
      return Object.fromEntries(cards.filter(card => ['seed-idea', 'seed-post', 'seed-video', 'seed-script'].includes(card.id)).map(card => [card.id, card.archived]))
    })
    expect(result).toEqual({ 'seed-idea': false, 'seed-post': false, 'seed-video': true, 'seed-script': true })
  } finally { await server.close() }
})
