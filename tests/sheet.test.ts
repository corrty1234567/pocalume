import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './fixtures'
import { makeIndex } from '../src/model'
import { labelFor, type CaptionPart } from '../src/sheet'

test('PNG personal fields are opt-in and independent of batch and card names', () => {
  const lib = fixture()
  const idx = makeIndex(lib.entities)
  const card = lib.cards[0]
  card.main = '限定\n版本'
  card.names = [card.main, '別稱']
  card.notes = '卡片說明'
  const record = { ...lib.records[card.id], price: '300', notes: '私人紀錄', date: '2026-10-01' }
  const read = (...keys: CaptionPart[]) => labelFor(idx, card, new Set(keys), record)
  assert.equal(read(), '')
  assert.equal(read('group', 'series', 'channel', 'batchName', 'main'), 'Group A Series A sa 2.0 限定\n版本')
  assert.equal(read('notes', 'aliases'), '別稱 卡片說明')
  assert.equal(read('personal'), '私人紀錄')
  assert.equal(read('status', 'qty', 'date', 'price'), '已收藏 ×1 入手 2026-10-01 價格 300')
})

test('PNG cards without a batch only show the main name when enabled', () => {
  const lib = fixture()
  const idx = makeIndex(lib.entities)
  const c = lib.cards[0]
  const { series, type } = idx.links(c)
  const direct = { ...c, batch: '', series, type, main: '無批次卡名' }
  assert.equal(labelFor(idx, direct, new Set(['channel', 'batchName'])), '')
  assert.equal(labelFor(idx, direct, new Set(['channel', 'fallback'])), '無批次卡名')
  assert.equal(labelFor(idx, direct, new Set(['series'])), 'Series A')
  assert.equal(labelFor(idx, direct, new Set(['series', 'main'])), 'Series A 無批次卡名')
})
