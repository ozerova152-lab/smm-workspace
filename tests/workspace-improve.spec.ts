import { expect, test } from '@playwright/test'
import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
async function holdWorkspaceWrite(page: import('@playwright/test').Page) {
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('smm-workspace')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('workspace', 'readwrite')
      let locked = true
      ;(window as Window & { releaseSaveLock?: () => void }).releaseSaveLock = () => { locked = false }
      const keepOpen = () => {
        const request = tx.objectStore('workspace').get('projects')
        request.onsuccess = () => { if (locked) keepOpen() }
      }
      tx.oncomplete = () => db.close()
      keepOpen()
      resolve()
    }
  }))
}
async function releaseWorkspaceWrite(page: import('@playwright/test').Page) {
  await page.evaluate(() => (window as Window & { releaseSaveLock?: () => void }).releaseSaveLock?.())
}
test('прямое создание публикации', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 390, height: 844 })
  const server = await createServer({ cacheDir: resolve(tmpdir(), 'smm-workspace-vite-test-' + process.pid), server: { host: '127.0.0.1', port: 0, strictPort: true, ws: false } })
  await server.listen()
  try {
    await page.goto(server.resolvedUrls!.local[0] + '?mode=demo', { waitUntil: 'domcontentloaded' })
    const unfinished = page.getByRole('region', { name: 'Все незавершённые задачи' })
    await expect(unfinished.getByRole('button', { name: 'За кадром: один день в студии' })).toBeVisible({ timeout: 20_000 })
    await expect(unfinished.getByRole('button', { name: 'Сценарий короткого видео' })).toHaveCount(0)
    await page.getByRole('heading', { name: 'Городской сад' }).locator('..').getByRole('button', { name: 'Открыть проект' }).click()
    await page.getByRole('button', { name: 'Редактировать проект' }).click()
    await page.getByLabel('Название', { exact: true }).fill('Отменённое название')
    await page.getByRole('button', { name: 'Отмена' }).click()
    await page.getByRole('button', { name: 'Редактировать проект' }).click()
    await expect(page.getByLabel('Название', { exact: true })).toHaveValue('Городской сад')
    await page.getByRole('button', { name: 'Отмена' }).click()
    await page.getByRole('button', { name: 'Добавить публикацию' }).click({ timeout: 5000 })
    await expect(page.getByRole('dialog', { name: 'Карточка' }).getByText('Публикация', { exact: true })).toBeVisible()
  } finally { await server.close() }
})
test('локальные данные сохраняют карточку, отметки и свой шаблон', async ({ page }) => {
  test.setTimeout(90000)
  const server = await createServer({ cacheDir: resolve(tmpdir(), 'smm-workspace-vite-test-' + process.pid), server: { host: '127.0.0.1', port: 0, strictPort: true, ws: false } })
  await server.listen()
  try {
    await page.goto(server.resolvedUrls!.local[0])
    await page.getByRole('button', { name: 'Создать проект' }).click()
    await page.getByLabel('Название', { exact: true }).fill('Тестовый проект')
    await holdWorkspaceWrite(page)
    await page.getByRole('button', { name: 'Сохранить проект' }).click()
    await expect(page.getByRole('button', { name: 'К проектам' })).toBeDisabled()
    await releaseWorkspaceWrite(page)
    await page.getByRole('button', { name: 'Добавить площадку' }).click()
    await page.getByRole('combobox', { name: 'Каталог площадок' }).click()
    await page.getByRole('option', { name: 'Telegram', exact: true }).click()
    await holdWorkspaceWrite(page)
    await page.getByRole('button', { name: 'Сохранить площадку' }).click()
    await expect(page.getByRole('button', { name: 'К проекту' })).toBeDisabled()
    await releaseWorkspaceWrite(page)
    await expect(page.getByRole('heading', { name: 'Telegram', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'К проекту' }).click()
    await page.getByRole('button', { name: 'Добавить публикацию' }).click()
    const card = page.getByRole('dialog', { name: 'Карточка' })
    await card.getByLabel('Заголовок').fill('Вымышленная публикация')
    await card.getByRole('combobox', { name: 'Площадка' }).click()
    await page.getByRole('option', { name: 'Telegram', exact: true }).click()
    await card.getByRole('combobox', { name: 'Формат' }).click()
    await page.getByRole('option', { name: 'Пост', exact: true }).click()
    await card.getByLabel('Проверить текст и ссылки').check()
    await card.getByRole('button', { name: 'Сохранить карточку' }).click()
    await expect(card.getByRole('button', { name: 'Сохранить карточку' })).toBeEnabled()
    await card.getByRole('button', { name: 'К плану' }).click()
    await page.getByRole('button', { name: 'Ещё' }).click()
    await page.getByRole('menuitem', { name: 'Выбрать шаблон' }).click()
    const templates = page.getByRole('dialog', { name: 'Шаблоны' })
    await templates.getByRole('button', { name: 'Создать шаблон' }).click()
    await templates.getByLabel('Название шаблона').fill('Мой тестовый шаблон')
    await templates.getByLabel('Текст шаблона').fill('Вымышленный текст')
    await page.evaluate(() => new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('smm-workspace')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const tx = db.transaction('workspace', 'readwrite')
        let locked = true
        ;(window as Window & { releaseTemplateLock?: () => void }).releaseTemplateLock = () => { locked = false }
        const keepOpen = () => {
          const request = tx.objectStore('workspace').get('projects')
          request.onsuccess = () => { if (locked) keepOpen(); else db.close() }
        }
        keepOpen()
        resolve()
      }
    }))
    await templates.getByRole('button', { name: 'Сохранить шаблон' }).click()
    await expect(templates.getByRole('button', { name: 'Назад' })).toBeDisabled()
    await expect(templates.getByRole('button', { name: 'Использовать шаблон' }).first()).toBeDisabled()
    await page.keyboard.press('Escape')
    await expect(templates).toBeVisible()
    await page.evaluate(() => (window as Window & { releaseTemplateLock?: () => void }).releaseTemplateLock?.())
    await expect(templates.getByText('Мой тестовый шаблон')).toBeVisible()
    await page.reload()
    await page.getByRole('button', { name: 'Открыть проект' }).click()
    await page.getByRole('button', { name: 'Вымышленная публикация' }).click()
    await expect(card.getByLabel('Проверить текст и ссылки')).toBeChecked()
    await card.getByRole('button', { name: 'К плану' }).click()
    await page.getByRole('button', { name: 'Ещё' }).click()
    await page.getByRole('menuitem', { name: 'Выбрать шаблон' }).click()
    await expect(templates.getByText('Мой тестовый шаблон')).toBeVisible()
    await templates.getByRole('button', { name: 'Назад' }).click()
    await page.getByRole('button', { name: 'Редактировать проект' }).click()
    await page.getByLabel('Название', { exact: true }).fill('Обновлённый проект')
    await page.getByRole('button', { name: 'Сохранить проект' }).click()
    await page.getByRole('button', { name: 'Telegram', exact: true }).click()
    await page.getByRole('button', { name: 'Редактировать площадку' }).click()
    await page.getByLabel('Название площадки').fill('Тестовая площадка')
    await page.getByLabel('Форматы').fill('Опрос')
    await page.getByRole('button', { name: 'Сохранить площадку' }).click()
    await expect(page.getByRole('heading', { name: 'Тестовая площадка' })).toBeVisible()
    await page.getByRole('button', { name: 'К проекту' }).click()
    await page.getByRole('button', { name: 'Вымышленная публикация' }).click()
    await expect(card.getByRole('combobox', { name: 'Формат' })).toHaveValue('Пост')
    await card.getByRole('button', { name: 'К плану' }).click()
    await page.getByRole('button', { name: 'Добавить публикацию' }).click()
    await card.getByRole('combobox', { name: 'Площадка' }).click()
    await page.getByRole('option', { name: 'Тестовая площадка' }).click()
    await card.getByRole('combobox', { name: 'Формат' }).click()
    await expect(page.getByRole('option', { name: 'Пост', exact: true })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await card.getByRole('button', { name: 'К плану' }).click()
    await page.getByRole('navigation', { name: 'Навигация проекта' }).getByRole('button', { name: 'Все проекты' }).click()
    await page.getByRole('button', { name: 'Резервная копия' }).click()
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Скачать копию' }).click()])
    const path = (await download.path())!
    const backup = JSON.parse(await readFile(path, 'utf8'))
    expect(backup.projects[0].name).toBe('Обновлённый проект')
    expect(backup.projects[0].platforms[0].name).toBe('Тестовая площадка')
    expect(backup.cards[0].platformId).toBe(backup.projects[0].platforms[0].id)
    expect(backup.cards[0].checkedChecklist).toContain('Проверить текст и ссылки')
    expect(backup.templates[0].name).toBe('Мой тестовый шаблон')
    await page.locator('input[type=file]').setInputFiles(path)
    await page.getByRole('checkbox', { name: 'Подтверждаю замену текущих данных' }).check()
    await page.getByRole('button', { name: 'Восстановить данные' }).click()
    await expect(page.getByText('Данные восстановлены')).toBeVisible()
    await page.getByRole('button', { name: 'Открыть проекты' }).click()
    await page.getByRole('button', { name: 'Открыть проект' }).click()
    await page.getByRole('button', { name: 'Вымышленная публикация' }).click()
    await expect(card.getByLabel('Проверить текст и ссылки')).toBeChecked()
  } finally { await server.close() }
})
