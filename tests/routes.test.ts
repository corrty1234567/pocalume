import test from 'node:test'
import assert from 'node:assert/strict'
import { makeRoutes } from '../src/routes'
import { emptyEntity } from '../src/model'

test('series URLs handle names, multiple languages, old bookmarks, and invalid input', () => {
  const group = { ...emptyEntity('group'), name: '  IVE ' }
  const series = { ...emptyEntity('series'), group: group.id, name: 'IVE SWITCH' }
  const intl = { ...emptyEntity('series'), group: group.id, name: '回憶錄 / 우리 #2' }
  const { read, href } = makeRoutes([group, series, intl])
  const resolve = (path: string) => read(new URL(path, 'https://site.test'))
  assert.equal(href('series', { series: series.id }), '/series/ive/ive_switch')
  assert.equal(resolve('/serIes/IVE/IVE_SWITCH/').seriesId, series.id)
  const path = href('series', { series: intl.id })
  assert.equal(decodeURIComponent(path), '/series/ive/回憶錄_우리_2')
  assert.equal(resolve(path).seriesId, intl.id)
  assert.equal(resolve('/series/ive/%ZZ').seriesId, null)
  assert.equal(resolve('/series/ive/unknown').seriesId, null)
  assert.equal(resolve('/#series').page, 'series')
  assert.equal(resolve('/series').seriesId, undefined)
  assert.deepEqual(resolve(href('cards', { series: series.id }, '一 二')), {
    page: 'cards',
    filters: { series: series.id },
    q: '一 二',
  })
})
test('colliding slugs stay distinct across reordering and removal', () => {
  const group = { ...emptyEntity('group'), name: 'Group' }
  const first = { ...emptyEntity('series'), group: group.id, name: 'Series A' }
  const second = { ...emptyEntity('series'), group: group.id, name: 'Series_A' }
  const { read, href } = makeRoutes([group, first, second])
  const url = new URL(href('series', { series: second.id }), 'https://site.test')
  assert.notEqual(href('series', { series: first.id }), url.pathname)
  assert.equal(read(url).seriesId, second.id)
  first.order = 2
  assert.equal(makeRoutes([group, first, second]).read(url).seriesId, second.id)
  assert.equal(makeRoutes([group, second]).read(url).seriesId, second.id)
})
