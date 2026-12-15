import { openDB, type DBSchema } from 'idb'
import { demo } from './demo'
import { type Library, type Photo } from './model'
export type Media = { original: Blob; full: Blob; thumb: Blob }
interface DB extends DBSchema {
  state: { key: string; value: { version: number; lib: Library } }
  media: { key: string; value: Media }
}
const db = openDB<DB>('pocalume', 1, {
  upgrade(d) {
    d.createObjectStore('state')
    d.createObjectStore('media')
  },
})
let version = 0
const pending = new Map<string, Media>()
export function stage(key: string, m: Media) {
  pending.set(key, m)
}
export function discard() {
  pending.clear()
}
export const isDemo = (key: string) => /^(photo([1-9]|1[0-2])|cover(19|2[0-4])|reverse)$/.test(key)
export function demoURL(key: string) {
  return '/demo/' + key + (key === 'reverse' ? '.svg' : '.jpg')
}
export async function media(key: string) {
  const item = pending.get(key) || (await (await db).get('media', key))
  if (!item) throw Error('找不到圖片')
  return item
}
export function photos(lib: Library) {
  const all = [
    ...lib.entities.map((e) => e.image),
    ...lib.cards.flatMap((c) => [c.front, c.back]),
    lib.settings.avatar,
  ]
  return new Set(all.filter((p): p is Photo => !!p && !isDemo(p.key)).map((p) => p.key))
}
export async function loadLibrary() {
  const d = await db
  const entry = await d.get('state', 'main')
  if (entry) {
    version = entry.version
    return entry.lib
  }
  const lib = demo()
  await saveLibrary(lib)
  return lib
}
// Save metadata and new blobs in one transaction. Stale tabs cannot overwrite newer data.
export async function saveLibrary(lib: Library, old?: Library, imported?: Map<string, Media>) {
  const d = await db
  const keys = photos(lib)
  const previous = old ? photos(old) : new Set<string>()
  const tx = d.transaction(['media', 'state'], 'readwrite')
  const state = tx.objectStore('state')
  const m = tx.objectStore('media')
  if (((await state.get('main'))?.version || 0) !== version) {
    await tx.done
    throw Error('其他分頁已更新圖鑑，請重新整理後再操作。')
  }
  for (const key of keys) {
    const file = imported?.get(key) ?? pending.get(key)
    if (file) m.put(file, key)
  }
  for (const key of previous) if (!keys.has(key)) m.delete(key)
  state.put({ version: version + 1, lib }, 'main')
  await tx.done
  version++
  keys.forEach((k) => pending.delete(k))
}
