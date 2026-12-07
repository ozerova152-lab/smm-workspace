import type { ContentCard } from './content-records.ts'

export type PriorityCard = { card: ContentCard; date: string; reason: 'Просрочено' | 'Сегодня' | 'На проверке' }

export function priorityCards(cards: ContentCard[], today: string): PriorityCard[] {
  const result: PriorityCard[] = []
  for (const card of cards) {
    if (card.archived || card.status === 'Опубликовано') continue
    if (card.kind !== 'Публикация' && card.status === 'Готово') continue
    const dates = [
      ...(card.status !== 'Готово' && card.dueDate ? [card.dueDate] : []),
      ...(card.kind === 'Публикация' && card.plannedDate ? [card.plannedDate] : []),
    ].filter(date => date <= today).sort()
    if (dates.length) {
      result.push({ card, date: dates[0], reason: dates[0] < today ? 'Просрочено' : 'Сегодня' })
    } else if (card.status === 'На проверке') {
      const nextDate = [card.dueDate, card.plannedDate].filter(Boolean).sort()[0] ?? ''
      result.push({ card, date: nextDate, reason: 'На проверке' })
    }
  }
  return result.sort(comparePriority)
}

export function comparePriority(a: PriorityCard, b: PriorityCard): number {
  const rank = { 'Просрочено': 0, 'Сегодня': 1, 'На проверке': 2 }
  return rank[a.reason] - rank[b.reason] || (a.date || '9999').localeCompare(b.date || '9999') || a.card.title.localeCompare(b.card.title, 'ru')
}
