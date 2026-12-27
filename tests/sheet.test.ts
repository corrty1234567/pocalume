import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './fixtures'
import { makeIndex } from '../src/model'
import { captionKey, labelFor, type CaptionPart } from '../src/sheet'
import {
  defaultSheet,
  removeSheetCaptions,
  restoreSheet,
  saveSheet,
  updateSheetTypes,
} from '../src/sheetPresets'
import { validate } from '../src/validation'

test('series presets survive JSON backup with multiline and blank names, custom fields and photos-only undo', () => {
  const lib = fixture()
  const [a, b] = lib.cards
  const id = makeIndex(lib.entities).links(a).series
  const draft = defaultSheet('標題\n第二行')
  const p = draft.preferences
  p.label = 'custom'
  p.parts = new Set(['main', 'field:version', 'batchName'])
  p.columns = 9
  const ka = captionKey(a, p)
  const kb = captionKey(b, p)
  p.captionEdits = new Map([
    [ka, '上\n下'],
    [kb, ''],
  ])
  draft.beforePhotos = p
  draft.preferences = { ...p, showTitle: false, label: 'none', parts: new Set() }
  lib.sheetPresets = { [id]: saveSheet(draft) }
  const backup = validate(JSON.parse(JSON.stringify(lib)))
  const preset = backup.sheetPresets![id]
  const restored = restoreSheet(preset)
  assert.deepEqual(restored, { ...draft, typeIds: undefined })
  assert.equal(captionKey(a, { ...p, parts: new Set([...p.parts].reverse()) }), ka)
  assert.notEqual(captionKey(a, { ...p, parts: new Set(['main']) }), ka)
  assert.notEqual(captionKey(a, { ...p, label: 'main' }), ka)
  const remaining = removeSheetCaptions(backup.sheetPresets, new Set([a.id]))
  assert.deepEqual(remaining![id].captions, [[kb, '']])
  assert.equal(preset.captions.length, 2)
  preset.layout.columns = 0
  assert.throws(() => validate(backup), /資料格式/)
})

test('series card type choices survive editing a subset and return to automatic inclusion on select all', () => {
  const all = new Set(['a', 'b', 'c', 'd'])
  const batch = new Set(['b', 'c'])
  assert.deepEqual(updateSheetTypes(all, batch, new Set(['c'])), ['a', 'c', 'd'])
  assert.deepEqual(updateSheetTypes(all, batch, new Set(['b']), ['a', 'c']), ['a', 'b'])
  assert.equal(updateSheetTypes(all, all, all, ['b']), undefined)
})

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
