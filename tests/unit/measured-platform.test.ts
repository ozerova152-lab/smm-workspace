import assert from 'node:assert/strict'
import test from 'node:test'
import { assertMeasuredPlatformsUnchanged, newCard, type ContentCard } from '../../src/lib/content-records.ts'

const legacy: ContentCard = { ...newCard('Публикация', { title: 'Публикация', platformId: 'other' }), id: 'card', projectId: 'project', archived: false }
const returnTo = (platformId: string): ContentCard => ({ ...legacy, platformId })

test('legacy publication can return only to the single platform of every measurement', () => {
  const onePlatform = [{ publicationId: 'card', platformId: 'original' }, { publicationId: 'card', platformId: 'original' }]
  assert.doesNotThrow(() => assertMeasuredPlatformsUnchanged([legacy], [returnTo('original')], onePlatform))
  assert.throws(() => assertMeasuredPlatformsUnchanged([legacy], [returnTo('third')], onePlatform), /уже есть аналитика/)
  const mixed = [...onePlatform, { publicationId: 'card', platformId: 'third' }]
  assert.throws(() => assertMeasuredPlatformsUnchanged([legacy], [returnTo('original')], mixed), /уже есть аналитика/)
})
