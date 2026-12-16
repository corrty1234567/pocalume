import type { Entity, Filters } from './model'

export const pages = {
  home: '首頁',
  cards: '小卡圖鑑',
  groups: '團體與成員',
  series: '系列圖鑑',
  owned: '我的收藏',
  wish: '心願清單',
  manage: '資料管理',
  settings: '網站設定',
}
export type Page = keyof typeof pages
const details = {
  card: { path: 'cards', page: 'cards' },
  batch: { path: 'batches', page: 'manage' },
  group: { path: 'groups', page: 'groups' },
} as const
export type DetailKind = keyof typeof details
export function detailHref(kind: DetailKind, id: string) {
  return '/' + details[kind].path + '/' + encodeURIComponent(id)
}
type Route = {
  detail?: { kind: DetailKind; id: string }
  page: Page
  filters: Filters
  q: string
  // undefined selects the index, null means the requested series is missing.
  seriesId?: string | null
}

function slug(name: string, fallback: string) {
  const text = name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '')
  return encodeURIComponent(text || fallback)
}

export function makeRoutes(entities: Entity[]) {
  const groups = new Map(entities.filter((e) => e.kind === 'group').map((e) => [e.id, slug(e.name, 'group')]))
  const paths = new Map<string, string>()
  const ids = new Map<string, string>()
  // Use creation order, independent of the ordering selected in the gallery.
  for (const e of entities) {
    if (e.kind !== 'series') continue
    const base = '/series/' + groups.get(e.group) + '/' + slug(e.name, 'series')
    const unique = base + '~' + encodeURIComponent(e.id)
    const path = ids.has(base) ? unique : base
    paths.set(e.id, path)
    ids.set(path, e.id)
    // Keep a suffixed bookmark usable if an earlier namesake was deleted.
    ids.set(unique, e.id)
  }
  function href(page: Page, filters: Filters = {}, q = '') {
    if (page === 'series') return paths.get(filters.series || '') || '/series'
    const params = new URLSearchParams()
    for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v)
    if (q) params.set('q', q)
    return '/#' + page + (params.size ? '?' + params : '')
  }
  function read(url: Pick<Location, 'pathname' | 'hash'>): Route {
    const path = url.pathname.replace(/\/+$/, '')
    const [, section, key] = path.split('/')
    const kind = (Object.keys(details) as DetailKind[]).find((k) => details[k].path === section)
    if (kind && key) {
      let id = ''
      try {
        if (path === '/' + section + '/' + key) id = decodeURIComponent(key)
      } catch {
        /* Show missing item */
      }
      return { page: details[kind].page, detail: { kind, id }, filters: {}, q: '' }
    }
    if (/^\/series(?:\/|$)/i.test(path)) {
      const list: Route = { page: 'series', filters: {}, q: '' }
      if (/^\/series$/i.test(path)) return list
      try {
        const key = path
          .split('/')
          .map((part) => encodeURIComponent(decodeURIComponent(part).toLowerCase()))
          .join('/')
        return { ...list, seriesId: ids.get(key) ?? null }
      } catch {
        return { ...list, seriesId: null }
      }
    }
    const [name, qs] = url.hash.slice(1).split('?')
    const params = new URLSearchParams(qs)
    const q = params.get('q') || ''
    params.delete('q')
    return {
      page: (Object.hasOwn(pages, name) ? name : 'home') as Page,
      filters: Object.fromEntries(params) as Filters,
      q,
    }
  }
  return { href, read }
}
