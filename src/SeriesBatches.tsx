import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Check, ChevronLeft, ChevronRight, ChevronUp, Layers3, LayoutGrid, Plus, X } from 'lucide-react'
import { contains, stats, type Card, type Entity } from './model'
import { DetailLink, IconBtn, Pick, Picture, SearchBox, entityOptions, useApp } from './ui'
import { EntityForm } from './entities'
import './series-batches.css'

const BatchTile = memo(function BatchTile({ batch, cards = [] }: { batch: Entity; cards?: Card[] }) {
  const { idx, data } = useApp()
  const { owned, total, percent } = stats(cards, data.records)
  const title = idx.batchName(batch, false, false)
  const type = idx.name(batch.type)
  const label = idx.label(batch) + '，已收藏 ' + owned + ' / ' + total + ' 張（' + percent + '%）'
  return (
    <DetailLink className="batch-tile" kind="batch" id={batch.id} title={label} aria-label={label}>
      <div className={'batch-cover' + (batch.image ? ' poster' : '')}>
        <Picture defer photo={batch.image || cards[0]?.front} />
        {total > 0 && (
          <span className={percent === 100 ? 'complete' : ''}>
            {percent === 100 && <Check size={13} />}
            {owned} / {total}
          </span>
        )}
      </div>
      <div className="batch-caption">
        <h3>{title || type}</h3>
        {title && <small>{type}</small>}
      </div>
    </DetailLink>
  )
})

export function SeriesBatches({ series, grouped }: { series: Entity; grouped: Map<string, Card[]> }) {
  const { idx, show } = useApp()
  const [filters, setFilters] = useState<{ channel?: string; type?: string; query?: string }>({})
  const { query = '', channel = '', type = '' } = filters
  const [expanded, expand] = useState(false)
  const [columns, setColumns] = useState(6)
  const [first, setFirst] = useState(0)
  const section = useRef<HTMLElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const { batches, channels, types } = useMemo(() => {
    const batches = idx.menu('batch').filter((batch) => batch.series === series.id)
    const channelIds = new Set(batches.map((b) => b.channel))
    const typeIds = new Set(batches.map((b) => b.type))
    const channels = entityOptions(idx, 'channel', (e) => channelIds.has(e.id))
    if (channelIds.has('')) channels.push({ id: '-', name: '無通路', keywords: '' })
    return { batches, channels, types: entityOptions(idx, 'type', (e) => typeIds.has(e.id)) }
  }, [idx, series.id])
  const filtered = useMemo(
    () =>
      batches.filter(
        (b) =>
          (!channel || (b.channel || '-') === channel) &&
          (!type || b.type === type) &&
          (!query || contains(idx.batchTerms(b), query)),
      ),
    [idx, batches, channel, type, query],
  )
  const active = !!(query || channel || type)
  const last = Math.max(0, filtered.length - columns)
  const grid = expanded && last > 0
  useLayoutEffect(() => {
    const el = track.current!
    const resize = () => {
      const width = el.clientWidth
      // Keep whole tiles visible, including when the sidebar opens or closes.
      const target = width < 500 ? 104 : width < 800 ? 128 : 148
      setColumns(Math.max(2, Math.floor((width + 10) / target)))
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    track.current!.scrollLeft = 0
    setFirst(0)
  }, [columns, filtered, grid])
  function slide(direction: number) {
    const el = track.current!
    const start = Math.min(last, Math.max(0, first + direction * columns))
    el.scrollTo({
      left: ((el.scrollWidth - el.clientWidth) * start) / last,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  function returnToBatches() {
    if (grid && section.current!.getBoundingClientRect().top < 0)
      section.current!.scrollIntoView({ block: 'start' })
  }
  function filter(next: typeof filters) {
    returnToBatches()
    setFilters(next)
  }
  return (
    <section className="batch-section" aria-label="相關批次" ref={section}>
      <div className="batch-toolbar">
        <h2>
          <Layers3 />
          相關批次
          <span aria-live="polite">
            {active && filtered.length + ' / '}
            {batches.length}
          </span>
        </h2>
        <button
          className="btn soft"
          aria-label="新增批次"
          title="新增批次"
          onClick={() => show(<EntityForm kind="batch" group={series.group} series={series.id} />)}
        >
          <Plus />
          <span>新增批次</span>
        </button>
        {last > 0 && (
          <div className="batch-controls">
            {!grid && (
              <>
                <IconBtn title="上一排批次" disabled={first === 0} onClick={() => slide(-1)}>
                  <ChevronLeft />
                </IconBtn>
                <IconBtn title="下一排批次" disabled={first >= last} onClick={() => slide(1)}>
                  <ChevronRight />
                </IconBtn>
              </>
            )}
            <button
              className="link"
              aria-expanded={grid}
              aria-controls="series-batches"
              onClick={() => {
                returnToBatches()
                expand(!grid)
              }}
            >
              {grid ? <ChevronUp /> : <LayoutGrid />}
              {grid ? '收合批次' : '展開全部'}
            </button>
          </div>
        )}
        {(batches.length > 6 || batches.length > columns || active) && (
          <div className="batch-filters">
            <SearchBox
              value={query}
              onChange={(query) => filter({ ...filters, query })}
              placeholder="搜尋批次…"
            />
            {channels.length > 1 && (
              <Pick
                compact
                clear
                label="篩選通路"
                placeholder="全部通路"
                value={channel}
                onChange={(channel) => filter({ ...filters, channel })}
                options={channels}
              />
            )}
            {types.length > 1 && (
              <Pick
                compact
                clear
                label="篩選卡類"
                placeholder="全部卡類"
                value={type}
                onChange={(type) => filter({ ...filters, type })}
                options={types}
              />
            )}
            {active && (
              <IconBtn title="清除批次篩選" onClick={() => filter({})}>
                <X />
              </IconBtn>
            )}
          </div>
        )}
      </div>
      <div
        className={'batch-track' + (grid ? ' expanded' : '') + (batches.length === 1 ? ' single' : '')}
        id="series-batches"
        ref={track}
        style={{ '--batch-columns': columns } as CSSProperties}
        onScroll={({ currentTarget: el }) => {
          const distance = el.scrollWidth - el.clientWidth
          setFirst(distance > 0 ? Math.round((el.scrollLeft / distance) * last) : 0)
        }}
      >
        {filtered.map((batch) => (
          <BatchTile key={batch.id} batch={batch} cards={grouped.get(batch.id)} />
        ))}
      </div>
      {!filtered.length && active && (
        <div className="row center batch-empty" role="status">
          找不到符合的批次
          <button className="link" onClick={() => filter({})}>
            清除篩選
          </button>
        </div>
      )}
    </section>
  )
}
