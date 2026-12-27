import { extendCardOrders, type Library } from './model'
import { validate } from './validation'

// IDs survive export, so importing the same draft twice is a no-op. Never
// match by name: two identical captions can refer to different photocards.
export function appendDraft(current: Library, draft: Library) {
  const known = new Set([...current.entities, ...current.cards].map((item) => item.id))
  const entities = draft.entities.filter((e) => !known.has(e.id))
  const cards = draft.cards.filter((c) => !known.has(c.id))
  const added = new Set(cards.map((c) => c.id))
  const records = { ...current.records }
  for (const c of cards) {
    if (draft.records[c.id]) records[c.id] = draft.records[c.id]
  }
  const orders = [...(draft.cardOrders ?? []), ...(draft.extendedOrders ?? [])].filter((ids) =>
    ids.some((id) => added.has(id)),
  )
  const presets = Object.entries(draft.sheetPresets ?? {}).filter(([id]) => !known.has(id))
  const library = validate({
    ...current,
    ...(presets.length && { sheetPresets: { ...current.sheetPresets, ...Object.fromEntries(presets) } }),
    cards: [...current.cards, ...cards],
    entities: [...current.entities, ...entities],
    records,
    cardOrders: [...(current.cardOrders ?? []), ...orders],
  })
  return { library: extendCardOrders(current, library), cards: cards.length, entities: entities.length }
}
