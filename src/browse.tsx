import { useState } from 'react'
import {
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
  Empty,
  GroupIcon,
  IconBtn,
  Modal,
  Pick,
  Picture,
  SearchBox,
  Section,
  entityOptions,
  useApp,
} from './ui'
import { DeleteEntity, EntityForm } from './entities'
import { CardForm } from './forms'
import { CardTile } from './gallery'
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
  const { show, idx } = useApp()
  return (
    <button className="series-tile" onClick={() => show(<EntityView id={e.id} />)}>
      <Picture photo={e.image || cards[0]?.front} alt={e.name} />
      <div className="grow">
        <h3>{e.name}</h3>
        <small>{idx.name(e.group)}</small>
        <Progress items={cards} />
      </div>
    </button>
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
  const recent = [...data.cards].sort((a, b) => b.created - a.created).slice(0, 6)
  const cards = seriesMap(data.cards, (c) => idx.get(c.batch)!.series)
  const newest = idx
    .list('series')
    .filter((s) => cards.has(s.id))
    .slice(0, 3)
  const hero = recent.slice(0, 3)
  const examples = [7, 8, 9].map((n) => data.cards.find((c) => c.id === 'example-' + n))
  const photos =
    hero.length === 3 && hero.every((c) => c.id.startsWith('example-')) && examples.every((c) => c?.front)
      ? examples.map((c) => c?.front)
      : hero.map((c) => c.front)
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
        <div aria-hidden="true" className={'fan count' + photos.length}>
          {photos.map((p, i) => (
            <Picture photo={p} key={i} />
          ))}
        </div>
      </div>
      <section>
        <Section icon={<Clock3 />} title="最近新增">
          <button className="link" onClick={() => go('cards')}>
            查看全部
            <ChevronRight />
          </button>
        </Section>
        {recent.length ? (
          <div className="cards recent">
            {recent.map((c) => (
              <CardTile key={c.id} card={c} />
            ))}
          </div>
        ) : (
          <Empty text="從第一張小卡開始收藏">
            <button className="btn primary" onClick={() => show(<CardForm />)}>
              <Plus />
              新增小卡
            </button>
          </Empty>
        )}
      </section>
      {newest.length > 0 && (
        <section>
          <Section icon={<Disc3 />} title="系列收藏進度">
            <button className="link" onClick={() => go('series')}>
              查看全部
              <ChevronRight />
            </button>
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
function Actions({ e }: { e: Entity }) {
  const { show, settings, data } = useApp()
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
      <IconBtn title={'編輯' + kinds[e.kind]} onClick={() => show(<EntityForm kind={e.kind} initial={e} />)}>
        <Pencil />
      </IconBtn>
      <IconBtn title={'刪除' + kinds[e.kind]} onClick={() => show(<DeleteEntity entity={e} />)}>
        <Trash2 />
      </IconBtn>
    </div>
  )
}
function EntityView({ id }: { id: string }) {
  const { data, show, idx, go, close } = useApp()
  const e = idx.get(id)
  if (!e)
    return (
      <Modal title="已刪除">
        <button className="btn" onClick={() => close()}>
          返回
        </button>
      </Modal>
    )
  const filters: Filters = { [e.kind]: e.id }
  const cards = data.cards.filter((c) => matches(idx, c, filters, '未收藏'))
  const sections: Kind[] = e.kind === 'group' ? ['member', 'series'] : e.kind === 'series' ? ['batch'] : []
  const group = e.kind === 'group' ? id : e.group
  return (
    <Modal
      title={kinds[e.kind] + '資訊'}
      wide
      extra={
        <>
          <Actions e={e} />
          <div className="spacer" />
          <button className="btn primary" onClick={() => go('cards', filters)}>
            查看小卡 ({cards.length})
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="row">
          {e.kind === 'group' ? (
            <GroupIcon group={e} />
          ) : (
            e.image && <Picture photo={e.image} className="mini" />
          )}
          <div>
            <h2>{idx.label(e)}</h2>
            <small>
              {[e.kind !== 'batch' && idx.name(e.group), e.category, e.date, e.short, ...e.aliases]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </div>
        </div>
        {e.notes && <p>{e.notes}</p>}
        <Progress items={cards} />
        {sections.map((k) => {
          const children = idx.list(k).filter((x) => (e.kind === 'group' ? x.group === id : x.series === id))
          return (
            <section key={k}>
              <Section title={kinds[k] + ' (' + children.length + ')'}>
                <button
                  className="link"
                  onClick={() =>
                    show(<EntityForm kind={k} group={group} series={k === 'batch' ? e.id : ''} />)
                  }
                >
                  <Plus />
                  新增{kinds[k]}
                </button>
              </Section>
              <div className="row wrap">
                {children.map((x) => (
                  <button className="pill" key={x.id} onClick={() => show(<EntityView id={x.id} />)}>
                    {x.image && <Picture photo={x.image} />}
                    {idx.label(x)}
                    {k === 'batch' && ' · ' + cards.filter((c) => c.batch === x.id).length + ' 張'}
                  </button>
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
        {cards.length > 0 && (
          <div className="cards compact-cards">
            {cards.slice(0, 8).map((c) => (
              <CardTile key={c.id} card={c} />
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
export function Browse({ page }: { page: 'groups' | 'series' | 'manage' }) {
  const { data, idx, show, save } = useApp()
  const [kind, setKind] = useState<Kind>(page === 'series' ? 'series' : page === 'manage' ? 'batch' : 'group')
  const [group, filter] = useState('')
  const [q, set] = useState('')
  const [sort, order] = useState('自訂順序')
  const [limit, more] = useState(60)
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
    const b = idx.get(c.batch)!
    return kind === 'batch' ? b.id : kind === 'member' ? '' : b[kind]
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
  return (
    <div className="stack page">
      <div className="section wrap">
        <h1>{managed ? '資料管理' : page === 'series' ? '系列圖鑑' : '團體與成員'}</h1>
        <button className="btn soft" onClick={add}>
          <Plus />
          新增{kinds[kind]}
        </button>
      </div>
      {managed && <Backup />}
      {page !== 'series' && (
        <div className="tabs">
          {(['group', 'member', 'series', 'channel', 'type', 'batch'] as Kind[])
            .slice(0, managed ? 6 : 2)
            .map((k) => (
              <button
                className={kind === k ? 'chosen' : ''}
                key={k}
                onClick={() => {
                  setKind(k)
                  set('')
                  filter('')
                  order('自訂順序')
                  more(60)
                }}
              >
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
          <button className="btn soft" onClick={add}>
            <Plus />
            新增{kinds[kind]}
          </button>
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
                <button className="entity-open" onClick={() => show(<EntityView id={e.id} />)}>
                  {e.kind === 'group' ? (
                    <GroupIcon group={e} />
                  ) : e.image || cards[0]?.front ? (
                    <Picture className="mini" photo={e.image || cards[0]?.front} />
                  ) : (
                    <span className="mini no-img">
                      <Bookmark />
                    </span>
                  )}
                  <div>
                    <h3>{idx.label(e)}</h3>
                    <small>{details}</small>
                  </div>
                </button>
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
