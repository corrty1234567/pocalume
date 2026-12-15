export const kinds = {
  group: '團體',
  member: '成員',
  series: '系列',
  channel: '通路',
  type: '卡類',
  batch: '批次',
}
export type Kind = keyof typeof kinds
export const categories = ['專輯', '演唱會', '年曆', '會員禮', '快閃店', '代言／聯名', '雜誌', '寫真／回憶錄']
export const statuses = ['已收藏', '未收藏', '收集中', '心願清單'] as const
export type Status = (typeof statuses)[number]
export const fieldTypes = {
  text: '簡短文字',
  long: '長文字',
  number: '數字',
  date: '日期',
  single: '單選',
  multi: '多選',
}
export type Field = {
  id: string
  name: string
  help: string
  type: keyof typeof fieldTypes
  required: boolean
  options: string[]
  initial: string
  visible: boolean
  inTitle: boolean
}
export type Transform = {
  zoom: number
  angle: number
  x: number
  y: number
  flipX: boolean
  flipY: boolean
  ratio: number
}
export type Photo = { key: string; crop?: Transform }
export type Entity = {
  id: string
  kind: Kind
  name: string
  order: number
  aliases: string[]
  short: string
  group: string
  series: string
  channel: string
  type: string
  category: string
  date: string
  notes: string
  image?: Photo
  fields: Field[]
}
export type Card = {
  id: string
  batch: string
  front?: Photo
  needsFront?: boolean
  back?: Photo
  members: string[]
  all: boolean
  names: string[]
  main: string
  values: Record<string, string>
  notes: string
  created: number
  order: number
}
export type Collection = { status: Status; qty: number; date: string; price: string; notes: string }
export type Settings = {
  dark: boolean
  nickname: string
  density: number
  pure: boolean
  avatar?: Photo
  pins: string[]
}
export type Library = {
  entities: Entity[]
  cards: Card[]
  records: Record<string, Collection>
  settings: Settings
}
export function uid() {
  return crypto.randomUUID() as string
}
export const emptyRecord = (): Collection => ({ status: '未收藏', qty: 0, date: '', price: '', notes: '' })
export const emptyEntity = (kind: Kind): Entity => ({
  id: uid(),
  kind,
  name: '',
  order: 0,
  aliases: [],
  short: '',
  group: '',
  series: '',
  channel: '',
  type: '',
  category: '',
  date: '',
  notes: '',
  fields: [],
})
export const emptyCard = (): Card => ({
  id: uid(),
  batch: '',
  members: [],
  all: false,
  names: [],
  main: '',
  values: {},
  notes: '',
  created: Date.now(),
  order: 0,
})
export const blank = (): Library => ({
  entities: [],
  cards: [],
  records: {},
  settings: { dark: false, nickname: '收藏家', density: 0, pure: false, pins: [] },
})
export function withStatus(r: Collection, status: Status): Collection {
  return { ...r, status, qty: status === '已收藏' ? Math.max(r.qty, 1) : 0 }
}
export function splitList(s: string) {
  return [
    ...new Set(
      s
        .split(/[,，、\n]/)
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ]
}
export const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s/g, '')
export const contains = (s: string, q: string) =>
  q
    .trim()
    .split(/\s+/)
    .every((t) => normalize(s).includes(normalize(t)))
