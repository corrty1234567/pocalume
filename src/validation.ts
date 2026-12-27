import { kinds, reconcile, statuses, type Library } from './model'
import { toneKeys } from './color'
import { validSheetPreset } from './sheetPresets'

const validKey = (id: string) =>
  typeof id === 'string' && /^[a-zA-Z0-9-]+$/.test(id) && !Object.hasOwn(Object.prototype, id)
function validStrings(arr: string[]) {
  return Array.isArray(arr) && arr.every((s) => typeof s === 'string')
}
export function validate(data: Library) {
  const invalid = () => {
    throw Error('備份中的資料格式不正確，原圖鑑已保留。')
  }
  const { entities, cards, records, settings } = data
  const ids = new Set<string>()
  for (const e of entities) {
    if (
      !validKey(e.id) ||
      ids.has(e.id) ||
      !Object.hasOwn(kinds, e.kind) ||
      !validStrings(e.aliases) ||
      !validStrings([e.name, e.notes, e.date, e.category, e.short, e.group, e.channel, e.type, e.series])
    )
      invalid()
    ids.add(e.id)
    if (
      e.fieldDefaults !== undefined &&
      (e.kind !== 'batch' ||
        !e.fieldDefaults ||
        typeof e.fieldDefaults !== 'object' ||
        Array.isArray(e.fieldDefaults) ||
        !validStrings(Object.values(e.fieldDefaults)))
    )
      invalid()
    for (const f of e.fields) {
      if (!validKey(f.id) || !validStrings(f.options) || !validStrings([f.name, f.help, f.initial])) invalid()
    }
  }
  for (const c of cards) {
    if (
      !validKey(c.id) ||
      ids.has(c.id) ||
      typeof c.batch !== 'string' ||
      (!c.batch && (!c.series || !c.type || !validKey(c.series) || !validKey(c.type))) ||
      !validStrings(c.members) ||
      !validStrings(c.names) ||
      !validStrings([c.notes, c.main, ...Object.values(c.values)]) ||
      !Number.isFinite(c.created) ||
      !Number.isFinite(c.order)
    )
      invalid()
    ids.add(c.id)
  }
  if (data.sheetPresets !== undefined) {
    const presets = data.sheetPresets
    if (!presets || typeof presets !== 'object' || Array.isArray(presets)) invalid()
    const series = new Set(entities.filter((e) => e.kind === 'series').map((e) => e.id))
    for (const [id, preset] of Object.entries(presets)) {
      if (!series.has(id) || !validSheetPreset(preset)) invalid()
    }
  }
  if (data.cardOrders !== undefined || data.extendedOrders !== undefined) {
    const cardIds = new Set(cards.map((c) => c.id))
    for (const orders of [data.cardOrders, data.extendedOrders]) {
      if (orders === undefined) continue
      if (!Array.isArray(orders)) invalid()
      for (const order of orders) {
        if (
          !validStrings(order) ||
          new Set(order).size !== order.length ||
          !order.every((id) => cardIds.has(id))
        )
          invalid()
      }
    }
  }
  for (const [id, r] of Object.entries(records)) {
    if (
      !ids.has(id) ||
      !statuses.includes(r.status) ||
      !Number.isSafeInteger(r.qty) ||
      r.qty < 0 ||
      !validStrings([r.notes, r.date, r.price])
    )
      invalid()
  }
  if (
    ![0, 1, 2].includes(settings.density) ||
    !validStrings(settings.pins) ||
    typeof settings.nickname !== 'string'
  )
    invalid()
  for (const p of [
    settings.avatar,
    ...entities.map((e) => e.image),
    ...cards.flatMap((c) => [c.front, c.back]),
  ]) {
    if (p !== undefined && (!p || !validKey(p.key))) invalid()
    if (p?.crop) {
      const t = p.crop
      const tone = t.tone
      if (
        tone !== undefined &&
        (!tone || !toneKeys.every((key) => Number.isInteger(tone[key]) && Math.abs(tone[key]) <= 100))
      )
        invalid()
      if (
        ![t.zoom, t.angle, t.x, t.y, t.ratio].every(Number.isFinite) ||
        t.ratio < 0.5 ||
        t.ratio > 2 ||
        t.zoom < 1 ||
        t.zoom > 5
      )
        invalid()
    }
  }
  return reconcile(data)
}
