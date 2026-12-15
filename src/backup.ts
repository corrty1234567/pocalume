import {
  ZipReader,
  ZipWriter,
  BlobReader,
  BlobWriter,
  TextReader,
  TextWriter,
  type FileEntry,
} from '@zip.js/zip.js'
import { kinds, reconcile, statuses, type Library } from './model'
import { media, photos, type Media } from './storage'
import { cleanLegacyLibrary } from './migration'

const parts = ['original', 'full', 'thumb'] as const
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
export async function exportData(lib: Library) {
  const zip = new ZipWriter(new BlobWriter('application/zip'), { level: 0, useWebWorkers: false })
  const files: Record<string, string> = {}
  for (const key of photos(lib)) {
    const m = await media(key)
    for (const part of parts) {
      const path = 'media/' + key + '/' + part
      files[path] = m[part].type
      await zip.add(path, new BlobReader(m[part]))
    }
  }
  await zip.add('pocalume.json', new TextReader(JSON.stringify({ schema: 2, lib, files })))
  const url = URL.createObjectURL(await zip.close())
  const a = document.createElement('a')
  a.download = 'Pocalume-' + new Date().toISOString().slice(0, 10) + '.zip'
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export async function importData(file: File) {
  const zip = new ZipReader(new BlobReader(file), { useWebWorkers: false, checkSignature: true })
  try {
    const entries = new Map(
      (await zip.getEntries()).filter((e): e is FileEntry => !e.directory).map((e) => [e.filename, e]),
    )
    const json = entries.get('pocalume.json')
    if (!json || json.uncompressedSize > 200_000_000) throw Error('無法辨識備份')
    const { schema, lib, files } = JSON.parse(await json.getData(new TextWriter()))
    if (schema !== 1 && schema !== 2) throw Error('備份版本不相容')
    const checked = validate(schema === 1 ? cleanLegacyLibrary(lib) : lib)
    const images = new Map<string, Media>()
    for (const key of photos(checked)) {
      const item = {} as Media
      for (const part of parts) {
        const path = 'media/' + key + '/' + part
        const entry = entries.get(path)
        if (!entry || !entry.uncompressedSize || entry.uncompressedSize > 500_000_000)
          throw Error('備份缺少圖片或檔案過大')
        item[part] = await entry.getData(new BlobWriter(files[path]))
        const img = new Image()
        img.src = URL.createObjectURL(item[part])
        try {
          await img.decode()
        } finally {
          URL.revokeObjectURL(img.src)
        }
      }
      images.set(key, item)
    }
    return { checked, images }
  } finally {
    await zip.close()
  }
}
