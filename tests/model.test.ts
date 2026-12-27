import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './fixtures'
import { appendDraft } from '../src/draft'
import { cleanLegacyLibrary } from '../src/migration'
import { validate } from '../src/validation'
import {
  savedOrder,
  orderCards,
  extendCardOrders,
  previousSeriesOrder,
  cardError,
  defaults,
  emptyEntity,
  impact,
  makeIndex,
  matches,
  normalize,
  reconcile,
  replaceEntity,
  sameBatch,
  stats,
} from '../src/model'
import { frame, fresh } from '../src/crop'

test('removing an unnamed batch keeps the original cards, classification, photos and records', () => {
  const lib = fixture()
  const batch = makeIndex(lib.entities).get(lib.cards[0].batch)!
  batch.name = ''
  const idx = makeIndex(reconcile(lib).entities)
  assert.equal(idx.title(lib.cards[0]), 'Series A sa 測試卡類')
  const next = replaceEntity(lib, batch, '')
  assert.deepEqual(next.records, lib.records)
  assert.deepEqual(
    next.cards,
    lib.cards.map((c) =>
      c.batch === batch.id ? { ...c, batch: '', series: batch.series, type: batch.type } : c,
    ),
  )
  assert.ok(!next.entities.some((e) => e.id === batch.id))
})

test('cards can reference a series and type without a batch or channel', () => {
  const lib = fixture()
  const idx = makeIndex(lib.entities)
  const batch = idx.get(lib.cards[0].batch)!
  const { series, type, group } = batch
  const direct = { ...lib.cards[0], batch: '', series, type }
  assert.equal(cardError(direct, idx), '')
  assert.equal(cardError({ ...direct, series: '' }, idx), '請選擇系列')
  assert.equal(cardError({ ...direct, type: '' }, idx), '請選擇卡類')
  assert.match(cardError({ ...direct, members: lib.cards[2].members }, idx), /成員與團體不符/)
  assert.equal(idx.title(direct), 'Series A 測試卡類')
  assert.equal(idx.title(direct, { includeSeries: false }), '測試卡類')
  assert.ok(idx.search(direct).includes(normalize('Group A')))
  assert.ok(!idx.search(direct).includes(normalize('Store A')))
  assert.ok(matches(idx, direct, { batch: '-', series, type, group, category: '專輯' }, '未收藏'))
  assert.ok(!matches(idx, direct, { channel: batch.channel }, '未收藏'))
  assert.ok(!matches(idx, direct, { batch: batch.id }, '未收藏'))
  assert.deepEqual(defaults(direct, batch, idx), lib.cards[0])
})

test('reassigning a series or type updates direct cards without creating batches', () => {
  const lib = fixture()
  const idx = makeIndex(lib.entities)
  const { group, series, type } = idx.get(lib.cards[0].batch)!
  const newType = { ...emptyEntity('type'), name: '新卡類' }
  const newSeries = { ...emptyEntity('series'), name: '新系列', group, category: '演唱會' }
  lib.entities = [...lib.entities.filter((e) => e.kind !== 'batch'), newSeries, newType]
  lib.cards = [{ ...lib.cards[0], batch: '', series, type }]
  for (const id of [group, series, type, lib.cards[0].members[0]]) {
    const stats = impact(lib, idx.get(id)!)
    assert.equal(stats.cards, 1)
    assert.equal(stats.batches, 0)
    assert.equal(stats.used, true)
  }
  const changed = replaceEntity(lib, idx.get(series)!, newSeries.id)
  const result = replaceEntity(changed, idx.get(type)!, newType.id)
  const nextIndex = makeIndex(result.entities)
  assert.equal(nextIndex.title(result.cards[0]), '新系列 新卡類')
  assert.equal(nextIndex.list('batch').length, 0)
  assert.equal(result.cards[0].batch, '')
})

test('search and filter 20,000 card records without dropping duplicate versions', (t) => {
  const lib = fixture(),
    idx = makeIndex(lib.entities)
  const cards = Array.from({ length: 20000 }, (_, i) => ({
    ...lib.cards[i % lib.cards.length],
    id: 'copy-' + i,
  }))
  const start = performance.now()
  const matching = cards.filter(
    (c) =>
      matches(idx, c, { group: idx.get(lib.cards[0].batch)!.group, category: '專輯' }, '未收藏') &&
      idx.search(c).includes('aliasa1'),
  )
  const elapsed = performance.now() - start
  t.diagnostic('20,000 records in ' + Math.round(elapsed) + ' ms')
  assert.equal(matching.length, 5000)
  assert.equal(idx.title(matching.at(-1)!), 'Series A sa 2.0 測試卡類')
})

