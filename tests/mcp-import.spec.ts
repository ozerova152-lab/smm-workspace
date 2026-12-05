import { expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { resolve } from 'node:path'

test('локальный MCP проверяет источник и даёт сохранить замер только после предпросмотра', async ({ page, request }) => {
  test.setTimeout(120_000)
  const socket = createServer()
  const port = await new Promise<number>((ready, reject) => {
    socket.once('error', reject)
    socket.listen(0, '127.0.0.1', () => {
      const address = socket.address()
      if (!address || typeof address === 'string') return reject(new Error('No TCP address'))
      socket.close(() => ready(address.port))
    })
  })
  const address = 'http://127.0.0.1:' + port
  const connector = resolve('tests/fixtures/mcp-metrics.mjs')
  const config = [
    { id: 'works', label: 'Тестовый MCP', platform: 'Telegram', command: process.execPath, args: [connector] },
    { id: 'broken', label: 'Тестовая ошибка', platform: 'Telegram', command: process.execPath, args: [connector, 'broken'] },
  ]
  const host = spawn(process.execPath, ['scripts/start.mjs', '--port', String(port)], {
    env: { ...process.env, SMM_MCP_SOURCES: JSON.stringify(config) }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  })
  host.stdout.resume()
  host.stderr.resume()
  try {
    await expect.poll(async () => {
      try { return (await request.get(address)).status() } catch { return 0 }
    }, { timeout: 45_000 }).toBe(200)

    await page.goto(address, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Создать проект' }).click()
    await page.getByLabel('Название', { exact: true }).fill('Тестовая редакция')
    await page.getByRole('button', { name: 'Сохранить проект' }).click()
    await page.getByRole('button', { name: 'Добавить площадку' }).click()
    await page.getByRole('combobox', { name: 'Каталог площадок' }).click()
    await page.getByRole('option', { name: 'Telegram', exact: true }).click()
    await page.getByRole('button', { name: 'Сохранить площадку' }).click()
    await page.getByRole('button', { name: 'Аналитика площадки' }).click()
    const open = page.getByRole('button', { name: 'Загрузить через MCP' })
    await expect(open).toBeVisible({ timeout: 5_000 })

    const rejected = await request.post(address + '/api/mcp/measurements', {
      headers: { origin: 'https://example.test' }, data: {},
    })
    expect(rejected.status()).toBe(403)
    const listed = await request.get(address + '/api/mcp/sources')
    expect(await listed.json()).toEqual({ sources: [
      { id: 'works', label: 'Тестовый MCP', platform: 'Telegram' },
      { id: 'broken', label: 'Тестовая ошибка', platform: 'Telegram' },
    ] })
    await open.click()
    const dialog = page.getByRole('dialog', { name: 'Загрузка через MCP' })
    await dialog.getByRole('combobox', { name: 'Источник MCP' }).click()
    await page.getByRole('option', { name: 'Тестовая ошибка' }).click()
    await dialog.getByRole('button', { name: 'Получить показатели' }).click()
    await expect(dialog.getByRole('alert')).toContainText('не вернул')
    await expect(dialog).not.toContainText('Do not expose this detail')
    await dialog.getByRole('combobox', { name: 'Источник MCP' }).click()
    await page.getByRole('option', { name: 'Тестовый MCP' }).click()
    await dialog.getByRole('button', { name: 'Получить показатели' }).click()
    await expect(dialog.getByRole('table', { name: 'Предпросмотр MCP' })).toContainText('42')
    await expect(page.getByRole('table', { name: 'Замеры' })).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Сохранить выбранные строки' }).click()
    await expect(page.getByRole('table', { name: 'Замеры' })).toContainText('42')
    await expect(page.getByRole('table', { name: 'Замеры' })).toContainText('MCP: Тестовый MCP')
    await page.goto(address + '/?mode=demo', { waitUntil: 'domcontentloaded' })
    await page.getByRole('heading', { name: 'Городской сад' }).locator('..').getByRole('button', { name: 'Открыть проект' }).click()
    await page.getByRole('button', { name: 'Перейти к аналитике' }).click()
    await expect(page.getByRole('button', { name: 'Внести метрику' })).toBeVisible()
    await expect(open).toHaveCount(0)
  } finally {
    host.kill()
  }
})
