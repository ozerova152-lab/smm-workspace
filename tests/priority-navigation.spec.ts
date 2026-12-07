import { expect, test } from '@playwright/test'
import { createServer } from 'vite'

test('priority tasks open the correct project and remain visible above all plan views', async ({ page }) => {
  test.setTimeout(90000)
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: true, ws: false } })
  await server.listen()
  try {
    await page.goto(server.resolvedUrls!.local[0] + '?mode=demo', { waitUntil: 'domcontentloaded' })
    const priorities = page.getByRole('region', { name: 'Требует внимания' })
    await expect(priorities).toContainText('Студия «Север»')
    await expect(priorities).toContainText('Городской сад')
    await expect(priorities).toContainText('На проверке')
    await priorities.getByRole('button', { name: 'Открыть задачу: За кадром: один день в студии' }).click()
    await expect(page.getByRole('heading', { name: 'Студия «Север»' })).toBeVisible()
    const card = page.getByRole('dialog', { name: 'Карточка' })
    await expect(card.getByLabel('Заголовок')).toHaveValue('За кадром: один день в студии')
    await card.getByRole('button', { name: 'К плану' }).click()
    await expect(priorities).toContainText('За кадром: один день в студии')
    await page.getByRole('tab', { name: 'Доска' }).click()
    await expect(priorities).toBeVisible()
    await page.getByRole('tab', { name: 'Календарь' }).click()
    await expect(priorities).toBeVisible()
  } finally { await server.close() }
})
