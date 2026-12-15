import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/demo'
import {
  cardError,
  defaults,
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

test('search and filter 20,000 card records without dropping duplicate versions', (t) => {
  const lib = demo(),
    idx = makeIndex(lib.entities)
  const cards = Array.from({ length: 20000 }, (_, i) => ({ ...lib.cards[i % 12], id: 'copy-' + i }))
  const start = performance.now()
  const matching = cards.filter(
    (c) =>
      matches(idx, c, { group: idx.get(lib.cards[0].batch)!.group, category: '專輯' }, '未收藏') &&
      idx.search(c).includes('張員瑛'),
  )
  const elapsed = performance.now() - start
  t.diagnostic('20,000 records in ' + Math.round(elapsed) + ' ms')
  assert.equal(matching.length, 1667)
  assert.equal(idx.title(matching.at(-1)!), 'IVE SWITCH 1.0 專輯卡')
})

test('batch names preserve case, omit blank parts and respond to related changes', () => {
  const lib = demo()
  const idx = makeIndex(lib.entities)
  const card = lib.cards[1]
  const b = idx.get(card.batch)!
  const channel = idx.get(b.channel)!
  assert.equal(idx.title(card), 'Armageddon wm2.0 通路特典卡')
  channel.short = 'Wm'
  channel.aliases = ['特別代號']
  card.names = ['別稱', '卡名']
  card.main = '卡名'
  assert.equal(idx.title(card), 'Armageddon Wm2.0 通路特典卡 卡名')
  for (const q of ['特別代號', 'WITHMUU', '別稱', 'winter', '金旼炡', 'AESPA', '通路特典卡', 'wm2.0'])
    assert.ok(idx.search(card).includes(normalize(q)))
  channel.short = ''
  assert.equal(idx.title(card), 'Armageddon WITHMUU2.0 通路特典卡 卡名')
  b.channel = ''
  assert.equal(idx.title(card), 'Armageddon 2.0 通路特典卡 卡名')
  assert.ok(sameBatch(b, { ...b, id: 'copy' }))
  assert.ok(!sameBatch(b, { ...b, id: 'copy', channel: channel.id }))
  assert.ok(!sameBatch(b, { ...b, id: 'copy', group: 'other' }))
})
test('required custom values, valid options and ordered naming', () => {
  const lib = demo(),
    idx = makeIndex(lib.entities)
  const c = lib.cards[0],
    b = idx.get(c.batch)!
  const type = idx.get(b.type)!
  const field = { ...idx.list('type').at(-1)!.fields[0], inTitle: true, required: true }
  type.fields = [
    field,
    { ...field, id: 'site', name: '場次', initial: '晚場', type: 'single', options: ['晚場', '午場'] },
  ]
  const card = defaults(c, b, idx)
  assert.match(cardError(card, idx), /活動日期/)
  card.values[field.id] = '2026-02-20'
  card.names = ['限定版']
  assert.equal(cardError(card, idx), '')
  assert.equal(idx.title(card), 'IVE SWITCH 1.0 專輯卡 2026-02-20 晚場 限定版')
  card.values.site = '不存在'
  assert.match(cardError(card, idx), /場次/)
})
test('invalid group edits are rejected, valid reassignment preserves records', () => {
  const lib = demo(),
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
  assert.equal(makeIndex(next.entities).people(next.cards[0]), 'Yujin')
  assert.throws(() => replaceEntity(lib, member, lib.cards[1].members[0]), /成員/)
  assert.deepEqual(stats(lib.cards, lib.records), {
    total: 12,
    owned: 7,
    qty: 7,
    collecting: 2,
    wish: 2,
    percent: 58,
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