test('batch names preserve case, omit blank parts and respond to related changes', () => {
  const lib = fixture()
  const idx = makeIndex(lib.entities)
  const card = lib.cards[2]
  const b = idx.get(card.batch)!
  const channel = idx.get(b.channel)!
  assert.equal(idx.title(card), 'Series B sa 2.0 測試卡類')
  channel.short = 'Wm'
  channel.aliases = ['特別代號']
  card.names = ['別稱', '卡名']
  card.main = '卡名'
  assert.equal(idx.title(card), 'Series B Wm 2.0 測試卡類 卡名')
  for (const q of ['特別代號', 'Store A', '別稱', 'B1', 'aliasB1', 'Group B', '測試卡類', 'wm2.0'])
    assert.ok(idx.search(card).includes(normalize(q)))
  channel.short = ''
  assert.equal(idx.title(card), 'Series B Store A 2.0 測試卡類 卡名')
  b.channel = ''
  assert.equal(idx.title(card), 'Series B 2.0 測試卡類 卡名')
  assert.ok(sameBatch(b, { ...b, id: 'copy' }))
  assert.ok(!sameBatch(b, { ...b, id: 'copy', channel: channel.id }))
  assert.ok(!sameBatch(b, { ...b, id: 'copy', group: 'other' }))
})
test('required custom values, valid options and ordered naming', () => {
  const lib = fixture(),
    idx = makeIndex(lib.entities)
  const c = lib.cards[0],
    b = idx.get(c.batch)!
  const type = idx.get(b.type)!
  const field = {
    id: 'event-date',
    name: '活動日期',
    help: '',
    options: [],
    initial: '',
    type: 'date' as const,
    visible: true,
    inTitle: true,
    required: true,
  }
  type.fields = [
    field,
    { ...field, id: 'site', name: '場次', initial: '晚場', type: 'single', options: ['晚場', '午場'] },
  ]
  const card = defaults(c, b, idx)
  assert.match(cardError(card, idx), /活動日期/)
  card.values[field.id] = '2026-02-20'
  card.names = ['限定版']
  assert.equal(cardError(card, idx), '')
  assert.equal(idx.title(card), 'Series A sa 2.0 測試卡類 2026-02-20 晚場 限定版')
  assert.equal(idx.title(card, { includeSeries: false }), 'sa 2.0 測試卡類 2026-02-20 晚場 限定版')
  b.fieldDefaults = { site: '午場', 'event-date': '2026-05-05' }
  assert.equal(defaults(c, b, idx).values.site, '午場')
  assert.equal(defaults(card, b, idx).values.site, '晚場')
  assert.equal(cardError(defaults(c, b, idx), idx), '')
  assert.equal(defaults({ ...c, values: { site: '' } }, b, idx).values.site, '')
  b.fieldDefaults.site = '無效'
  assert.throws(() => reconcile(lib), /場次/)
  card.values.site = '不存在'
  assert.match(cardError(card, idx), /場次/)
})
test('invalid group edits are rejected, valid reassignment preserves records', () => {
  const lib = fixture(),
    idx = makeIndex(lib.entities),
    b = idx.get(lib.cards[0].batch)!
  const other = idx.list('batch')[1]
  assert.throws(
    () =>
      reconcile({
        ...lib,
        entities: lib.entities.map((e) => (e === b ? { ...e, group: other.group, series: other.series } : e)),
      }),
    /成員/,
  )
  const member = idx.get(lib.cards[0].members[0])!
  assert.equal(impact(lib, member).cards, 1)
  const next = replaceEntity(lib, member, idx.list('member')[1].id)
  assert.equal(next.records, lib.records)
  assert.equal(makeIndex(next.entities).people(next.cards[0]), 'A2')
  assert.throws(() => replaceEntity(lib, member, lib.cards[2].members[0]), /成員/)
  assert.deepEqual(stats(lib.cards, lib.records), {
    total: 4,
    owned: 2,
    qty: 2,
    collecting: 0,
    wish: 0,
    percent: 50,
  })
  assert.equal(
    lib.cards.filter((c) =>
      matches(
        idx,
        c,
        { group: b.group, member: member.id, series: b.series, batch: b.id, category: '專輯' },
        '已收藏',
      ),
    ).length,
    1,
  )
})
test('legacy cleanup preserves personal images, records, and the minimum set of referenced entities', () => {
  const lib = fixture()
  const original = lib.cards[0]
  const series = lib.entities.find((e) => e.kind === 'series')!
  const batch = lib.entities.find((e) => e.id === original.batch)!
  const channel = lib.entities.find((e) => e.id === batch.channel)!
  const unused = lib.entities.find((e) => e.name === 'Store B')!
  unused.id = 'demo-9'
  series.id = batch.series = 'demo-1'
  series.image = { key: 'cover20' }
  channel.id = 'demo-2'
  for (const item of lib.entities) if (item.kind === 'batch') item.channel = channel.id
  const custom = { ...original, id: 'custom', front: { key: 'personal' }, back: { key: 'reverse' } }
  lib.cards = [
    { ...original, id: 'example-1', front: { key: 'photo1' } },
    custom,
    { ...original, id: 'copy', front: { key: 'photo2' } },
  ]
  lib.records = { 'example-1': lib.records[original.id], custom: lib.records[original.id] }
  const next = reconcile(cleanLegacyLibrary(lib))
  assert.deepEqual(
    next.cards.map((c) => c.id),
    ['custom', 'copy'],
  )
  assert.equal(next.cards[0].front?.key, 'personal')
  assert.equal(next.cards[0].back, undefined)
  assert.equal(next.cards[1].front, undefined)
  assert.match(cardError(next.cards[1], makeIndex(next.entities)), /正面圖片/)
  assert.deepEqual(Object.keys(next.records), ['custom'])
  assert.ok(!next.entities.some((e) => e.id === unused.id))
  assert.equal(next.entities.find((e) => e.id === series.id)?.image, undefined)
  assert.equal(makeIndex(next.entities).title(next.cards[0]), 'Series A sa 2.0 測試卡類')
})
test('rotated crop stays inside original image even with excessive dragging', () => {
  for (const [w, h] of [
    [200, 2000],
    [800, 810],
    [4032, 3024],
    [1900, 370],
  ]) {
    for (const zoom of [1, 1.3, 4]) {
      for (let angle = -360; angle <= 360; angle += 3.7) {
        const { height, scale, a, x, y } = frame(w, h, { ...fresh(true), x: 2, y: -3, angle, zoom }, 660)
        assert.equal(height, 1020)
        for (const u of [-330, 330])
          for (const v of [-510, 510]) {
            assert.ok(Math.abs((u - x) * Math.cos(a) + (v - y) * Math.sin(a)) <= (w * scale) / 2 + 1e-5)
            assert.ok(Math.abs(-(u - x) * Math.sin(a) + (v - y) * Math.cos(a)) <= (h * scale) / 2 + 1e-5)
          }
      }
    }
  }
})
test('menu order is natural A-Z without changing custom entity ranks', () => {
  const lib = fixture()
  const channels = lib.entities.filter((e) => e.kind === 'channel')
  channels[0].name = 'zebra'
  channels[1].name = 'Alpha'
  const batch = lib.entities.find((e) => e.kind === 'batch')!
  batch.name = '10'
  lib.entities.push({ ...batch, id: 'two', name: '2' })
  const idx = makeIndex(lib.entities)
  assert.deepEqual(
    idx.menu('channel').map((e) => e.name),
    ['Alpha', 'zebra'],
  )
  assert.deepEqual(
    idx.list('channel').map((e) => e.name),
    ['zebra', 'Alpha'],
  )
  assert.deepEqual(
    idx.menu('batch').map((e) => e.name),
    ['2', '10', '2.0'],
  )
})
test('draft merge keeps existing records, settings and order and ignores repeated IDs', () => {
  const original = fixture()
  const draft = fixture()
  draft.settings.nickname = 'temporary'
  draft.cardOrders = [draft.cards.map((c) => c.id).reverse()]
  original.cardOrders = [original.cards.map((c) => c.id)]
  const before = structuredClone(original)
  const merged = appendDraft(original, draft)
  assert.equal(merged.cards, 4)
  assert.equal(merged.library.cards.length, 8)
  assert.deepEqual(original, before)
  assert.deepEqual(merged.library.settings, before.settings)
  assert.deepEqual(merged.library.cardOrders, [...original.cardOrders, ...draft.cardOrders])
  assert.deepEqual(merged.library.records, { ...original.records, ...draft.records })
  draft.records[draft.cards[0].id] = { ...draft.records[draft.cards[0].id], notes: 'later edit' }
  const again = appendDraft(merged.library, draft)
  assert.equal(again.cards, 0)
  assert.equal(again.entities, 0)
  assert.equal(again.library.records[draft.cards[0].id].notes, '')
  assert.deepEqual(again.library, merged.library)
})

