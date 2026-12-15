import { useState } from 'react'
import { Check, ChevronDown, Images, Plus, Star, Trash2, X } from 'lucide-react'
import {
  cardError,
  categories,
  defaults,
  emptyCard,
  emptyRecord,
  matchesBatch,
  move,
  signature,
  statuses,
  withStatus,
  type Card,
  type Collection,
  type Entity,
  type Filters,
  type Index,
  type Status,
} from './model'
import {
  Arrows,
  Confirm,
  EntityPick,
  IconBtn,
  Input,
  Modal,
  Pick,
  Picture,
  SearchBox,
  Toggle,
  entityOptions,
  useApp,
} from './ui'
import { autoCrop, ImageField } from './images'
import { CustomValue, EntityForm } from './entities'

export function FilterFields({
  f,
  change,
  short = false,
}: {
  f: Filters
  change: (f: Filters) => void
  short?: boolean
}) {
  const { idx } = useApp()
  function patch(p: Filters) {
    change({ ...f, batch: '', ...p })
  }
  const group = (e: Entity) => !f.group || e.group === f.group
  return (
    <div className="filter-fields">
      <EntityPick
        kind="group"
        value={f.group || ''}
        onChange={(group) => patch({ group, series: '', member: '' })}
        clear
        placeholder="全部團體"
      />
      {!short && (
        <>
          <EntityPick
            kind="member"
            value={f.member || ''}
            filter={group}
            onChange={(member) => patch({ member, group: idx.get(member)?.group || f.group })}
            clear
            placeholder="全部成員"
          />
          <Pick
            label="系列分類"
            options={categories}
            value={f.category || ''}
            onChange={(category) => patch({ category, series: '' })}
            clear
            placeholder="全部分類"
          />
        </>
      )}
      <EntityPick
        kind="series"
        value={f.series || ''}
        filter={(e) => group(e) && (!f.category || e.category === f.category)}
        onChange={(series) => patch({ series, group: idx.get(series)?.group || f.group })}
        clear
        placeholder="全部系列"
      />
      <EntityPick
        kind="channel"
        options={[...entityOptions(idx, 'channel'), { id: '-', name: '無通路' }]}
        value={f.channel || ''}
        onChange={(channel) => patch({ channel })}
        clear
        placeholder="全部通路"
      />
      <EntityPick
        kind="type"
        value={f.type || ''}
        onChange={(type) => patch({ type })}
        clear
        placeholder="全部卡類"
      />
      {!short && (
        <EntityPick
          kind="batch"
          value={f.batch || ''}
          options={[
            ...entityOptions(idx, 'batch', (b) => matchesBatch(idx, b, f)),
            { id: '-', name: '無批次' },
          ]}
          onChange={(batch) => patch({ batch })}
          clear
          placeholder="全部批次"
        />
      )}
    </div>
  )
}
function BatchPick({
  value,
  change,
  seriesId,
  bulk = false,
}: {
  value: string
  change: (id: string, created?: Entity) => void
  seriesId?: string
  bulk?: boolean
}) {
  const { idx, show } = useApp()
  const [f, set] = useState<Filters>(() =>
    seriesId ? { series: seriesId, group: idx.get(seriesId)?.group } : {},
  )
  const b = idx.get(value)
  return (
    <div className="stack snug">
      <EntityPick
        kind="batch"
        value={value}
        clear
        hint="選填"
        placeholder={bulk ? '保留原批次' : '不指定批次'}
        filter={(b) => b.id === value || matchesBatch(idx, b, f)}
        onChange={(id) => change(id)}
        add={() =>
          show(<EntityForm kind="batch" group={f.group} series={f.series} after={(e) => change(e.id, e)} />)
        }
      />
      {idx.list('batch').length > 0 && (
        <details className="filters">
          <summary>
            <ChevronDown />
            篩選批次
          </summary>
          <FilterFields short f={f} change={set} />
        </details>
      )}
      {b && (
        <small>
          {[idx.name(b.group), idx.name(b.series), idx.name(b.channel) || '無通路', idx.name(b.type)].join(
            '　/　',
          )}
        </small>
      )}
    </div>
  )
}
type DirectSelection = { series: string; type: string }
function DirectFields({
  series,
  type,
  change,
}: DirectSelection & { change: (v: DirectSelection, group: string) => void }) {
  const { idx, show } = useApp()
  const group = idx.get(series)?.group || ''
  function selectSeries(id: string, newGroup = idx.get(id)?.group || '') {
    change({ series: id, type }, newGroup)
  }
  const selectType = (id: string) => change({ series, type: id }, group)
  return (
    <>
      <EntityPick
        kind="series"
        required
        value={series}
        onChange={selectSeries}
        options={idx.list('series').map((s) => ({
          id: s.id,
          name: idx.name(s.group) + '｜' + s.name,
          keywords: [idx.terms(idx.get(s.group)), idx.terms(s), s.category].join(' '),
        }))}
        add={() =>
          show(<EntityForm kind="series" group={group} after={(s) => selectSeries(s.id, s.group)} />)
        }
      />
      <EntityPick
        kind="type"
        required
        value={type}
        onChange={selectType}
        add={() => show(<EntityForm kind="type" after={(e) => selectType(e.id)} />)}
      />
    </>
  )
}
function Members({ group, c, change }: { group: string; c: Card; change: (p: Partial<Card>) => void }) {
  const { idx, show } = useApp()
  const [q, set] = useState('')
  const people = idx.list('member').filter((e) => e.group === group)
  function select(id: string) {
    change({
      all: false,
      members: c.members.includes(id) ? c.members.filter((s) => s !== id) : [...c.members, id],
    })
  }
  return (
    <div className="stack snug">
      <div className="row between">
        <b>
          成員 <em>*</em>
        </b>
        <button
          className="link"
          onClick={() =>
            show(
              <EntityForm
                kind="member"
                group={group}
                after={(e) => {
                  set('')
                  select(e.id)
                }}
              />,
            )
          }
        >
          <Plus />
          新增成員
        </button>
      </div>
      <SearchBox placeholder="搜尋成員或暱稱" value={q} onChange={set} />
      <div className="row wrap">
        <button
          className={'pill ' + (c.all ? 'active' : '')}
          onClick={() => change({ all: true, members: [] })}
        >
          全團
        </button>
        {people
          .filter((e) => idx.terms(e).toLowerCase().includes(q.toLowerCase()))
          .map((e) => (
            <button
              key={e.id}
              className={'pill ' + (c.members.includes(e.id) ? 'active' : '')}
              onClick={() => select(e.id)}
            >
              {c.members.includes(e.id) && <Check />}
              {e.name}
            </button>
          ))}
      </div>
    </div>
  )
}
function Names({ card, change }: { card: Card; change: (p: Partial<Card>) => void }) {
  const names = card.names
  return (
    <div className="stack snug">
      <div className="row between">
        <b>自訂卡名</b>
        <button className="link" onClick={() => change({ names: [...names, ''] })}>
          <Plus />
          新增卡名
        </button>
      </div>
      {names.map((n, i) => (
        <div key={i} className="row tight name-row">
          <input
            placeholder="輸入卡名"
            aria-label={'自訂卡名 ' + (i + 1)}
            value={n}
            onChange={(e) =>
              change({
                names: names.map((v, j) => (j === i ? e.target.value : v)),
                main: n === card.main || (!card.main && !i) ? e.target.value : card.main,
              })
            }
          />
          <IconBtn title="設為主要卡名" onClick={() => change({ main: n })}>
            <Star fill={(card.main ? n === card.main : i === 0) ? 'currentColor' : 'none'} />
          </IconBtn>
          <Arrows i={i} total={names.length} onMove={(by) => change({ names: move(names, i, by) })} />
          <IconBtn
            title="移除卡名"
            onClick={() =>
              change({ names: names.filter((_, j) => i !== j), main: card.main === n ? '' : card.main })
            }
          >
            <X />
          </IconBtn>
        </div>
      ))}
    </div>
  )
}
export function RecordFields({ r, change }: { r: Collection; change: (r: Collection) => void }) {
  return (
    <div className="stack">
      <div className="row wrap statuses">
        {statuses.map((s) => (
          <button
            key={s}
            className={'pill ' + (r.status === s ? 'active' : '')}
            onClick={() => change(withStatus(r, s))}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="cols">
        <Input
          label="持有數量"
          type="number"
          min={0}
          value={String(r.qty)}
          onChange={(q) =>
            change({ ...r, qty: Math.max(0, Math.floor(+q)), status: +q >= 1 ? '已收藏' : '未收藏' })
          }
        />
        <Input
          label="入手價格"
          type="number"
          min={0}
          step="any"
          value={r.price}
          onChange={(price) => change({ ...r, price })}
        />
      </div>
      <Input label="入手日期" type="date" value={r.date} onChange={(date) => change({ ...r, date })} />
      <Input area label="個人備註" value={r.notes} onChange={(notes) => change({ ...r, notes })} />
    </div>
  )
}
export function RecordForm({ card }: { card: Card }) {
  const { data, save, close, idx } = useApp()
  const [r, set] = useState(data.records[card.id] || emptyRecord())
  const [error, fail] = useState('')
  async function submit() {
    if (+r.price < 0 || !Number.isSafeInteger(r.qty)) return fail('請輸入有效的價格和數量')
    if (await save({ ...data, records: { ...data.records, [card.id]: r } }, '收藏紀錄已更新')) close()
  }
  return (
    <Modal title="收藏紀錄" error={error} onOk={submit}>
      <div className="stack">
        <h3>
          {idx.people(card)} · {idx.title(card)}
        </h3>
        <RecordFields r={r} change={set} />
      </div>
    </Modal>
  )
}
function prepared(c: Card, b: Entity, idx: Index) {
  const selected = defaults(c, b, idx)
  return { ...selected, members: selected.members.filter((id) => idx.get(id)?.group === b.group) }
}
type Draft = { c: Card; r: Collection }
export function CardForm({
  initial,
  copy = false,
  batchId = '',
  seriesId,
  typeId,
}: {
  initial?: Card
  copy?: boolean
  batchId?: string
  seriesId?: string
  typeId?: string
}) {
  const { data, idx, save, show, close } = useApp()
  const edit = initial && !copy
  function start(): Draft {
    const card = emptyCard()
    const c = edit
      ? initial
      : initial
        ? { ...initial, id: card.id, created: card.created }
        : { ...card, series: seriesId, type: typeId }
    return {
      c: idx.get(batchId) ? prepared(c, idx.get(batchId)!, idx) : c,
      r: edit ? data.records[c.id] || emptyRecord() : emptyRecord(),
    }
  }
  const [drafts, set] = useState<Draft[]>(() => [start()])
  const [at, select] = useState(0)
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const { c, r } = drafts[at]
  const links = idx.links(c)
  const update = (p: Partial<Card>, record?: Collection) => {
    set((old) => old.map((d, i) => (i === at ? { c: { ...d.c, ...p }, r: record || d.r } : d)))
    fail('')
  }
  function classify(selection: Pick<Card, 'batch' | 'series' | 'type'>, group: string) {
    set((old) =>
      old.map((d) => ({
        ...d,
        c: { ...d.c, ...selection, members: d.c.members.filter((m) => idx.get(m)?.group === group) },
      })),
    )
    fail('')
  }
  function choose(id: string, created?: Entity) {
    if (!id) {
      classify({ batch: '', series: links.series, type: links.type }, links.group)
      return
    }
    const batch = created || idx.get(id)!
    classify({ batch: id, series: undefined, type: undefined }, batch.group)
  }
  async function upload(files: File[]) {
    if (!files.length) return
    wait(true)
    try {
      const additions: Draft[] = []
      for (const f of files)
        additions.push({
          c: { ...emptyCard(), batch: c.batch, series: c.series, type: c.type, front: await autoCrop(f) },
          r: emptyRecord(),
        })
      const next = [...drafts]
      if (!c.front) next[at] = { ...drafts[at], c: { ...c, front: additions.shift()!.c.front } }
      else select(next.length)
      set([...next, ...additions])
      fail('')
    } catch (err) {
      fail((err as Error).message)
    } finally {
      wait(false)
    }
  }
  async function commit(cards: Card[]) {
    const records = { ...data.records }
    cards.forEach((c, i) => (records[c.id] = drafts[i].r))
    const next = edit
      ? data.cards.map((x) => (x.id === initial.id ? cards[0] : x))
      : [...cards, ...data.cards]
    if (
      await save(
        { ...data, cards: next, records },
        edit ? '小卡已更新' : '已新增 ' + cards.length + ' 張小卡',
      )
    )
      close()
  }
  function submit() {
    const signatures = new Set(
      data.cards.filter((x) => !edit || x.id !== initial.id).map((c) => signature(c, idx)),
    )
    let duplicate = false
    const cards: Card[] = []
    const first = data.cards.reduce((min, c) => Math.min(min, c.order), 0) - drafts.length
    const timestamp = Date.now()
    for (const [i, d] of drafts.entries()) {
      const names = [...new Set(d.c.names.map((n) => n.trim()).filter(Boolean))]
      const card = {
        ...defaults(d.c, idx.get(d.c.batch), idx),
        names,
        main: names.includes(d.c.main.trim()) ? d.c.main.trim() : names[0] || '',
        order: edit ? d.c.order : first + i,
        created: edit ? d.c.created : timestamp - i,
      }
      const error =
        cardError(card, idx) ||
        (+d.r.price < 0 || !Number.isSafeInteger(d.r.qty) ? '請檢查入手價格和持有數量' : '')
      if (error) {
        select(i)
        fail((drafts.length > 1 ? '第 ' + (i + 1) + ' 張｜' : '') + error)
        return
      }
      delete card.needsFront
      const sig = signature(card, idx)
      if (signatures.has(sig)) duplicate = true
      signatures.add(sig)
      cards.push(card)
    }
    const losing =
      edit &&
      Object.keys(initial.values).some((key) => initial.values[key] && !Object.hasOwn(cards[0].values, key))
    if (duplicate || losing)
      show(
        <Confirm
          title={duplicate ? '可能有重複小卡' : '確認更換卡類'}
          ok="仍要儲存"
          action={() => commit(cards)}
        >
          {duplicate ? '已有相同分類、成員及名稱的小卡。不同版本可以繼續儲存。' : ''}
          {losing ? '原卡類的專屬欄位資料將被移除。' : ''}
        </Confirm>,
      )
    else void commit(cards)
  }
  const preview = defaults(c, idx.get(c.batch), idx)
  return (
    <Modal
      wide
      title={edit ? '編輯小卡' : copy ? '複製小卡' : '新增小卡'}
      busy={busy}
      error={error}
      onOk={submit}
      ok={drafts.length > 1 ? '儲存 ' + drafts.length + ' 張小卡' : '儲存小卡'}
    >
      <div className="card-form">
        <div className="stack photo-column">
          <div className="cols">
            <ImageField card label="正面圖片 *" value={c.front} onChange={(front) => update({ front })} />
            <ImageField card label="背面圖片" value={c.back} onChange={(back) => update({ back })} />
          </div>
          {!edit && (
            <label className="btn soft">
              <Images />
              上傳正面圖片（可多選）
              <input
                hidden
                multiple
                type="file"
                accept="image/*"
                aria-label="上傳正面圖片（可多選）"
                disabled={busy}
                onChange={(e) => {
                  void upload(Array.from(e.target.files || []))
                  e.target.value = ''
                }}
              />
            </label>
          )}
          {drafts.length > 1 && (
            <>
              <div className="row between">
                <b>
                  第 {at + 1} / {drafts.length} 張
                </b>
                <button
                  className="link red"
                  onClick={() => {
                    set(drafts.filter((_, i) => i !== at))
                    select(Math.max(0, at - 1))
                  }}
                >
                  <Trash2 />
                  移除此張
                </button>
              </div>
              <div className="thumbnails">
                {drafts.map(({ c }, i) => (
                  <button
                    key={c.id}
                    className={i === at ? 'selected' : ''}
                    aria-label={'編輯第 ' + (i + 1) + ' 張'}
                    onClick={() => {
                      select(i)
                      fail('')
                    }}
                  >
                    <Picture photo={c.front} />
                  </button>
                ))}
              </div>
              <small>共用{c.batch ? '同一批次' : '系列與卡類'}。點選縮圖切換小卡，分別設定成員和卡名。</small>
            </>
          )}
          <div className="preview">
            卡名預覽<b>{idx.title(preview) || '選擇系列和卡類或批次後自動產生'}</b>
          </div>
        </div>
        <div className="stack card-inputs" key={c.id}>
          <div className="stack card-classification">
            <BatchPick value={c.batch} change={choose} seriesId={seriesId} />
            {c.batch ? (
              <button className="link" onClick={() => choose('')}>
                移除批次，保留系列和卡類
              </button>
            ) : (
              <DirectFields
                series={links.series}
                type={links.type}
                change={(v, group) => classify({ batch: '', ...v }, group)}
              />
            )}
          </div>
          {links.group && <Members group={links.group} c={c} change={update} />}
          {idx.fields(links).map((f) => (
            <CustomValue
              key={f.id}
              field={f}
              value={preview.values[f.id] || ''}
              onChange={(v) => update({ values: { ...c.values, [f.id]: v } })}
            />
          ))}
          <Names card={c} change={update} />
          <Input label="小卡備註" area value={c.notes} onChange={(notes) => update({ notes })} />
          <details className="panel">
            <summary>
              <ChevronDown />
              收藏紀錄 · {r.status}
            </summary>
            <RecordFields r={r} change={(record) => update({}, record)} />
          </details>
        </div>
      </div>
    </Modal>
  )
}
export function BulkForm({ cards, after }: { cards: Card[]; after: () => void }) {
  const { data, idx, close, save, show } = useApp()
  const [target, set] = useState('')
  const [status, setStatus] = useState('')
  const [notes, setNotes] = useState('')
  const [editNotes, edit] = useState(false)
  const [changeMembers, enable] = useState(false)
  const [c, update] = useState(emptyCard)
  const [error, fail] = useState('')
  const [direct, setDirect] = useState<DirectSelection>()
  const original = idx.links(cards[0])
  const common = cards.every((x) => {
    const source = idx.links(x)
    return source.series === original.series && source.type === original.type
  })
  const b = direct ? idx.links({ ...c, ...direct }) : target ? idx.get(target) : common ? original : undefined
  function resetEdits() {
    update(emptyCard())
    enable(false)
    fail('')
  }
  function submit() {
    const ids = new Set(cards.map((x) => x.id))
    const records = { ...data.records }
    const next = data.cards.map((x) => {
      if (!ids.has(x.id)) return x
      if (status) records[x.id] = withStatus(records[x.id] || emptyRecord(), status as Status)
      const card = { ...x, notes: editNotes ? notes : x.notes, values: { ...x.values, ...c.values } }
      if (changeMembers) {
        card.members = c.members
        card.all = c.all
      }
      if (direct) return defaults({ ...card, batch: '', ...direct }, undefined, idx)
      return target ? defaults(card, idx.get(target), idx) : card
    })
    const changed = next.filter((x) => ids.has(x.id))
    const error = changed.map((x) => cardError(x, idx)).find(Boolean)
    if (error) return fail(error)
    const unique = new Set(next.filter((x) => !ids.has(x.id)).map((x) => signature(x, idx)))
    const dup = changed.some((x) => {
      const key = signature(x, idx)
      if (unique.has(key)) return true
      unique.add(key)
      return false
    })
    show(
      <Confirm
        title="確認批次修改"
        ok="套用變更"
        action={async () => {
          if (await save({ ...data, cards: next, records }, '已更新 ' + cards.length + ' 張小卡')) {
            close()
            after()
          }
        }}
      >
        將更新 {cards.length} 張小卡。{direct ? '選取的小卡將不再指定批次。' : ''}
        {target || direct ? '更換卡類時會移除舊卡類的專屬欄位。' : ''}
        {dup ? '修改後可能出現重複小卡。' : ''}
      </Confirm>,
    )
  }
  return (
    <Modal title={'批次修改 · ' + cards.length + ' 張'} onOk={submit} error={error}>
      <div className="stack">
        <Toggle
          value={!!direct}
          onChange={(on) => {
            set('')
            setDirect(
              on ? { series: common ? original.series : '', type: common ? original.type : '' } : undefined,
            )
            resetEdits()
          }}
        >
          不指定批次，改用系列和卡類
        </Toggle>
        {direct ? (
          <DirectFields
            {...direct}
            change={(v) => {
              setDirect(v)
              resetEdits()
            }}
          />
        ) : (
          <BatchPick
            bulk
            value={target}
            change={(id) => {
              set(id)
              resetEdits()
            }}
          />
        )}
        {b?.group && (
          <>
            <Toggle value={changeMembers} onChange={enable}>
              重新指定成員
            </Toggle>
            {changeMembers && <Members group={b.group} c={c} change={(p) => update({ ...c, ...p })} />}
            {idx.fields(b).map((f) => (
              <CustomValue
                key={f.id}
                field={f}
                value={c.values[f.id] ?? ''}
                onChange={(v) => update({ ...c, values: { ...c.values, [f.id]: v } })}
              />
            ))}
          </>
        )}
        <Pick
          label="收藏狀態"
          options={statuses}
          placeholder="不變更"
          value={status}
          onChange={setStatus}
          clear
        />
        <Toggle value={editNotes} onChange={edit}>
          更新小卡備註
        </Toggle>
        {editNotes && <Input area label="小卡備註" value={notes} onChange={setNotes} />}
      </div>
    </Modal>
  )
}
