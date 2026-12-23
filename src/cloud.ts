import type { SupabaseClient, User } from '@supabase/supabase-js'
import { blank, uid, type Library } from './model'
import { photos, type Media } from './storage'
import { validate } from './validation'
import { ThumbnailCache } from './thumbnails'

const table = 'pocalume_libraries'
const parts = ['thumb', 'full', 'original'] as const
const conflict = '其他裝置已更新圖鑑，請重新整理後再編輯。未覆蓋雲端資料。'
export class CloudUnavailable extends Error {
  constructor(readonly status: number) {
    super('雲端圖鑑暫時無法連線，請稍後再試。')
  }
}
type Snapshot = {
  revision: number
  library: Library
  objects: Record<string, string>
}

// Metadata and photo references advance together. New files have unique paths
// so a failed import or a stale device cannot overwrite the current photos.
export class CloudLibrary {
  private current?: Snapshot
  private readonly downloads = new Map<string, Promise<Blob>>()
  private readonly thumbs = new Map<string, Blob>()
  private thumbBytes = 0
  private readonly cache: ThumbnailCache
  private readonly bucket
  cleanupFailed = false

  constructor(
    private client: SupabaseClient,
    readonly user: User,
  ) {
    this.bucket = client.storage.from('pocalume')
    this.cache = new ThumbnailCache(user.id)
  }
  get revision() {
    return this.current?.revision ?? 0
  }
  private paths(id: string) {
    return parts.map((part) => this.user.id + '/' + id + '/' + part)
  }
  private query() {
    return this.client.from(table)
  }
  async read(): Promise<Snapshot> {
    const { data, error, status } = await this.query()
      .select('revision,library,objects')
      .eq('user_id', this.user.id)
      .maybeSingle()
    if (error && status >= 500) throw new CloudUnavailable(status)
    if (error) throw Error('讀取失敗。請檢查網路、登入狀態和 Supabase 資料表設定。')
    if (!data) return { revision: 0, library: blank(), objects: {} }
    const library = validate(data.library)
    for (const key of photos(library)) {
      if (typeof data.objects?.[key] !== 'string' || !/^[a-f0-9-]{36}$/.test(data.objects[key]))
        throw Error('雲端圖片索引不完整，請確認備份。')
    }
    return { revision: data.revision, library, objects: data.objects }
  }
  accept(snapshot: Snapshot) {
    this.current = snapshot
    setTimeout(() => void this.cache.prune(this.current?.objects), 1500)
    return snapshot.library
  }
  objectId(key: string) {
    return this.current?.objects[key]
  }
  preview(key: string) {
    return this.thumbs.get(this.user.id + '/' + this.objectId(key) + '/thumb')
  }
  private remember(path: string, data: Blob) {
    if (this.thumbs.has(path)) return
    this.thumbs.set(path, data)
    this.thumbBytes += data.size
    while (this.thumbBytes > 16 * 1024 * 1024 || this.thumbs.size > 300) {
      const oldest = this.thumbs.keys().next().value!
      this.thumbBytes -= this.thumbs.get(oldest)!.size
      this.thumbs.delete(oldest)
    }
  }
  async changed() {
    const { data, error } = await this.query().select('revision').eq('user_id', this.user.id).maybeSingle()
    if (error) throw Error('無法取得最新版本')
    return (data?.revision ?? 0) !== this.revision
  }
  async image(key: string, part: keyof Media) {
    const object = this.current?.objects[key]
    if (!object) throw Error('找不到這張圖片')
    const path = this.user.id + '/' + object + '/' + part
    const cached = this.thumbs.get(path)
    if (cached) {
      this.thumbs.delete(path)
      this.thumbs.set(path, cached)
      return cached
    }
    const active = this.downloads.get(path)
    if (active) return active
    const request = this.fetchImage(path, part).finally(() => this.downloads.delete(path))
    this.downloads.set(path, request)
    return request
  }
  private async fetchImage(path: string, part: keyof Media) {
    if (part === 'thumb') {
      const local = await this.cache.get(path)
      if (local) {
        this.remember(path, local)
        return local
      }
    }
    const { data, error } = await this.bucket.download(path)
    if (error || !data) throw Error('無法下載圖片，請確認連線。')
    if (part === 'thumb') {
      this.remember(path, data)
      void this.cache.put(path, data)
    }
    return data
  }
  private async remove(paths: string[]) {
    for (let i = 0; i < paths.length; i += 300) {
      try {
        const { error } = await this.bucket.remove(paths.slice(i, i + 300))
        if (error) this.cleanupFailed = true
      } catch {
        this.cleanupFailed = true
      }
    }
  }
  async save(
    library: Library,
    previous: Library | undefined,
    pending: Map<string, Media>,
    imported?: Map<string, Media>,
  ) {
    const base = this.current
    if (!base) throw Error('請先載入雲端圖鑑。')
    if (previous !== base.library) throw Error(conflict)
    const objects: Record<string, string> = Object.create(null)
    const staged: string[] = []
    this.cleanupFailed = false
    try {
      for (const key of photos(library)) {
        const file = imported ? imported.get(key) : pending.get(key)
        if (!file) {
          if (imported || !base.objects[key]) throw Error('缺少圖片，請重新上傳。')
          objects[key] = base.objects[key]
          continue
        }
        const id = uid()
        objects[key] = id
        const paths = this.paths(id)
        staged.push(...paths)
        const uploads = await Promise.allSettled(
          parts.map((part, i) =>
            this.bucket.upload(paths[i], file[part], {
              contentType: file[part].type || 'application/octet-stream',
              cacheControl: '0',
              upsert: false,
            }),
          ),
        )
        if (uploads.some((result) => result.status === 'rejected' || result.value.error))
          throw Error('圖片未上傳完成，請檢查連線、檔案大小及雲端剩餘空間後重試。')
      }
    } catch (error) {
      await this.remove(staged)
      throw error
    }
    const row = { user_id: this.user.id, revision: base.revision + 1, library, objects }
    const mutation = base.revision
      ? this.query().update(row).eq('user_id', this.user.id).eq('revision', base.revision)
      : this.query().insert(row)
    const { data, error, status } = await mutation.select('revision')
    // A lost response can follow a committed transaction. Never delete its files.
    if (error && (!status || status >= 500)) throw Error('未能確認雲端是否已儲存，請恢復連線後重新整理確認。')
    if (error || !data?.length) {
      await this.remove(staged)
      if (!error || error.code === '23505') throw Error(conflict)
      throw Error('雲端拒絕寫入。請確認帳號、資料庫設定和可用容量。')
    }
    this.current = row
    for (const [key, id] of Object.entries(objects)) {
      if (base.objects[key] === id) continue
      const thumb = (imported ?? pending).get(key)?.thumb
      if (!thumb) continue
      const path = this.paths(id)[0]
      this.remember(path, thumb)
      void this.cache.put(path, thumb)
    }
    const obsolete = Object.entries(base.objects).flatMap(([key, id]) =>
      objects[key] === id ? [] : this.paths(id),
    )
    if (obsolete.length) void this.cache.prune(objects)
    await this.remove(obsolete)
  }
  async signOut() {
    await this.cache.clear()
    const { error } = await this.client.auth.signOut({ scope: 'local' })
    if (error) throw Error('登出時連線中斷，請確認登入狀態。')
  }
}
