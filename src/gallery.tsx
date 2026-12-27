import { useMemo, useState, useRef, useEffect } from 'react'
import {
  ArrowDownUp,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  CheckCheck,
  ChevronRight,
  CircleDashed,
  Clock3,
  Copy,
  Download,
  Grip,
  Grid2X2,
  Grid3X3,
  Heart,
  History,
  Image,
  LayoutGrid,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react'
import {
  byOrder,
  compare,
  display,
  emptyRecord,
  kinds,
  matches,
  move,
  moveGroup,
  orderCards,
  savedOrder,
  normalize,
  stats,
  statuses,
  type Card,
  type Filters,
  type Status,
} from './model'
import { ImageField } from './images'
import { SheetDialog } from './SheetDialog'
import { removeSheetCaptions } from './sheetPresets'
import { DetailLink, Confirm, Empty, IconBtn, Modal, Pick, Picture, SeriesLink, pages, useApp } from './ui'
import { BulkForm, CardForm, FilterFields, RecordForm } from './forms'

const icons = { 已收藏: Check, 心願清單: Heart, 收集中: Clock3, 未收藏: CircleDashed }
export function StatusIcon({ status }: { status: Status }) {
  const Icon = icons[status]
  return (
    <span className="status" data-s={status}>
      <Icon
        fill={status === '心願清單' ? 'currentColor' : 'none'}
        strokeWidth={status === '已收藏' ? 3.4 : 2.4}
      />
    </span>
  )
}
function useDelete() {
  const { data, save, show } = useApp()
  return (cards: Card[], after: () => void) =>
    show(
      <Confirm
        danger
        title="刪除小卡"
        ok="確認刪除"
        action={async () => {
          const keys = new Set(cards.map((c) => c.id))
          const records = { ...data.records }
          for (const id of keys) delete records[id]
          const unaffected = (order: string[]) => !order.some((id) => keys.has(id))
          if (
            await save(
              {
                ...data,
                records,
                cards: data.cards.filter((c) => !keys.has(c.id)),
                sheetPresets: removeSheetCaptions(data.sheetPresets, keys),
                cardOrders: data.cardOrders?.filter(unaffected),
                extendedOrders: data.extendedOrders?.filter(unaffected),
              },
              '小卡已刪除',
            )
          )
            after()
        }}
      >
        確定要刪除 {cards.length} 張小卡、相關圖片和收藏紀錄嗎？此操作無法復原。
      </Confirm>,
    )
}
export function CardTile({
  card: c,
  select,
  selected,
  rank,
  landing,
}: {
  card: Card
  select?: () => void
  selected?: boolean
  rank?: number
  landing?: boolean
}) {
  const { idx, data, show } = useApp()
  const title = idx.title(c)
  const status = data.records[c.id]?.status || '未收藏'
  const link = (className: string, children: React.ReactNode) => {
    const props = {
      className,
      children,
      title,
      'aria-label': className === 'open-card' ? name + ' ' + title : title,
    }
    return select ? (
      <button
        {...props}
        onClick={(e) => {
          if (!rank || className !== 'open-card' || e.detail === 0) select()
        }}
      />
    ) : (
      <DetailLink {...props} kind="card" id={c.id} />
    )
  }
  const name = idx.people(c)
  return (
    <article
      data-rank={rank ? rank - 1 : undefined}
      className={'tile ' + (landing ? 'drop-target' : selected ? 'selected' : '')}
    >
      <div className="face">
        {link('open-card', <Picture defer photo={c.front} alt={name} />)}
        {rank ? (
          <span className="rank">{landing ? '第 ' + rank + ' 張' : rank}</span>
        ) : select ? (
          <button
            className={'tick ' + (selected ? 'on' : '')}
            onClick={select}
            aria-label={selected ? '取消選取' : '選取小卡'}
          >
            {selected && <Check />}
          </button>
        ) : (
          !data.settings.pure && (
            <button
              title={status + ' · 修改收藏紀錄'}
              aria-label={name + ' ' + status}
              className="quick-status"
              onClick={() => show(<RecordForm card={c} />)}
            >
              <StatusIcon status={status} />
            </button>
          )
        )}
      </div>
      {!data.settings.pure &&
        link(
          'caption',
          <>
            <small>{name}</small>
            <strong>{title}</strong>
          </>,
        )}
    </article>
  )
}
export function CardDetail({ id }: { id: string }) {
  const { data, idx, show, go, save } = useApp()
  const remove = useDelete()
  const [back, flip] = useState(false)
  const c = data.cards.find((x) => x.id === id)
  const home = (
    <button className="link" onClick={() => go('cards')}>
      <ArrowLeft />
      返回小卡圖鑑
    </button>
  )
  if (!c) return <Empty text="圖鑑裡找不到此小卡">{home}</Empty>
  const b = idx.links(c)
  const batch = idx.get(c.batch)
  const r = data.records[id] || emptyRecord()
  const photo = back && c.back ? c.back : c.front
  const fields = [
    ['團體', idx.name(b.group), 'group'],
    ['成員', idx.people(c)],
    ['系列', idx.name(b.series), 'series'],
    ['通路', idx.name(b.channel)],
    ['卡類', idx.name(b.type)],
    ...idx
      .fields(b)
      .filter((f) => f.visible)
      .map((f) => [f.name, f.type === 'multi' ? display(c.values[f.id]) : c.values[f.id]]),
    ['主要卡名', c.main],
    ['其他卡名', c.names.filter((n) => n !== c.main).join('、')],
    ['小卡備註', c.notes],
  ]
  return (
    <div className="stack page">
      <div className="section wrap">
        {home}
        <div className="row tight">
          <IconBtn title="刪除小卡" className="red" onClick={() => remove([c], () => go('cards'))}>
            <Trash2 />
          </IconBtn>
          <div className="spacer" />
          <button className="btn" onClick={() => show(<CardForm initial={c} copy />)}>
            <Copy />
            複製
          </button>
          <button className="btn primary" onClick={() => show(<CardForm initial={c} />)}>
            <Pencil />
            編輯小卡
          </button>
        </div>
      </div>
      <div className="panel card-form detail">
        <div className="stack photo-column">
          <div className={c.back ? 'single-face' : 'cols'}>
            <div className="stack snug">
              <span>{back && c.back ? '背面' : '正面'}</span>
              {!photo ? (
                <button className="btn soft" onClick={() => show(<CardForm initial={c} />)}>
                  補上正面圖片
                </button>
              ) : (
                <button
                  className="lightbox"
                  aria-label="放大圖片"
                  onClick={() =>
                    show(
                      <Modal title="放大圖片" wide>
                        <Picture full photo={photo} className="enlarge" />
                      </Modal>,
                    )
                  }
                >
                  <Picture full photo={photo} key={photo?.key} alt={idx.people(c)} />
                  <ZoomIn />
                </button>
              )}
            </div>
            {!c.back && (
              <ImageField
                card
                label="背面"
                onChange={async (back) =>
                  !!back &&
                  save(
                    { ...data, cards: data.cards.map((x) => (x.id === id ? { ...x, back } : x)) },
                    '已上傳卡背',
                  )
                }
              />
            )}
          </div>
          {c.back && (
            <button className="btn" onClick={() => flip(!back)}>
              <ArrowLeftRight />
              {back ? '查看正面' : '查看背面'}
            </button>
          )}
        </div>
        <div className="stack">
          <h1>{idx.title(c)}</h1>
          <div className="panel stack">
            <button className="row" onClick={() => show(<RecordForm card={c} />)}>
              <StatusIcon status={r.status} />
              <strong>{r.status}</strong>
              <span>持有 {r.qty} 張</span>
              <div className="spacer" />
              <Pencil size={16} />
            </button>
            {(r.date || r.price || r.notes) && (
              <small>{[r.date, r.price && '入手價格 ' + r.price, r.notes].filter(Boolean).join(' · ')}</small>
            )}
          </div>
          <dl>
            {fields
              .filter(([, v]) => v)
              .map(([k, v, link], i) => (
                <div key={i}>
                  <dt>{k}</dt>
                  <dd>
                    {link === 'group' ? (
                      <DetailLink className="link" kind="group" id={b.group}>
                        {v}
                        <ChevronRight />
                      </DetailLink>
                    ) : link === 'series' ? (
                      <SeriesLink id={b.series} className="link">
                        {v}
                        <ChevronRight />
                      </SeriesLink>
                    ) : (
                      v
                    )}
                  </dd>
                </div>
              ))}
          </dl>
          {batch && (
            <DetailLink className="batch-link" kind="batch" id={c.batch}>
              <span>
                同批次小卡<b>{idx.label(batch)}</b>
              </span>
              <ChevronRight />
            </DetailLink>
          )}
        </div>
      </div>
    </div>
  )
}

type BulkSelection = { ids: Set<string>; toggle: (id: string) => void; finish: () => void }

// Split the space between cells at the midpoint, including the gap between rows.
function landingIndex(grid: HTMLElement, x: number, y: number) {
  const hit = document.elementFromPoint(x, y)
  if (!grid.contains(hit)) return
  const tile = hit?.closest<HTMLElement>('[data-rank]')
  if (tile) return Number(tile.dataset.rank)
  const first = grid.firstElementChild?.getBoundingClientRect()
  if (!first) return
  const style = getComputedStyle(grid)
  const dx = parseFloat(style.columnGap)
  const dy = parseFloat(style.rowGap)
  const columns = Math.round((grid.clientWidth + dx) / (first.width + dx))
  const col = Math.floor((x - first.left + dx / 2) / (first.width + dx))
  const row = Math.floor((y - first.top + dy / 2) / (first.height + dy))
  return Math.min(row * columns + col, grid.childElementCount - 1)
}

export function CardGrid({
  cards,
  previous,
  scope,
  bulk,
  onSaved,
}: {
  cards: Card[]
  previous?: { count: number; ids: string[] }
  scope?: string
  bulk?: BulkSelection
  onSaved?: () => void
}) {
  const { data, save, busy, show, toast } = useApp()
  const [reverse, flip] = useState(false)
  const [draft, setDraft] = useState<string[] | null>(null)
  const [picked, pick] = useState<number | null>(null)
  const [multi, setMulti] = useState<Set<string> | null>(null)
  const [position, setPosition] = useState('')
  const [previousScope, setScope] = useState(scope)
  if (previousScope !== scope) {
    setScope(scope)
    flip(false)
    setDraft(null)
  }
  const [preview, setPreview] = useState<{ from: number; to: number } | null>(null)
  const drag = useRef<{
    pointer: number
    from: number
    x: number
    y: number
    target?: number
    moved: boolean
  } | null>(null)
  const list = useMemo(() => {
    if (!draft || bulk) return reverse ? [...cards].reverse() : cards
    const byId = new Map(cards.map((c) => [c.id, c]))
    if (cards.length !== draft.length || draft.some((id) => !byId.has(id))) return cards
    return draft.map((id) => byId.get(id)!)
  }, [cards, draft, reverse, bulk])
  const editing = !!draft && list !== cards && !bulk
  const lastStart = list.length - (multi?.size || 1)
  const displayCards =
    editing && preview
      ? multi?.size
        ? moveGroup(list, multi, preview.to, (c) => c.id)
        : move(list, preview.from, preview.to - preview.from)
      : list
  useEffect(() => {
    if (!editing) {
      clearDrag()
      setDraft(null)
      setMulti(null)
      pick(null)
      setPosition('')
    }
  }, [editing])
  function place(from: number, to: number) {
    if (busy || !draft || to < 0 || to >= cards.length) return
    if (multi?.size) {
      setDraft(moveGroup(draft, multi, to, (id) => id))
      setMulti(new Set())
    } else setDraft(move(draft, from, to - from))
    pick(null)
    setPosition('')
  }
  function tap(i: number) {
    if (multi) {
      const next = new Set(multi)
      const id = list[i].id
      if (next.has(id)) next.delete(id)
      else next.add(id)
      setMulti(next)
      setPosition('')
      return
    }
    if (picked === null || picked === i) {
      pick(picked === i ? null : i)
      setPosition('')
    } else place(picked, i)
  }
  function toggleMulti() {
    const selected = bulk
      ? new Set(list.filter((c) => bulk.ids.has(c.id)).map((c) => c.id))
      : new Set<string>()
    bulk?.finish()
    if (!draft) setDraft(list.map((c) => c.id))
    setMulti(multi ? null : selected)
    pick(null)
    setPosition('')
  }
  function clearDrag() {
    drag.current = null
    setPreview(null)
  }
  useEffect(() => {
    if (!editing) return
    function cancel(e: KeyboardEvent) {
      if (e.key === 'Escape') clearDrag()
    }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [editing])
  function pointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId || (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5))
      return
    d.moved = true
    if (multi?.size && !multi.has(list[d.from].id)) return
    const hit = landingIndex(e.currentTarget, e.clientX, e.clientY)
    const target = hit === undefined ? undefined : Math.min(hit, lastStart)
    if (target !== d.target) {
      d.target = target
      setPreview(target === undefined ? null : { from: d.from, to: target })
    }
  }
  async function commit() {
    if (!editing && !reverse) return
    if (await save(orderCards(data, list), '已儲存這組小卡的順序')) {
      setDraft(null)
      flip(false)
      onSaved?.()
    }
  }
  const exportButton = (
    <button
      className="btn soft export-sheet"
      disabled={busy}
      onClick={() => show(<SheetDialog cards={bulk ? list.filter((c) => bulk.ids.has(c.id)) : list} />)}
    >
      <Download />
      {bulk ? '製作所選圖鑑' : '製作圖鑑'}
    </button>
  )
  return (
    <>
      {bulk && list.some((c) => bulk.ids.has(c.id)) && (
        <div className="row wrap order-tools">
          {cards.length > 1 && (
            <button className="btn soft" disabled={busy} onClick={toggleMulti}>
              <Grip />
              批量移動
            </button>
          )}
          {exportButton}
        </div>
      )}
      {!bulk && cards.length === 1 && <div className="row order-tools">{exportButton}</div>}
      {!bulk && cards.length > 1 && (
        <div className={'row wrap order-tools' + (editing ? ' panel selectbar' : '')}>
          <button
            className={'btn' + (reverse && !editing ? ' soft' : '')}
            disabled={busy}
            onClick={() => {
              if (draft) {
                setDraft([...draft].reverse())
                pick(null)
                setPosition('')
              } else flip(!reverse)
            }}
          >
            <ArrowDownUp />
            一鍵翻轉
          </button>
          <button
            className={'btn' + (multi ? ' soft' : '')}
            aria-pressed={!!multi}
            disabled={busy}
            onClick={toggleMulti}
          >
            <Grip />
            批量移動
          </button>
          {reverse && !editing && (
            <button className="btn soft" disabled={busy} onClick={commit}>
              儲存順序
            </button>
          )}
          {editing ? (
            <>
              <button className="btn" disabled={busy} onClick={() => setDraft(null)}>
                取消
              </button>
              <button className="btn primary" disabled={busy} onClick={commit}>
                <Check />
                儲存順序
              </button>
              {multi ? (
                <div className="multi-tools stack snug">
                  <div className="row wrap tight">
                    <strong>已選 {multi.size} 張</strong>
                    {multi.size > 0 && (
                      <button
                        className="link"
                        disabled={busy}
                        onClick={() => {
                          setMulti(new Set())
                          setPosition('')
                        }}
                      >
                        清除選取
                      </button>
                    )}
                    <small role="status">
                      {preview && multi.size
                        ? '移到第 ' + (preview.to + 1) + ' 至 ' + (preview.to + multi.size) + ' 張'
                        : '點選多張，再拖曳任一已選卡面。'}
                    </small>
                  </div>
                  {multi.size > 0 && (
                    <form
                      className="row wrap tight"
                      onSubmit={(e) => {
                        e.preventDefault()
                        place(0, Number(position) - 1)
                      }}
                    >
                      <label>
                        從第{' '}
                        <input
                          type="number"
                          aria-label="起始位置"
                          min={1}
                          max={lastStart + 1}
                          required
                          value={position}
                          onChange={(e) => setPosition(e.target.value)}
                        />{' '}
                        張起
                      </label>
                      <button className="btn soft" disabled={busy}>
                        移動
                      </button>
                      <button type="button" className="btn" disabled={busy} onClick={() => place(0, 0)}>
                        置頂
                      </button>
                      <button
                        type="button"
                        className="btn"
                        disabled={busy}
                        onClick={() => place(0, lastStart)}
                      >
                        置底
                      </button>
                    </form>
                  )}
                </div>
              ) : picked === null ? (
                <small role="status">
                  {preview
                    ? '第 ' + (preview.from + 1) + ' 張 → 第 ' + (preview.to + 1) + ' 張，放開即可移動'
                    : '拖曳卡面，或依序點選小卡和目標位置。'}
                </small>
              ) : (
                <form
                  className="row tight"
                  onSubmit={(e) => {
                    e.preventDefault()
                    place(picked, Number(position) - 1)
                  }}
                >
                  <label>
                    第 {picked + 1} 張移到{' '}
                    <input
                      type="number"
                      aria-label="目標位置"
                      min={1}
                      max={list.length}
                      required
                      value={position}
                      onChange={(e) => setPosition(e.target.value)}
                    />{' '}
                    / {list.length}
                  </label>
                  <button className="btn soft" disabled={busy}>
                    移動
                  </button>
                </form>
              )}
            </>
          ) : (
            <button className="btn" disabled={busy} onClick={() => setDraft(list.map((c) => c.id))}>
              <Grip />
              自由排序
            </button>
          )}
          {!editing && !reverse && previous && (
            <button
              className="btn soft"
              disabled={busy}
              onClick={() => {
                setDraft(previous.ids)
                toast('已預覽舊排序，請確認卡片位置後再按「儲存順序」。')
              }}
            >
              <History />
              預覽舊排序（{previous.count} 張）
            </button>
          )}
          {!editing && exportButton}
        </div>
      )}
      <div
        className={'cards density-' + data.settings.density + (editing ? ' arranging' : '')}
        onPointerDown={
          editing
            ? (e) => {
                if (!e.isPrimary || e.button !== 0 || busy) return
                const face = (e.target as Element).closest<HTMLElement>('.open-card')
                if (!face) return
                // Tiles move during preview. Keep capture on their stable parent.
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = {
                  pointer: e.pointerId,
                  from: Number(face.closest<HTMLElement>('[data-rank]')!.dataset.rank),
                  x: e.clientX,
                  y: e.clientY,
                  moved: false,
                }
              }
            : undefined
        }
        onPointerMove={editing ? pointerMove : undefined}
        onPointerCancel={(e) => {
          if (e.pointerId === drag.current?.pointer) clearDrag()
        }}
        onLostPointerCapture={(e) => {
          if (e.pointerId === drag.current?.pointer) clearDrag()
        }}
        onPointerUp={
          editing
            ? (e) => {
                const d = drag.current
                if (!d || d.pointer !== e.pointerId) return
                pointerMove(e)
                if (d.moved && d.target !== undefined) place(d.from, d.target)
                else if (!d.moved) tap(d.from)
                clearDrag()
              }
            : undefined
        }
      >
        {displayCards.map((card, i) => (
          <CardTile
            key={card.id}
            card={card}
            selected={
              editing ? !preview && (multi ? multi.has(card.id) : picked === i) : bulk?.ids.has(card.id)
            }
            landing={editing && !!preview && i >= preview.to && i < preview.to + (multi?.size || 1)}
            rank={editing ? i + 1 : undefined}
            select={editing ? () => tap(i) : bulk ? () => bulk.toggle(card.id) : undefined}
          />
        ))}
      </div>
    </>
  )
}

