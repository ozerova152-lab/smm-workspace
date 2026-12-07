import assert from 'node:assert/strict'
import test from 'node:test'
import { priorityCards } from '../../src/lib/priority.ts'
import type { ContentCard } from '../../src/lib/content-records.ts'

function card(id: string, fields: Partial<ContentCard> = {}): ContentCard {
  return { id, projectId: 'p', title: id, kind: 'Публикация', status: 'В работе', archived: false,
    body: '', format: '', audience: '', dueDate: '', plannedDate: '', publishedDate: '', link: '', nextStep: '', ...fields }
}

test('priority: overdue before today, one row per card, no false urgency', () => {
  const result = priorityCards([
    card('both', { dueDate: '2026-12-01', plannedDate: '2026-12-02' }),
    card('today', { plannedDate: '2026-12-05' }),
    card('future-review', { status: 'На проверке', plannedDate: '2026-12-06' }),
    card('review-no-date', { status: 'На проверке' }),
    card('review-overdue', { status: 'На проверке', dueDate: '2026-12-03' }),
    card('done-material', { kind: 'Сценарий', status: 'Готово', dueDate: '2026-12-01' }),
    card('published', { status: 'Опубликовано', plannedDate: '2026-12-01' }),
    card('archived', { archived: true, dueDate: '2026-12-01' }),
    card('ready', { status: 'Готово', dueDate: '2026-12-01', plannedDate: '2026-12-05' }),
  ], '2026-12-05')
  assert.deepEqual(result.map(x => [x.card.id, x.reason, x.date]), [
    ['both', 'Просрочено', '2026-12-01'], ['review-overdue', 'Просрочено', '2026-12-03'], ['ready', 'Сегодня', '2026-12-05'], ['today', 'Сегодня', '2026-12-05'], ['future-review', 'На проверке', '2026-12-06'], ['review-no-date', 'На проверке', ''],
  ])
})