test('orders match exact card sets only and replace just the matching permutation', () => {
  const lib = fixture()
  const [a, b, c, d] = lib.cards
  const one = orderCards(lib, [c, b, a])
  assert.equal(one.cards, lib.cards)
  assert.deepEqual(savedOrder(one, [b, a, c]), [c, b, a])
  for (const other of [[a, b], [a, b, d], lib.cards]) assert.equal(savedOrder(one, other), undefined)
  const two = orderCards(orderCards(one, [d, b, a]), [a, c, b])
  assert.equal(two.cardOrders?.length, 2)
  assert.deepEqual(savedOrder(two, [a, b, c]), [a, c, b])
  assert.deepEqual(savedOrder(two, [a, b, d]), [d, b, a])
  assert.throws(() => orderCards(lib, [a, a]))
})

test('successive additions extend the exact series, batch and gallery orders independently', () => {
  const lib = fixture()
  const [a, b, c, d] = lib.cards
  const { series, type } = makeIndex(lib.entities).links(a)
  const x = { ...a, id: 'x', batch: '', series, type }
  const y = { ...b, id: 'y' }
  const z = { ...a, id: 'z' }
  const start = orderCards(orderCards(lib, [b, a]), [d, a, c, b])
  const first = extendCardOrders(start, { ...start, cards: [x, ...start.cards] })
  assert.deepEqual(savedOrder(first, [a, b, x]), [b, a, x])
  assert.deepEqual(savedOrder(first, [a, b]), [b, a])
  assert.deepEqual(savedOrder(first, first.cards), [d, a, c, b, x])
  assert.equal(savedOrder(first, [c, d]), undefined)
  const changed = orderCards(first, [x, a, b])
  const second = extendCardOrders(changed, { ...changed, cards: [y, ...changed.cards] })
  const third = extendCardOrders(second, { ...second, cards: [z, ...second.cards] })
  const restored = validate(JSON.parse(JSON.stringify(third)))
  assert.deepEqual(savedOrder(restored, [z, y, x, b, a]), [x, a, b, y, z])
  assert.deepEqual(savedOrder(restored, [b, a, y, z]), [b, a, y, z])
  assert.deepEqual(savedOrder(restored, restored.cards), [d, a, c, b, x, y, z])
  assert.equal(savedOrder(restored, [b, a, y]), undefined)
  assert.equal(savedOrder(restored, [b, a, z]), undefined)
  assert.equal(savedOrder(restored, [a, c]), undefined)
  assert.deepEqual(start.cardOrders, [
    [d.id, a.id, c.id, b.id],
    [b.id, a.id],
  ])
  assert.throws(() => validate({ ...third, extendedOrders: [[a.id, 'missing']] }))
})

test('a smaller saved set cannot silently become a series order, even if it has the oldest cards', () => {
  const lib = fixture()
  const [a, b, c] = lib.cards
  const { series, type } = makeIndex(lib.entities).links(a)
  const x = { ...a, id: 'x', batch: '', series, type, order: -1 }
  const y = { ...b, id: 'y', order: -2 }
  const old = orderCards({ ...lib, cards: [x, ...lib.cards] }, [b, a])
  const next = extendCardOrders(old, { ...old, cards: [y, ...old.cards] })
  assert.equal(savedOrder(next, [y, x, a, b]), undefined)
  assert.deepEqual(savedOrder(next, [y, a, b]), [b, a, y])
  assert.deepEqual(previousSeriesOrder(next, [y, x, a, b]), { count: 2, ids: [b.id, a.id, y.id, x.id] })
  assert.equal(previousSeriesOrder(next, [y, a, x, b]), undefined)
  assert.equal(previousSeriesOrder(next, [y, x, a, c]), undefined)
})
