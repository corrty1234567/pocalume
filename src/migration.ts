import { type Library, type Photo } from './model'

// Version 1 bundled these identifiers. Uploaded images and user-created entries use UUIDs.
const bundledPhoto = (photo?: Photo) =>
  !!photo && /^(photo([1-9]|1[0-2])|cover(19|2[0-4])|reverse)$/.test(photo.key)
const bundledEntity = (id: string) => /^demo-\d+$/.test(id)

export function cleanLegacyLibrary(lib: Library): Library {
  const cards = lib.cards
    .filter((c) => !/^example-([1-9]|1[0-2])$/.test(c.id))
    .map((c) => {
      const copy = { ...c }
      // A user may have duplicated a bundled card and kept its original image.
      if (bundledPhoto(copy.front)) {
        delete copy.front
        copy.needsFront = true
      }
      if (bundledPhoto(copy.back)) delete copy.back
      return copy
    })
  const byId = new Map(lib.entities.map((e) => [e.id, e]))
  const keep = new Set(lib.entities.filter((e) => !bundledEntity(e.id)).map((e) => e.id))
  for (const card of cards) {
    if (card.batch) keep.add(card.batch)
    else {
      if (card.series) keep.add(card.series)
      if (card.type) keep.add(card.type)
    }
    for (const member of card.members) keep.add(member)
  }
  // Follow every link used by personal data, including batch → series → group.
  for (const id of keep) {
    const e = byId.get(id)
    if (e) for (const link of [e.group, e.series, e.channel, e.type]) if (link) keep.add(link)
  }
  const entities = lib.entities
    .filter((e) => keep.has(e.id))
    .map((e) => (bundledPhoto(e.image) ? { ...e, image: undefined } : e))
  const cardIds = new Set(cards.map((c) => c.id))
  const records = Object.fromEntries(Object.entries(lib.records).filter(([id]) => cardIds.has(id)))
  const settings = {
    ...lib.settings,
    pins: lib.settings.pins.filter((id) => keep.has(id) && !bundledEntity(id)),
  }
  if (bundledPhoto(settings.avatar)) delete settings.avatar
  if (settings.nickname === 'Lumi') settings.nickname = '收藏家'
  return { entities, cards, records, settings }
}
