import { useState, type ReactNode } from 'react'
import {
  Album,
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  Disc3,
  Heart,
  Layers3,
  Pencil,
  Pin,
  Plus,
  Trash2,
} from 'lucide-react'
import {
  compare,
  byOrder,
  previousSeriesOrder,
  savedOrder,
  display,
  contains,
  kinds,
  matches,
  move,
  stats,
  type Card,
  type Entity,
  type Filters,
  type Kind,
} from './model'
import {
  Arrows,
  DetailLink,
  Empty,
  GroupIcon,
  IconBtn,
  Modal,
  Pick,
  Picture,
  SearchBox,
  Section,
  SeriesLink,
  entityOptions,
  useApp,
} from './ui'
import { DeleteEntity, EntityForm } from './entities'
import { CardForm } from './forms'
import { CardGrid, CardTile } from './gallery'
import { Backup } from './settings'

function Progress({ items }: { items: Card[] }) {
  const { data } = useApp()
  const { owned, total, percent } = stats(items, data.records)
  return (
    <div className="progress">
      <div className="row between">
        <small>
          {owned} / {total} 張
        </small>
        <b>{percent}%</b>
      </div>
      <progress max={100} value={percent} />
    </div>
  )
}
function SeriesTile({ series: e, cards }: { series: Entity; cards: Card[] }) {
  const { idx } = useApp()
  return (
    <SeriesLink className="series-tile" id={e.id}>
      <Picture defer photo={e.image || cards[0]?.front} />
      <div className="grow">
        <h3>{e.name}</h3>
        <small>{idx.name(e.group)}</small>
        <Progress items={cards} />
      </div>
    </SeriesLink>
  )
}
function seriesMap(cards: Card[], groupFor: (c: Card) => string) {
  const map = new Map<string, Card[]>()
  for (const c of cards) {
    const key = groupFor(c)
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(c)
  }
  return map
}
export function Home() {
  const { data, go, idx, show } = useApp()
  const summary = stats(data.cards, data.records)
  const recent = [...data.cards].sort((a, b) => b.created - a.created).slice(0, 12)
  const cards = seriesMap(data.cards, (c) => idx.links(c).series)
  const newest = idx
    .list('series')
    .filter((s) => cards.has(s.id))
    .slice(0, 3)
  const photos = recent
    .filter((c) => c.front)
    .slice(0, 3)
    .map((c) => c.front)
  const counters = [
    { label: '全部小卡', n: summary.total, Icon: Layers3, action: () => go('cards') },
    { label: '已收藏', n: summary.owned, Icon: BadgeCheck, action: () => go('owned') },
    { label: '收集中', n: summary.collecting, Icon: Clock3, action: () => go('cards', { status: '收集中' }) },
    { label: '心願清單', n: summary.wish, Icon: Heart, action: () => go('wish') },
  ]
  return (
    <div className="home">
      <div className="hero">
        <div className="hero-text">
          <h1>
            我的收藏總覽
            <svg viewBox="0 0 56 45" fill="none" aria-hidden="true">
              <path
                d="M18 37C16 31 2 17 7 10C11 4 21 14 23 21C29 9 43 1 46 10C50 20 29 32 19 37L15 39M43 28L50 26M42 34L48 37"
                stroke="currentColor"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </h1>
          <div className="counters">
            {counters.map(({ label, n, Icon, action }) => (
              <button key={label} onClick={action}>
                <span>
                  <Icon />
                  {label}
                </span>
                <strong>{n.toLocaleString()}</strong>
              </button>
            ))}
          </div>
        </div>
        {photos.length > 0 && (
          <div aria-hidden="true" className={'fan count' + photos.length}>
            {photos.map((p, i) => (
              <Picture photo={p} key={i} />
            ))}
          </div>
        )}
      </div>
      <section>
        <Section icon={<Clock3 />} title="最近新增">
          <button className="link" onClick={() => go('cards')}>
            查看全部
            <ChevronRight />
          </button>
        </Section>
        {recent.length ? (
          <div className={'cards density-' + data.settings.density}>
            {recent.map((c) => (
              <CardTile key={c.id} card={c} />
            ))}
          </div>
        ) : (
          <Empty text="從第一張小卡開始收藏">
            <button className="btn primary" onClick={() => show(<CardForm />)}>
              <Plus />
              新增第一張小卡
            </button>
          </Empty>
        )}
      </section>
      {newest.length > 0 && (
        <section>
          <Section icon={<Disc3 />} title="系列收藏進度">
            <SeriesLink className="link">
              查看全部
              <ChevronRight />
            </SeriesLink>
          </Section>
          <div className="series-grid">
            {newest.map((e) => (
              <SeriesTile key={e.id} series={e} cards={cards.get(e.id)!} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
function Actions({ e, standalone }: { e: Entity; standalone?: boolean }) {
  const { show, settings, data, go } = useApp()
  const pins = data.settings.pins
  const pinned = pins.includes(e.id)
  return (
    <div className="row tight actions">
      {e.kind === 'group' && (
        <IconBtn
          title={pinned ? '取消釘選' : '釘選團體'}
          onClick={() => settings({ pins: pinned ? pins.filter((id) => id !== e.id) : [...pins, e.id] })}
        >
          <Pin fill={pinned ? 'currentColor' : 'none'} />
        </IconBtn>
      )}
      {e.kind === 'batch' && (
        <IconBtn title="複製批次" onClick={() => show(<EntityForm kind={e.kind} initial={e} copy />)}>
          <Copy />
        </IconBtn>
      )}
      {standalone && e.kind === 'batch' ? (
        <>
          <button className="btn" onClick={() => show(<EntityForm kind="batch" initial={e} />)}>
            <Pencil />
            編輯批次
          </button>
          <button
            className="btn red"
            onClick={() => show(<DeleteEntity entity={e} after={() => go('series', { series: e.series })} />)}
          >
            <Trash2 />
            刪除批次
          </button>
        </>
      ) : (
        <>
          <IconBtn
            title={'編輯' + kinds[e.kind]}
            onClick={() => show(<EntityForm kind={e.kind} initial={e} />)}
          >
            <Pencil />
          </IconBtn>
          <IconBtn
            title={'刪除' + kinds[e.kind]}
            onClick={() =>
              show(<DeleteEntity entity={e} after={standalone ? () => go('groups') : undefined} />)
            }
          >
            <Trash2 />
          </IconBtn>
        </>
      )}
    </div>
  )
}
function EntityLink({
  entity,
  children,
  className,
}: {
  entity: Entity
  children: ReactNode
  className: string
}) {
  const { show } = useApp()
  if (entity.kind === 'group' || entity.kind === 'batch')
    return (
      <DetailLink kind={entity.kind} id={entity.id} className={className}>
        {children}
      </DetailLink>
    )
  if (entity.kind === 'series')
    return (
      <SeriesLink className={className} id={entity.id}>
        {children}
      </SeriesLink>
    )
  return (
    <button className={className} onClick={() => show(<EntityView id={entity.id} />)}>
      {children}
    </button>
  )
}

export function SeriesPage({ series }: { series?: Entity }) {
  const { data, idx, show, go } = useApp()
  const back = (
    <SeriesLink className="link">
      <ArrowLeft />
      返回系列圖鑑
    </SeriesLink>
  )
  if (!series)
    return (
      <Empty text="圖鑑裡找不到此系列">
        <p>請確認系列網址與目前使用的帳號。</p>
        {back}
      </Empty>
    )
  const batches = idx.menu('batch').filter((b) => b.series === series.id)
  const matching = data.cards.filter((c) => idx.links(c).series === series.id)
  const saved = savedOrder(data, matching)
  const cards = saved ?? matching.sort(byOrder)
  const previous = saved ? undefined : previousSeriesOrder(data, cards)
  const grouped = seriesMap(cards, (c) => c.batch)
  const addBatch = () => show(<EntityForm kind="batch" group={series.group} series={series.id} />)
  return (
    <div className="stack page series-detail">
      <div className="section">
        {back}
        <Actions e={series} />
      </div>
      <section className="panel series-overview">
        <Picture className="series-cover" photo={series.image || cards[0]?.front} alt={series.name} />
        <div className="series-description">
          <div className="row wrap tight">
            <DetailLink kind="group" id={series.group} className="link">
              {idx.name(series.group)}
            </DetailLink>
            <span>{series.category}</span>
            {series.date && <time dateTime={series.date}>{series.date} 發行</time>}
          </div>
          <h1>{series.name}</h1>
          {series.notes && <p>{series.notes}</p>}
        </div>
        <div className="series-progress">
          <b>系列收藏進度</b>
          <Progress items={cards} />
        </div>
      </section>
      <section>
        <Section icon={<Layers3 />} title={'批次（' + batches.length + '）'}>
          <button className="btn soft" onClick={addBatch}>
            <Plus />
            新增批次
          </button>
        </Section>
        {batches.length > 0 && (
          <div className="series-grid">
            {batches.map((b) => {
              const items = grouped.get(b.id) || []
              return (
                <EntityLink key={b.id} entity={b} className="series-tile batch-tile">
                  <Picture defer photo={b.image || items[0]?.front} />
                  <div className="grow">
                    <h3>{idx.batchName(b)}</h3>
                    <Progress items={items} />
                  </div>
                </EntityLink>
              )
            })}
          </div>
        )}
      </section>
      <section>
        <Section icon={<Album />} title={'系列小卡（' + cards.length + '）'}>
          {cards.length > 0 && (
            <button className="link" onClick={() => go('cards', { series: series.id })}>
              在圖鑑中查看
              <ChevronRight />
            </button>
          )}
        </Section>
        {cards.length ? (
          <CardGrid cards={cards} previous={previous} />
        ) : (
          <Empty text="這個系列還沒有小卡">
            <button className="btn primary" onClick={() => show(<CardForm seriesId={series.id} />)}>
              <Plus />
              新增系列小卡
            </button>
          </Empty>
        )}
      </section>
    </div>
  )
}

export function EntityView({ id, pageKind }: { id: string; pageKind?: 'batch' | 'group' }) {
  const { data, show, idx, go, close } = useApp()
  const e = idx.get(id)
  if (pageKind && e?.kind !== pageKind)
    return (
      <Empty text={'圖鑑裡找不到此' + kinds[pageKind]}>
        <button className="link" onClick={() => go(pageKind === 'group' ? 'groups' : 'series')}>
          返回圖鑑
        </button>
      </Empty>
    )
  if (!e)
    return (
      <Modal title="已刪除">
        <button className="btn" onClick={() => close()}>
          返回
        </button>
      </Modal>
    )
  const filters: Filters = { [e.kind]: e.id }
  const matching = data.cards.filter((c) => matches(idx, c, filters, '未收藏'))
  const cards = savedOrder(data, matching) ?? matching.sort(byOrder)
  const sections: Kind[] = e.kind === 'group' ? ['member', 'series'] : []
  const Title = pageKind ? 'h1' : 'h2'
  const actions = (
    <div className="row wrap">
      <Actions e={e} standalone={!!pageKind} />
      <div className="spacer" />
      <button className="btn primary" onClick={() => go('cards', filters)}>
        查看小卡 ({cards.length})
      </button>
    </div>
  )
  const content = (
    <div className="stack">
      <div className={pageKind ? 'panel stack' : 'stack'}>
        <div className="row">
          {e.kind === 'group' ? (
            <GroupIcon group={e} />
          ) : (
            e.image && <Picture photo={e.image} className="mini" />
          )}
          <div>
            <Title>{idx.label(e)}</Title>
            <small>
              {[e.kind !== 'batch' && idx.name(e.group), e.category, e.date, e.short, ...e.aliases]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </div>
        </div>
        {e.notes && <p>{e.notes}</p>}
        {e.kind === 'batch' && idx.fields(e).length > 0 && (
          <section>
            <h3>新小卡的預設值</h3>
            <dl>
              {idx.fields(e).map((f) => (
                <div key={f.id}>
                  <dt>{f.name}</dt>
                  <dd>{display(e.fieldDefaults?.[f.id] ?? f.initial) || '未填寫'}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        <Progress items={cards} />
        {sections.map((k) => {
          const children = idx.list(k).filter((x) => x.group === id)
          return (
            <section key={k}>
              <Section title={kinds[k] + ' (' + children.length + ')'}>
                <button className="link" onClick={() => show(<EntityForm kind={k} group={id} />)}>
                  <Plus />
                  新增{kinds[k]}
                </button>
              </Section>
              <div className="row wrap">
                {children.map((x) => (
                  <EntityLink className="pill" key={x.id} entity={x}>
                    {x.image && <Picture photo={x.image} />}
                    {idx.label(x)}
                  </EntityLink>
                ))}
              </div>
            </section>
          )
        })}

        {e.kind === 'batch' && (
          <button className="btn soft" onClick={() => show(<CardForm batchId={e.id} />)}>
            <Plus />
            新增此批次的小卡
          </button>
        )}
      </div>
      {cards.length > 0 &&
        (pageKind ? (
          <CardGrid cards={cards} />
        ) : (
          <div className="cards compact-cards">
            {cards.slice(0, 8).map((c) => (
              <CardTile key={c.id} card={c} />
            ))}
          </div>
        ))}
    </div>
  )
  if (!pageKind)
    return (
      <Modal title={kinds[e.kind] + '資訊'} wide extra={actions}>
        {content}
      </Modal>
    )
  return (
    <div className="page stack">
      <div className="section wrap">
        {pageKind === 'batch' ? (
          <SeriesLink className="link" id={e.series}>
            <ArrowLeft />
            返回系列「{idx.name(e.series)}」
          </SeriesLink>
        ) : (
          <button className="link" onClick={() => go('groups')}>
            <ArrowLeft />
            返回團體與成員
          </button>
        )}
        {actions}
      </div>
      {content}
    </div>
  )
}

export function Browse({ page }: { page: 'groups' | 'series' | 'manage' }) {
  const [limit, more] = useState(60)
  const { data, idx, show, save } = useApp()
  const [kind, setKind] = useState<Kind>(page === 'series' ? 'series' : page === 'manage' ? 'batch' : 'group')
  const [group, filter] = useState('')
  const [q, set] = useState('')
  const [sort, order] = useState('自訂順序')
  const managed = page === 'manage'
  const allowGroup = ['member', 'batch', 'series'].includes(kind)
  const list = idx
    .list(kind)
    .filter(
      (e) =>
        (!allowGroup || !group || e.group === group) &&
        contains(
          (kind === 'batch' ? idx.batchTerms(e) : idx.terms(e)) + ' ' + idx.name(e.group) + ' ' + e.category,
          q,
        ),
    )
  if (sort === '名稱') list.sort((a, b) => compare(idx.label(a), idx.label(b)))
  if (sort === '發行日期') list.sort((a, b) => compare(b.date, a.date))
  if (sort === '最近建立') {
    const ranking = new Map(data.entities.map((e, i) => [e.id, i]))
    list.sort((a, b) => ranking.get(b.id)! - ranking.get(a.id)!)
  }
  const map = seriesMap(data.cards, (c) => {
    const b = idx.links(c)
    return kind === 'batch' ? c.batch : kind === 'member' ? '' : b[kind]
  })
  const getCards = (id: string) =>
    kind === 'member' ? data.cards.filter((c) => c.members.includes(id)) : map.get(id) || []
  function reorder(i: number, by: number) {
    const ranks = new Map(move(list, i, by).map((e, j) => [e.id, list[j].order]))
    void save({
      ...data,
      entities: data.entities.map((e) => (ranks.has(e.id) ? { ...e, order: ranks.get(e.id)! } : e)),
    })
  }
  const add = () => show(<EntityForm kind={kind} group={allowGroup ? group : ''} />)
  function switchKind(k: Kind) {
    setKind(k)
    set('')
    filter('')
    order('自訂順序')
    more(60)
  }
  return (
    <div className="stack page">
      <div className="section wrap">
        <h1>{managed ? '資料管理' : page === 'series' ? '系列圖鑑' : '團體與成員'}</h1>
        <div className="row wrap tight">
          {managed && kind !== 'type' && (
            <button
              className="btn"
              onClick={() => show(<EntityForm kind="type" after={() => switchKind('type')} />)}
            >
              <Plus />
              新增卡類
            </button>
          )}
          <button className="btn soft" onClick={add}>
            <Plus />
            新增{kinds[kind]}
          </button>
        </div>
      </div>
      {managed && <Backup />}
      {page !== 'series' && (
        <div className="tabs">
          {(['group', 'member', 'series', 'channel', 'type', 'batch'] as Kind[])
            .slice(0, managed ? 6 : 2)
            .map((k) => (
              <button className={kind === k ? 'chosen' : ''} key={k} onClick={() => switchKind(k)}>
                {kinds[k]}
              </button>
            ))}
        </div>
      )}
      <div className="row wrap toolbar">
        <SearchBox value={q} onChange={set} placeholder={'搜尋' + kinds[kind] + '…'} />
        {allowGroup && (
          <Pick
            label="所屬團體"
            compact
            options={entityOptions(idx, 'group')}
            value={group}
            onChange={filter}
            clear
            placeholder="全部團體"
          />
        )}
        <Pick
          label="排序"
          compact
          options={['自訂順序', '名稱', '最近建立', ...(kind === 'series' ? ['發行日期'] : [])]}
          value={sort}
          onChange={order}
        />
      </div>
      {!list.length && (
        <Empty text={'沒有符合的' + kinds[kind]}>
          {kind !== 'type' && (
            <button className="btn soft" onClick={add}>
              <Plus />
              新增{kinds[kind]}
            </button>
          )}
        </Empty>
      )}
      {page === 'series' ? (
        <div className="series-grid">
          {list.slice(0, limit).map((e) => (
            <SeriesTile key={e.id} series={e} cards={getCards(e.id)} />
          ))}
        </div>
      ) : (
        <div className="entity-list">
          {list.slice(0, limit).map((e, i) => {
            const cards = getCards(e.id)
            const details = [
              kind !== 'batch' && idx.name(e.group),
              e.short,
              ...e.aliases,
              e.category,
              kind === 'type' && e.fields.length + ' 個欄位',
              kind === 'group' && idx.list('member').filter((m) => m.group === e.id).length + ' 位成員',
              cards.length + ' 張小卡',
            ]
              .filter(Boolean)
              .join(' · ')
            return (
              <div key={e.id} className="entity-row">
                <EntityLink className="entity-open" entity={e}>
                  {e.kind === 'group' ? (
                    <GroupIcon group={e} />
                  ) : e.image || cards[0]?.front ? (
                    <Picture defer className="mini" photo={e.image || cards[0]?.front} />
                  ) : (
                    <span className="mini no-img">
                      <Bookmark />
                    </span>
                  )}
                  <div>
                    <h3>{idx.label(e)}</h3>
                    <small>{details}</small>
                  </div>
                </EntityLink>
                <div className="row tight">
                  {sort === '自訂順序' && (
                    <Arrows i={i} total={list.length} onMove={(by) => reorder(i, by)} />
                  )}
                  <Actions e={e} />
                </div>
              </div>
            )
          })}
        </div>
      )}
      {list.length > limit && (
        <button className="btn" onClick={() => more(limit + 60)}>
          顯示更多
        </button>
      )}
    </div>
  )
}
export function Pins() {
  const { idx, data, settings, show } = useApp()
  const [q, set] = useState('')
  const pins = data.settings.pins
  return (
    <Modal
      title="管理常用團體"
      extra={
        <button className="btn primary" onClick={() => show(<EntityForm kind="group" />)}>
          <Plus />
          新增團體
        </button>
      }
    >
      <div className="stack">
        <SearchBox value={q} onChange={set} placeholder="搜尋團體" />
        <div className="options">
          {idx
            .list('group')
            .filter((e) => contains(idx.terms(e), q))
            .map((e) => (
              <button
                key={e.id}
                onClick={() =>
                  settings({ pins: pins.includes(e.id) ? pins.filter((id) => id !== e.id) : [...pins, e.id] })
                }
              >
                <GroupIcon group={e} />
                {e.name}
                <div className="spacer" />
                {pins.includes(e.id) && <Check />}
              </button>
            ))}
        </div>
      </div>
    </Modal>
  )
}