export function move<T>(items: T[], i: number, by: number) {
  const a = [...items]
  if (i >= 0 && i + by >= 0 && i + by < a.length) a.splice(i + by, 0, ...a.splice(i, 1))
  return a
}
const collator = new Intl.Collator('zh-Hant', { numeric: true, sensitivity: 'base' })
export const compare = collator.compare
export const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order
const part = (s?: string) => (s?.trim() === '不適用' ? '' : s?.trim() || '')
export function display(value: string | undefined) {
  return value?.replace(/\n/g, '、') || ''
}
const join = (...a: (string | undefined)[]) => a.map(part).filter(Boolean).join(' ').replace(/\s+/g, ' ')
export function makeIndex(entities: Entity[]) {
  const map = new Map(entities.map((e) => [e.id, e]))
  const get = (id?: string) => (id ? map.get(id) : undefined)
  const name = (id?: string) => get(id)?.name || ''
  const lists = Object.fromEntries(
    Object.keys(kinds).map((k) => [k, entities.filter((e) => e.kind === k).sort(byOrder)]),
  ) as Record<Kind, Entity[]>
  const list = (k: Kind) => lists[k]
  const channel = (b?: Entity) => get(b?.channel)?.short || name(b?.channel)
  function batchName(b?: Entity) {
    return b ? join(name(b.series), part(channel(b)) + part(b.name), name(b.type)) : ''
  }
  const label = (e: Entity) => (e.kind === 'batch' ? name(e.group) + '｜' + batchName(e) : e.name)
  const fields = (b?: Entity) => get(b?.type)?.fields || []
  const title = (c: Card, b = get(c.batch)) =>
    join(
      batchName(b),
      ...fields(b)
        .filter((f) => f.inTitle)
        .map((f) => display(c.values[f.id])),
      c.main || c.names[0],
    )
  function people(c: Card) {
    return c.all ? '全團' : c.members.map(name).join('、')
  }
  const terms = (e?: Entity) => (e ? [label(e), e.name, e.short, ...e.aliases].join(' ') : '')
  const batchTerms = (b: Entity) =>
    [b, b.group, b.series, b.type, b.channel].map((x) => terms(typeof x === 'string' ? get(x) : x)).join(' ')
  function search(c: Card) {
    const b = get(c.batch)!
    return normalize(
      [
        title(c),
        ...c.names,
        batchTerms(b),
        people(c),
        ...c.members.map((m) => terms(get(m))),
        ...fields(b).flatMap((f) => [f.name, c.values[f.id]]),
        c.notes,
      ].join(' '),
    )
  }
  return { get, name, list, channel, batchName, label, fields, title, people, terms, batchTerms, search }
}
export type Index = ReturnType<typeof makeIndex>
export type Filters = Partial<
  Record<'group' | 'member' | 'series' | 'channel' | 'type' | 'batch' | 'category' | 'status', string>
