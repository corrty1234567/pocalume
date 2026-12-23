import {
  ZipReader,
  ZipWriter,
  BlobReader,
  BlobWriter,
  TextReader,
  TextWriter,
  type FileEntry,
} from '@zip.js/zip.js'
import type { Library } from './model'
import { validate } from './validation'
import { draftMode, media, photos, type Media } from './storage'
import { cleanLegacyLibrary } from './migration'

const parts = ['original', 'full', 'thumb'] as const
export async function exportData(lib: Library, read = media) {
  const zip = new ZipWriter(new BlobWriter('application/zip'), { level: 0, useWebWorkers: false })
  const files: Record<string, string> = {}
  for (const key of photos(lib)) {
    const m = await read(key)
    for (const part of parts) {
      const path = 'media/' + key + '/' + part
      files[path] = m[part].type
      await zip.add(path, new BlobReader(m[part]))
    }
  }
  // Older clients must reject drafts instead of offering a destructive restore.
  await zip.add(
    'pocalume.json',
    new TextReader(JSON.stringify({ schema: draftMode ? 'draft-1' : 2, lib, files })),
  )
  const url = URL.createObjectURL(await zip.close())
  const a = document.createElement('a')
  a.download = (draftMode ? 'Pocalume-draft-' : 'Pocalume-') + new Date().toISOString().slice(0, 10) + '.zip'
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
    if (schema !== 1 && schema !== 2 && schema !== 'draft-1') throw Error('備份版本不相容')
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
    return { checked, images, draft: schema === 'draft-1' }
  } finally {
    await zip.close()
  }
}
