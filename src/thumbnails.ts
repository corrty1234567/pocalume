import { openDB, type DBSchema } from 'idb'

// Separate from local libraries and backups. Keys include owner and immutable object ID.
interface Thumbnails extends DBSchema {
  images: { key: string; value: { blob: Blob; saved: number }; indexes: { saved: number } }
}
const open = () =>
  openDB<Thumbnails>('pocalume-thumbnails', 1, {
    upgrade(db) {
      db.createObjectStore('images').createIndex('saved', 'saved')
    },
  })
let connection: ReturnType<typeof open> | undefined
function database() {
  return (connection ??= open())
}

export class ThumbnailCache {
  private stopped = false
  private writes = 0
  constructor(private owner: string) {}

  async get(path: string) {
    try {
      const entry = await (await database()).get('images', path)
      if (entry?.blob instanceof Blob && entry.blob.size) return entry.blob
    } catch {
      // Storage may be disabled. Fall through to the authenticated download.
    }
  }

  async put(path: string, blob: Blob) {
    if (blob.size > 192 * 1024 || this.stopped) return
    try {
      const db = await database()
      if (this.stopped) return
      await db.put('images', { blob, saved: Date.now() }, path)
      if (++this.writes % 32 === 0) void this.prune()
    } catch {
      // A full cache must never prevent a photo from displaying or saving.
    }
  }

  async prune(objects?: Record<string, string>) {
    try {
      const db = await database()
      const valid = objects && new Set(Object.values(objects).map((id) => this.owner + '/' + id + '/thumb'))
      const tx = db.transaction('images', 'readwrite')
      const keys = await tx.store.index('saved').getAllKeys()
      let count = 0
      const remove = keys
        .reverse()
        .filter((path) => (valid && path.startsWith(this.owner + '/') && !valid.has(path)) || ++count > 1000)
      await Promise.all([...remove.map((path) => tx.store.delete(path)), tx.done])
    } catch {
      // Cache maintenance is optional.
    }
  }

  async clear() {
    this.stopped = true
    try {
      const db = await database()
      await db.delete('images', IDBKeyRange.bound(this.owner + '/', this.owner + '/\uffff'))
    } catch {
      // Sign-out must work even when local storage is unavailable.
    }
  }
}