const sorts = ['最新新增', '最早新增', '發行日期', '團體', '成員', '系列', '批次', '自訂順序']
export function Gallery({ page, init, q }: { page: 'cards' | 'owned' | 'wish'; init: Filters; q: string }) {
  const { idx, data, settings, show, go } = useApp()
  const remove = useDelete()
  const [f, set] = useState<Filters>(init)
  const [expanded, expand] = useState(false)
  const [choice, sortBy] = useState<{ scope: string; sort: string }>()
  const [selection, select] = useState<Set<string> | null>(null)
  const scope = page === 'owned' ? '已收藏' : page === 'wish' ? '心願清單' : f.status
  const s = data.settings
  const searchCache = useMemo(() => new WeakMap<Card, string>(), [idx])
  const all = useMemo(() => {
    const words = q.trim().split(/\s+/).map(normalize).filter(Boolean)
    if (!words.length) return data.cards
    return data.cards.filter((c) => {
      if (!searchCache.has(c)) searchCache.set(c, idx.search(c))
      const text = searchCache.get(c)!
      return words.every((w) => text.includes(w))
    })
  }, [data.cards, idx, q, searchCache])
  const base = useMemo(() => {
    const filters = { ...f, status: '' }
    return Object.values(filters).some(Boolean) ? all.filter((c) => matches(idx, c, filters, '未收藏')) : all
  }, [idx, all, f])
  const visible = useMemo(
    () => base.filter((c) => !scope || (data.records[c.id]?.status || '未收藏') === scope),
    [base, scope, data.records],
  )
  const saved = useMemo(() => savedOrder(data, visible), [data, visible])
  const sortScope = JSON.stringify([page, f, q])
  const sort =
    choice?.scope === sortScope ? choice.sort : saved || data.settings.customOrder ? '自訂順序' : sorts[0]
  const filtered = useMemo(() => {
    const out = [...visible]
    if (sort === '最新新增') return out.sort((x, y) => y.created - x.created)
    if (sort === '最早新增') return out.sort((x, y) => x.created - y.created)
    if (sort === '自訂順序') return saved ?? out.sort(byOrder)
    if (sort === '批次') {
      const ranks = new Map(idx.menu('batch').map((e, i) => [e.id, i]))
      return out.sort((x, y) => (ranks.get(x.batch) ?? Infinity) - (ranks.get(y.batch) ?? Infinity))
    }
    const keyed = out.map((c) => {
      const a = idx.links(c)
      let key = ''
      switch (sort) {
        case '發行日期':
          key = idx.get(a.series)?.date || ''
          break
        case '團體':
          key = idx.name(a.group)
          break
        case '成員':
          key = idx.people(c)
          break
        case '系列':
          key = idx.name(a.series)
          break
      }
      return { c, key }
    })
    const direction = sort === '發行日期' ? -1 : 1
    return keyed.sort((a, b) => direction * compare(a.key, b.key)).map((item) => item.c)
  }, [visible, saved, sort, idx])
  const chosen = selection ? filtered.filter((c) => selection.has(c.id)) : []
  const summary = useMemo(() => stats(base, data.records), [base, data.records])
  const change = (f: Filters) => {
    set(f)
    select(null)
  }
  const chips = Object.entries(f).filter(([, v]) => v)
  return (
    <div className="stack page">
      <div className="section wrap">
        <h1>
          {q ? '搜尋結果' : pages[page]}
          <small>{filtered.length} 張</small>
        </h1>
        <button className="btn" onClick={() => select(selection ? null : new Set())}>
          <CheckCheck />
          {selection ? '結束選取' : '批次操作'}
        </button>
      </div>
      <div className="summary panel row wrap">
        <b>
          已收藏 {summary.owned} / {summary.total} 張
        </b>
        <progress value={summary.percent} max="100" />
        <strong>{summary.percent}%</strong>
        <small>共持有 {summary.qty} 張</small>
      </div>
      <div className="row wrap toolbar">
        <button className={'btn ' + (expanded ? 'soft' : '')} onClick={() => expand(!expanded)}>
          <SlidersHorizontal />
          篩選{chips.length ? ' (' + chips.length + ')' : ''}
        </button>
        <div className="row tight sort">
          <ArrowDownUp size={17} />
          <Pick
            compact
            label="排序方式"
            options={sorts}
            value={sort}
            onChange={(sort) => sortBy({ scope: sortScope, sort })}
          />
        </div>
        <div className="spacer" />
        <div className="row tight density">
          {[LayoutGrid, Grid2X2, Grid3X3].map((Icon, i) => (
            <IconBtn
              key={i}
              title={['標準密度', '大圖模式', '緊密排列'][i]}
              aria-pressed={s.density === i}
              className={s.density === i ? 'active' : ''}
              onClick={() => settings({ density: i })}
            >
              <Icon />
            </IconBtn>
          ))}
          <IconBtn
            title="純圖片模式"
            className={s.pure ? 'active' : ''}
            onClick={() => settings({ pure: !s.pure })}
          >
            <Image />
          </IconBtn>
        </div>
      </div>
      {expanded && (
        <div className="panel stack">
          <FilterFields f={f} change={change} />
          {page === 'cards' && (
            <Pick
              label="收藏狀態"
              options={statuses}
              value={f.status || ''}
              onChange={(status) => change({ ...f, status })}
              clear
              placeholder="全部狀態"
            />
          )}
        </div>
      )}
      {(!!chips.length || q) && (
        <div className="row wrap">
          {q && (
            <button className="pill active" onClick={() => go(page, f)}>
              {q}
              <X />
            </button>
          )}
          {chips.map(([k, v]) => (
            <button key={k} className="pill active" onClick={() => change({ ...f, [k]: '' })}>
              {k in kinds ? (idx.get(v) ? idx.label(idx.get(v)!) : k === 'batch' ? '無批次' : '無通路') : v}
              <X />
            </button>
          ))}
          <button className="link" onClick={() => go(page)}>
            清除全部
          </button>
        </div>
      )}
      {selection && (
        <div className="panel row wrap selectbar">
          <button
            className="link"
            onClick={() =>
              select(new Set(chosen.length === filtered.length ? [] : filtered.map((c) => c.id)))
            }
          >
            {chosen.length === filtered.length ? '取消全選' : '全選'}
          </button>
          <b>已選 {chosen.length} 張</b>
          <div className="spacer" />
          <button
            className="btn"
            disabled={!chosen.length}
            onClick={() => show(<BulkForm cards={chosen} after={() => select(null)} />)}
          >
            修改或移動
          </button>
          <IconBtn
            title="刪除所選"
            className="red"
            disabled={!chosen.length}
            onClick={() => remove(chosen, () => select(null))}
          >
            <Trash2 />
          </IconBtn>
        </div>
      )}
      {filtered.length ? (
        <CardGrid
          scope={JSON.stringify([f, sort, q])}
          cards={filtered}
          onSaved={() => sortBy(undefined)}
          bulk={
            selection
              ? {
                  ids: selection,
                  finish: () => select(null),
                  toggle: (id) => {
                    const next = new Set(selection)
                    if (next.has(id)) next.delete(id)
                    else next.add(id)
                    select(next)
                  },
                }
              : undefined
          }
        />
      ) : (
        <Empty text="這裡還沒有符合條件的小卡">
          <button
            className="btn soft"
            onClick={() => show(<CardForm batchId={f.batch} seriesId={f.series} typeId={f.type} />)}
          >
            <Plus />
            新增小卡
          </button>
        </Empty>
      )}
    </div>
  )
}