>
export function matchesBatch(idx: Index, b: Entity, f: Filters) {
  return (
    (!f.group || b.group === f.group) &&
    (!f.series || b.series === f.series) &&
    (!f.type || b.type === f.type) &&
    (!f.channel || (b.channel || '-') === f.channel) &&
    (!f.category || idx.get(b.series)?.category === f.category)
  )
}
export function matches(idx: Index, c: Card, f: Filters, status: Status) {
  return (
    (!f.status || status === f.status) &&
    (!f.batch || c.batch === f.batch) &&
    (!f.member || c.members.includes(f.member)) &&
    matchesBatch(idx, idx.get(c.batch)!, f)
  )
}
export function stats(cards: Card[], records: Library['records']) {
  let owned = 0,
    collecting = 0,
    wish = 0,
    qty = 0
  for (const c of cards) {
    const r = records[c.id]
    if (r?.status === '已收藏') owned++
    if (r?.status === '收集中') collecting++
    if (r?.status === '心願清單') wish++
    qty += r?.qty || 0
  }
  return {
    total: cards.length,
    owned,
    collecting,
    wish,
    qty,
    percent: cards.length ? Math.round((100 * owned) / cards.length) : 0,
  }
}
export function sameBatch(a: Entity, b: Entity) {
  return (
    a.id !== b.id &&
    a.group === b.group &&
    a.series === b.series &&
    a.channel === b.channel &&
    a.type === b.type &&
    normalize(a.name) === normalize(b.name)
  )
}
export function signature(c: Card, idx: Index) {
  return JSON.stringify([
    c.batch,
    c.all ? 'all' : [...c.members].sort(),
    normalize(idx.title(c)),
    idx.fields(idx.get(c.batch)).map((f) => c.values[f.id] || ''),
  ])
}
export function fieldError(f: Field, v = '') {
  if (!v.trim()) return f.required ? '請填寫「' + f.name + '」' : ''
  if (
    (f.type === 'number' && !Number.isFinite(Number(v))) ||
    (f.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v)))) ||
    (f.type === 'single' && !f.options.includes(v)) ||
    (f.type === 'multi' && v.split('\n').some((s) => !f.options.includes(s)))
  )
    return '請檢查「' + f.name + '」的格式或選項'
  return ''
}
export function cardError(c: Card, idx: Index, allowMissingFront = false) {
  const b = idx.get(c.batch)
  if (b?.kind !== 'batch') return '請選擇批次'
  if (!c.front?.key && !allowMissingFront) return '請上傳正面圖片'
  if (!c.all && !c.members.length) return '請選擇成員或全團'
  if (c.members.some((id) => idx.get(id)?.kind !== 'member' || idx.get(id)?.group !== b.group))
    return '小卡成員與團體不符，請先處理原有成員關聯'
  for (const f of idx.fields(b)) {
    const error = fieldError(f, c.values[f.id])
    if (error) return error
  }
  return ''
}
export function defaults(c: Card, b: Entity, idx: Index): Card {
  return {
    ...c,
    batch: b.id,
    values: Object.fromEntries(idx.fields(b).map((f) => [f.id, c.values[f.id] ?? f.initial])),
  }
}
export function entityError(e: Entity, idx: Index) {
  if (!e.name.trim()) return '請填寫名稱'
  if (['batch', 'series', 'member'].includes(e.kind) && idx.get(e.group)?.kind !== 'group')
    return '請選擇所屬團體'
  if (e.kind === 'series' && !categories.includes(e.category)) return '請選擇系列分類'
  if (e.kind === 'batch') {
    if (idx.get(e.series)?.kind !== 'series' || idx.get(e.series)?.group !== e.group)
      return '請選擇相同團體的系列'
    if (idx.get(e.type)?.kind !== 'type') return '請選擇卡類'
    if (e.channel && idx.get(e.channel)?.kind !== 'channel') return '請檢查所屬通路'
  }
  for (const f of e.fields) {
    if (!f.name.trim() || !Object.hasOwn(fieldTypes, f.type)) return '請確認自訂欄位名稱與類型'
    if (['multi', 'single'].includes(f.type) && !f.options.length) return '請新增欄位選項'
    if (f.initial && fieldError(f, f.initial)) return '請檢查「' + f.name + '」的預設值'
  }
  return ''
}
// Recheck the whole relationship graph before changing any linked definition.
export function reconcile(lib: Library): Library {
  const idx = makeIndex(lib.entities)
  for (const e of lib.entities) {
    const error = entityError(e, idx)
    if (error) throw Error(e.name + '｜' + error)
  }
  const cards = lib.cards.map((c) => {
    const b = idx.get(c.batch)
    const next = b ? defaults(c, b, idx) : c
    const error = cardError(next, idx, next.needsFront === true)
    if (error) throw Error('相關小卡無法更新。' + error + '。請先編輯小卡或設定有效的欄位預設值。')
    return JSON.stringify(next.values) === JSON.stringify(c.values) ? c : next
  })
  return { ...lib, cards }
}
export function impact(lib: Library, e: Entity) {
  const deps = lib.entities.filter((x) => [x.group, x.type, x.channel, x.series].includes(e.id))
  const batches = new Set(deps.filter((x) => x.kind === 'batch').map((x) => x.id))
  if (e.kind === 'batch') batches.add(e.id)
  const cards = lib.cards.filter((c) => batches.has(c.batch) || c.members.includes(e.id))
  cards.forEach((c) => batches.add(c.batch))
  return { deps, batches: batches.size, cards: cards.length, used: !!(deps.length || cards.length) }
}
export function replaceEntity(lib: Library, e: Entity, to: string): Library {
  const ref = (id: string) => (id === e.id ? to : id)
  const entities = lib.entities
    .filter((x) => x.id !== e.id)
    .map((x) => ({
      ...x,
      group: ref(x.group),
      series: ref(x.series),
      channel: ref(x.channel),
      type: ref(x.type),
    }))
  const cards = lib.cards.map((c) => ({
    ...c,
    batch: ref(c.batch),
    members: [...new Set(c.members.map(ref))],
  }))
  const pins = [...new Set(lib.settings.pins.map(ref).filter(Boolean))]
  return reconcile({ ...lib, entities, cards, settings: { ...lib.settings, pins } })
}
