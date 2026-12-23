import { openDB, type DBSchema } from 'idb'
import { blank, type Library, type Photo } from './model'
import { cleanLegacyLibrary } from './migration'
import type { CloudLibrary } from './cloud'
export type Media = { original: Blob; full: Blob; thumb: Blob }
interface DB extends DBSchema {
  state: { key: string; value: { version: number; schema?: number; lib: Library } }
  media: { key: string; value: Media }
}
// A separate loopback build keeps temporary work outside both the legacy
// import store and the authenticated site.
export const draftMode = import.meta.env?.MODE === 'draft' && location.hostname === '127.0.0.1'
const localDatabase = () =>
  openDB<DB>(draftMode ? 'pocalume-draft' : 'pocalume', 1, {
    upgrade(d) {
      d.createObjectStore('state')
      d.createObjectStore('media')
    },
  })
let database: ReturnType<typeof localDatabase> | undefined
function local() {
  return (database ??= localDatabase())
}
let cloud: CloudLibrary | undefined
export function connect(store: CloudLibrary) {
  cloud = store
  discard()
}
let version = 0
const pending = new Map<string, Media>()
export function stage(key: string, m: Media) {
  pending.set(key, m)
}
export function discard() {
  pending.clear()
}
export async function localMedia(key: string) {
  const item = await (await local()).get('media', key)
  if (!item) throw Error('找不到圖片')
  return item
}
export async function imageBlob(key: string, part: keyof Media) {
  const file = pending.get(key)
  if (file) return file[part]
  if (cloud) return cloud.image(key, part)
  return (await localMedia(key))[part]
}
export async function media(key: string): Promise<Media> {
  if (!cloud) return localMedia(key)
  const [original, full, thumb] = await Promise.all([
    cloud.image(key, 'original'),
    cloud.image(key, 'full'),
    cloud.image(key, 'thumb'),
  ])
  return { original, full, thumb }
}
// The pre-cloud database stays intact until its owner chooses to remove it.
export async function localCopy() {
  const entry = await (await local()).get('state', 'main')
  if (!entry) return
  const lib = entry.schema === 2 ? entry.lib : cleanLegacyLibrary(entry.lib)
  if (
    lib.cards.length ||
    lib.entities.length ||
    JSON.stringify(lib.settings) !== JSON.stringify(blank().settings)
  )
    return lib
}
export async function localImages(lib: Library) {
  const images = new Map<string, Media>()
  for (const key of photos(lib)) images.set(key, await localMedia(key))
  return images
}
export function photos(lib: Library) {
  const all = [
    ...lib.entities.map((e) => e.image),
    ...lib.cards.flatMap((c) => [c.front, c.back]),
    lib.settings.avatar,
  ]
  return new Set(all.filter((p): p is Photo => !!p).map((p) => p.key))
}
export async function loadLibrary() {
  const d = await local()
  const entry = await d.get('state', 'main')
  if (entry) {
    version = entry.version
    if (entry.schema === 2) return entry.lib
    const cleaned = cleanLegacyLibrary(entry.lib)
    await saveLibrary(cleaned, entry.lib)
    return cleaned
  }
  const lib = blank()
  await saveLibrary(lib)
  return lib
}
// Save metadata and new blobs in one transaction. Stale tabs cannot overwrite newer data.
export async function saveLibrary(lib: Library, old?: Library, imported?: Map<string, Media>) {
  if (cloud) {
    await cloud.save(lib, old, pending, imported)
    photos(lib).forEach((k) => pending.delete(k))
    return
  }
  const d = await local()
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
  state.put({ version: version + 1, schema: 2, lib }, 'main')
  await tx.done
  version++
  keys.forEach((k) => pending.delete(k))
}
