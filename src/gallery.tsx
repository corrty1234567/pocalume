import { useMemo, useState } from 'react'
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
  Grid2X2,
  Grid3X3,
  Heart,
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
  normalize,
  stats,
  statuses,
  type Card,
  type Filters,
  type Status,
} from './model'
import { ImageField } from './images'
import {
  Arrows,
  DetailLink,
  Confirm,
  Empty,
  IconBtn,
  Modal,
  Pick,
  Picture,
  SeriesLink,
  pages,
  useApp,
} from './ui'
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
          if (
            await save({ ...data, records, cards: data.cards.filter((c) => !keys.has(c.id)) }, '小卡已刪除')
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
  order,
}: {
  card: Card
  select?: () => void
  selected?: boolean
  order?: { i: number; total: number; onMove: (by: number) => void }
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
    return select ? <button {...props} onClick={select} /> : <DetailLink {...props} kind="card" id={c.id} />
  }
  const name = idx.people(c)
  return (
    <article className={'tile ' + (selected ? 'selected' : '')}>
      <div className="face">
        {link('open-card', <Picture photo={c.front} alt={name} />)}
        {select ? (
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
      {order && <Arrows {...order} />}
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

const sorts = ['最新新增', '最早新增', '發行日期', '團體', '成員', '系列', '批次', '自訂順序']
export function Gallery({ page, init, q }: { page: 'cards' | 'owned' | 'wish'; init: Filters; q: string }) {
  const { idx, data, settings, show, save, go } = useApp()
  const remove = useDelete()
  const [f, set] = useState<Filters>(init)
  const [expanded, expand] = useState(false)
  const [sort, sortBy] = useState(sorts[0])
  const [limit, more] = useState(60)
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
  const base = useMemo(
    () => all.filter((c) => matches(idx, c, { ...f, status: '' }, '未收藏')),
    [idx, all, f],
  )
  const filtered = useMemo(() => {
    const out = base.filter((c) => !scope || (data.records[c.id]?.status || '未收藏') === scope)
    return out.sort((x, y) => {
      const a = idx.links(x),
        b = idx.links(y)
      switch (sort) {
        case '最早新增':
          return x.created - y.created
        case '發行日期':
          return compare(idx.get(b.series)?.date || '', idx.get(a.series)?.date || '')
        case '團體':
          return compare(idx.name(a.group), idx.name(b.group))
        case '成員':
          return compare(idx.people(x), idx.people(y))
        case '系列':
          return compare(idx.name(a.series), idx.name(b.series))
        case '批次':
          return (
            (idx.get(x.batch)?.order ?? Number.MAX_SAFE_INTEGER) -
            (idx.get(y.batch)?.order ?? Number.MAX_SAFE_INTEGER)
          )
        case '自訂順序':
          return byOrder(x, y)
        default:
          return y.created - x.created
      }
    })
  }, [base, scope, data.records, sort, idx])
  const chosen = selection ? filtered.filter((c) => selection.has(c.id)) : []
  const summary = stats(base, data.records)
  const change = (f: Filters) => {
    set(f)
    select(null)
    more(60)
  }
  function reorder(i: number, by: number) {
    const order = new Map(move(filtered, i, by).map((c, j) => [c.id, filtered[j].order]))
    void save({
      ...data,
      cards: data.cards.map((c) => (order.has(c.id) ? { ...c, order: order.get(c.id)! } : c)),
    })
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
          <Pick compact label="排序方式" options={sorts} value={sort} onChange={sortBy} />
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
        <div className={'cards density-' + s.density}>
          {filtered.slice(0, limit).map((c, i) => (
            <CardTile
              key={c.id}
              card={c}
              selected={selection?.has(c.id)}
              order={
                sort === '自訂順序'
                  ? { i, total: filtered.length, onMove: (by) => reorder(i, by) }
                  : undefined
              }
              select={
                selection
                  ? () => {
                      const next = new Set(selection)
                      if (next.has(c.id)) next.delete(c.id)
                      else next.add(c.id)
                      select(next)
                    }
                  : undefined
              }
            />
          ))}
        </div>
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
      {filtered.length > limit && (
        <button className="btn" onClick={() => more(limit + 60)}>
          顯示更多小卡
        </button>
      )}
    </div>
  )
}
