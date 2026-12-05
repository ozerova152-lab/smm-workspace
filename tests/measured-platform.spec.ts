import { expect, test } from '@playwright/test'
import { createServer } from 'vite'

test('замеры остаются у исходной площадки при попытке перемещения публикации', async ({ page }) => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: true, ws: false } })
  await server.listen()
  try {
    await page.goto(server.resolvedUrls!.local[0], { waitUntil: 'domcontentloaded' })
    const result = await page.evaluate(async () => {
      const workspaceModule = '/src/lib/workspace.ts'
      const recordsModule = '/src/lib/content-records.ts'
      const { createWorkspace } = await import(/* @vite-ignore */ workspaceModule)
      const { newCard } = await import(/* @vite-ignore */ recordsModule)
      const workspace = createWorkspace(new URLSearchParams())
      const project = await workspace.saveProject({ name: 'Тест проекта', description: '' })
      const first = await workspace.savePlatform(project.id, { name: 'Тест первая', formats: ['Пост'], metrics: ['Просмотры'], checklist: [] })
      const second = await workspace.savePlatform(project.id, { name: 'Тест вторая', formats: ['Пост'], metrics: ['Просмотры'], checklist: [] })
      const card = await workspace.saveCard(project.id, newCard('Публикация', { title: 'Проверка', platformId: first.id, format: 'Пост', status: 'Опубликовано', publishedDate: '2026-01-01' }))
      await workspace.writeMeasurements(project.id, first.id, [{ platformId: first.id, publicationId: card.id, metric: 'Просмотры', value: 42, from: '2026-01-01', to: '', source: 'Тест' }], false)
      let kindError = ''
      try { await workspace.saveCard(project.id, { ...card, kind: 'Идея' }, card.id) } catch (error) { kindError = (error as Error).message }
      let message = ''
      try { await workspace.saveCard(project.id, { ...card, platformId: second.id, title: 'Изменённый черновик' }, card.id) } catch (error) { message = (error as Error).message }
      const backup = JSON.parse(await workspace.exportBackup())
      const legacy = structuredClone(backup)
      legacy.cards.find((item: { id: string }) => item.id === card.id).platformId = second.id
      await workspace.restoreBackup(legacy)
      const restored = (await workspace.listCards(project.id)).find((item: { id: string }) => item.id === card.id)
      await workspace.saveCard(project.id, { ...restored, platformId: first.id }, card.id)
      const repaired = JSON.parse(await workspace.exportBackup())
      return { kindError, message, firstId: first.id, cardId: card.id, saved: backup.cards.find((item: { id: string }) => item.id === card.id), measurement: backup.analytics.measurements[0], repaired }

    })
    expect(result.kindError).toContain('У публикации уже есть аналитика')
    expect(result.saved.kind).toBe('Публикация')
    expect(result.message).toContain('У публикации уже есть аналитика')
    expect(result.saved.platformId).toBe(result.firstId)
    expect(result.saved.title).toBe('Проверка')
    expect(result.measurement).toMatchObject({ platformId: result.firstId, publicationId: result.cardId, value: 42 })
    expect(result.repaired.cards.find((item: { id: string }) => item.id === result.cardId).platformId).toBe(result.firstId)
    expect(result.repaired.analytics.measurements[0]).toEqual(result.measurement)
    await page.reload()
    await page.getByRole('button', { name: 'Открыть проект' }).click()
    await page.getByRole('button', { name: 'Проверка', exact: true }).click()
    const card = page.getByRole('dialog', { name: 'Карточка' })
    await card.getByRole('combobox', { name: 'Площадка' }).click()
    await page.getByRole('option', { name: 'Тест вторая', exact: true }).click()
    await card.getByRole('combobox', { name: 'Формат' }).click()
    await page.getByRole('option', { name: 'Пост', exact: true }).click()
    await card.getByLabel('Заголовок').fill('Изменённый черновик')
    await card.getByRole('button', { name: 'Сохранить карточку' }).click()
    await expect(card.getByRole('alert')).toContainText('У публикации уже есть аналитика')
    await expect(card.getByLabel('Заголовок')).toHaveValue('Изменённый черновик')
  } finally { await server.close() }
})

test('демо не меняет тип публикации с сохранёнными замерами', async ({ page }) => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: true, ws: false } })
  await server.listen()
  try {
    await page.goto(server.resolvedUrls!.local[0], { waitUntil: 'domcontentloaded' })
    const result = await page.evaluate(async () => {
      const workspaceModule = '/src/lib/workspace.ts'
      const { createWorkspace } = await import(/* @vite-ignore */ workspaceModule)
      const workspace = createWorkspace(new URLSearchParams('mode=demo'))
      const cards = await workspace.listCards('garden')
      const publication = cards.find((item: { id: string }) => item.id === 'clip')
      if (!publication) throw new Error('Missing demo publication')
      await workspace.writeMeasurements('garden', publication.platformId, [{ platformId: publication.platformId, publicationId: publication.id, metric: 'Просмотры', value: 42, from: '2026-01-01', to: '', source: 'Тест' }], false)
      let message = ''
      try { await workspace.saveCard('garden', { ...publication, kind: 'Идея' }, publication.id) } catch (error) { message = (error as Error).message }
      const after = await workspace.listCards('garden')
      const backup = JSON.parse(await workspace.exportBackup())
      return { message, kind: after.find((item: { id: string }) => item.id === publication.id).kind, measurement: backup.analytics.measurements.find((item: { publicationId: string }) => item.publicationId === publication.id)?.value }
    })
    expect(result.message).toContain('У публикации уже есть аналитика')
    expect(result.kind).toBe('Публикация')
    expect(result.measurement).toBe(42)
  } finally { await server.close() }
})
