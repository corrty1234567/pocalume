import { useState, type ReactNode } from 'react'
import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import {
  categories,
  emptyEntity,
  entityError,
  fieldTypes,
  impact,
  kinds,
  move,
  reconcile,
  replaceEntity,
  sameBatch,
  splitList,
  uid,
  type Entity,
  type Field,
  type Kind,
  type Library,
} from './model'
import { Arrows, Confirm, EntityPick, IconBtn, Input, Modal, Pick, Toggle, useApp } from './ui'
import { ImageField } from './images'

export function CustomValue({
  field: f,
  value,
  onChange,
  initial = false,
  optional = false,
}: {
  field: Field
  value: string
  onChange: (s: string) => void
  initial?: boolean
  optional?: boolean
}) {
  const label = initial ? '預設值' : f.name
  const required = !initial && !optional && f.required
  const vals = value ? value.split('\n') : []
  return (
    <div className="stack snug">
      {f.type === 'multi' ? (
        <div className="field">
          <span>
            {label}
            {required && <em> *</em>}
          </span>
          <div className="row wrap">
            {vals.map((v) => (
              <button
                key={v}
                className="pill active"
                onClick={() => onChange(vals.filter((s) => s !== v).join('\n'))}
              >
                {v} ×
              </button>
            ))}
            <Pick
              label={label}
              compact
              options={f.options.filter((v) => !vals.includes(v))}
              value=""
              onChange={(v) => onChange([...vals, v].join('\n'))}
            />
          </div>
        </div>
      ) : f.type === 'single' ? (
        <Pick label={label} options={f.options} value={value} required={required} onChange={onChange} clear />
      ) : (
        <Input
          label={label}
          required={required}
          value={value}
          type={f.type}
          area={f.type === 'long'}
          onChange={onChange}
        />
      )}
      {!initial && f.help && <small>{f.help}</small>}
    </div>
  )
}
function FieldEditor({
  field: f,
  update,
  controls,
}: {
  field: Field
  update: (p: Partial<Field>) => void
  controls: ReactNode
}) {
  return (
    <details open className="panel">
      <summary>
        <ChevronDown size={16} />
        {f.name || '新欄位'}
      </summary>
      <div className="stack">
        <div className="cols">
          <Input label="欄位名稱" required value={f.name} onChange={(name) => update({ name })} />
          <Pick
            label="填寫方式"
            options={Object.entries(fieldTypes).map(([id, name]) => ({ id, name }))}
            value={f.type}
            onChange={(type) => update({ type: type as Field['type'], initial: '' })}
          />
        </div>
        <Input label="填寫說明" value={f.help} onChange={(help) => update({ help })} />
        {['single', 'multi'].includes(f.type) && (
          <ListInput label="選項" items={f.options} change={(options) => update({ options })} />
        )}
        <CustomValue initial field={f} value={f.initial} onChange={(initial) => update({ initial })} />
        <div className="row wrap">
          <Toggle value={f.required} onChange={(required) => update({ required })}>
            必填
          </Toggle>
          <Toggle value={f.visible} onChange={(visible) => update({ visible })}>
            顯示於詳情
          </Toggle>
          <Toggle value={f.inTitle} onChange={(inTitle) => update({ inTitle })}>
            納入卡名
          </Toggle>
        </div>
        {controls}
      </div>
    </details>
  )
}
function ListInput({
  label,
  items,
  change,
}: {
  label: string
  items: string[]
  change: (items: string[]) => void
}) {
  const [text, set] = useState(items.join('、'))
  return (
    <Input
      label={label}
      value={text}
      placeholder="以逗號或頓號分隔"
      onChange={(s) => {
        set(s)
        change(splitList(s))
      }}
    />
  )
}
type Props = {
  kind: Kind
  initial?: Entity
  copy?: boolean
  group?: string
  series?: string
  after?: (e: Entity) => void
}
export function EntityForm({ kind, initial, copy, group = '', series = '', after }: Props) {
  const { data, idx, show, save, close } = useApp()
  const editing = initial && !copy
  const [e, set] = useState<Entity>(() =>
    editing
      ? initial
      : {
          ...emptyEntity(kind),
          group,
          series,
          ...(copy ? { ...initial, id: uid(), name: '' } : {}),
          order: (idx.list(kind).at(-1)?.order ?? -1) + 1,
        },
  )
  const [error, fail] = useState('')
  function patch(p: Partial<Entity>) {
    set((old) => ({ ...old, ...p }))
    fail('')
  }
  const fields = (fields: Field[]) => patch({ fields })
  const select = (k: Kind, id: string) => {
    if (k === 'type' && e.type !== id) patch({ type: id, fieldDefaults: {} })
    else patch(k === 'group' ? { group: id, series: '' } : { [k]: id })
  }
  function rel(k: 'group' | 'series' | 'channel' | 'type') {
    return (
      <EntityPick
        kind={k}
        value={e[k]}
        filter={(r) => k !== 'series' || r.group === e.group}
        required={k !== 'channel'}
        clear={k === 'channel'}
        onChange={(id) => select(k, id)}
        add={() =>
          show(
            <EntityForm
              kind={k}
              group={k === 'series' ? e.group : ''}
              after={(r) => (k === 'series' ? patch({ group: r.group, series: r.id }) : select(k, r.id))}
            />,
          )
        }
      />
    )
  }
  async function commit(lib: Library, entity: Entity) {
    if (await save(lib, kinds[kind] + '已儲存')) {
      close()
      after?.(entity)
    }
  }
  function submit() {
    const entity = {
      ...e,
      name: e.name.trim(),
      short: e.short.trim(),
      fields: e.fields.map((f) => ({ ...f, name: f.name.trim() })),
    }
    const error = entityError(entity, idx)
    if (error) return fail(error)
    const entities = editing
      ? data.entities.map((r) => (r.id === e.id ? entity : r))
      : [...data.entities, entity]
    let lib: Library
    try {
      lib = reconcile({ ...data, entities })
    } catch (err) {
      return fail((err as Error).message)
    }
    const dup = kind === 'batch' && idx.list('batch').some((r) => sameBatch(entity, r))
    const changed =
      editing &&
      (data.cards.some((c, i) =>
        Object.keys(c.values).some((key) => c.values[key] && !Object.hasOwn(lib.cards[i].values, key)),
      ) ||
        data.entities.some((x, i) =>
          Object.entries(x.fieldDefaults ?? {}).some(
            ([id, v]) => v && !Object.hasOwn(lib.entities[i].fieldDefaults ?? {}, id),
          ),
        ))
    if (dup || changed)
      show(
        <Confirm
          title={dup ? '可能有重複批次' : '確認修改欄位'}
          ok="仍要儲存"
          action={() => commit(lib, entity)}
        >
          {dup ? '已有相同團體、系列、通路、卡類與名稱的批次。' : ''}
          {changed ? '變更後會移除部分小卡或批次原有的自訂欄位內容。建議先匯出備份。' : ''}
        </Confirm>,
      )
    else void commit(lib, entity)
  }
  return (
    <Modal title={(copy ? '複製' : editing ? '編輯' : '新增') + kinds[kind]} onOk={submit} error={error}>
      <div className="stack">
        {['member', 'series', 'batch'].includes(kind) && rel('group')}
        {kind === 'batch' && (
          <>
            {rel('series')}
            <div className="cols">
              {rel('channel')}
              {rel('type')}
            </div>
            {idx.fields(e).length > 0 && (
              <section className="panel stack">
                <div>
                  <h3>卡類自訂欄位</h3>
                  <small>
                    新小卡會自動帶入這些值，每張都能再修改。必填欄位可留到新增小卡時再填。已儲存的小卡不受影響。
                  </small>
                </div>
                {idx.fields(e).map((f) => (
                  <CustomValue
                    key={f.id}
                    field={f}
                    optional
                    value={e.fieldDefaults?.[f.id] ?? f.initial}
                    onChange={(v) => patch({ fieldDefaults: { ...e.fieldDefaults, [f.id]: v } })}
                  />
                ))}
              </section>
            )}
          </>
        )}
        <Input
          label={kind === 'batch' ? '批次名稱（選填）' : kinds[kind] + '名稱'}
          required={kind !== 'batch'}
          value={e.name}
          onChange={(name) => patch({ name })}
        />
        {['group', 'member', 'channel'].includes(kind) && (
          <ListInput
            label={kind === 'member' ? '別稱或暱稱' : '別稱或簡寫'}
            items={e.aliases}
            change={(aliases) => patch({ aliases })}
          />
        )}
        {kind === 'channel' && (
          <Input
            label="主要簡寫"
            placeholder="卡名優先使用，保留大小寫"
            value={e.short}
            onChange={(short) => patch({ short })}
          />
        )}
        {kind === 'series' && (
          <div className="cols">
            <Pick
              label="系列分類"
              required
              options={categories}
              value={e.category}
              onChange={(category) => patch({ category })}
            />
            <Input label="發行日期" type="date" value={e.date} onChange={(date) => patch({ date })} />
          </div>
        )}
        {kind === 'type' && (
          <>
            <h3>自訂欄位</h3>
            {e.fields.map((f, i) => (
              <FieldEditor
                key={f.id}
                field={f}
                update={(p) => fields(e.fields.map((x) => (x.id === f.id ? { ...x, ...p } : x)))}
                controls={
                  <div className="row between">
                    <Arrows i={i} total={e.fields.length} onMove={(by) => fields(move(e.fields, i, by))} />
                    <IconBtn title="移除欄位" onClick={() => fields(e.fields.filter((x) => x.id !== f.id))}>
                      <Trash2 />
                    </IconBtn>
                  </div>
                }
              />
            ))}
            <button
              className="btn soft"
              onClick={() =>
                fields([
                  ...e.fields,
                  {
                    id: uid(),
                    name: '',
                    help: '',
                    type: 'text',
                    initial: '',
                    required: false,
                    visible: true,
                    inTitle: false,
                    options: [],
                  },
                ])
              }
            >
              <Plus />
              新增自訂欄位
            </button>
          </>
        )}
        {['series', 'batch'].includes(kind) && (
          <Input label="說明" area value={e.notes} onChange={(notes) => patch({ notes })} />
        )}
        {['member', 'series', 'group', 'batch'].includes(kind) && (
          <ImageField value={e.image} onChange={(image) => patch({ image })} />
        )}
        {kind === 'batch' && (
          <div className="preview">
            完整名稱<b>{idx.label(e)}</b>
          </div>
        )}
      </div>
    </Modal>
  )
}
export function DeleteEntity({ entity: e, after }: { entity: Entity; after?: () => void }) {
  const { data, idx, save, close } = useApp()
  const [to, set] = useState(e.kind === 'batch' ? '-' : '')
  const [error, fail] = useState('')
  const info = impact(data, e)
  const choices = idx.menu(e.kind).filter((x) => x.id !== e.id && (!e.group || e.group === x.group))
  async function remove() {
    if (info.used && !to) return fail('請選擇替代資料，或先新增相同類別的資料。')
    try {
      const next = replaceEntity(data, e, to === '-' ? '' : to)
      if (await save(next, '已刪除' + kinds[e.kind])) {
        close()
        after?.()
      }
    } catch (err) {
      fail((err as Error).message)
    }
  }
  return (
    <Modal
      title={'刪除' + kinds[e.kind]}
      error={error}
      ok={info.used && to !== '-' ? '重新指定並刪除' : '刪除'}
      danger
      onOk={remove}
    >
      <div className="stack">
        <h3>{idx.label(e)}</h3>
        <p>
          影響 {info.batches} 個批次、{info.cards} 張小卡{e.kind === 'group' ? '，以及旗下的成員與系列' : ''}
          。此操作無法復原。
        </p>
        {info.used && (
          <>
            {e.kind === 'batch' && to === '-' ? (
              <p>小卡會保留原系列、卡類、照片和收藏紀錄，並解除批次與通路關聯。</p>
            ) : (
              <p>請重新指定關聯資料。更換卡類時，舊卡類的專屬欄位將一併移除。</p>
            )}
            <Pick
              label={'替代' + kinds[e.kind]}
              value={to}
              onChange={set}
              options={[
                ...(e.kind === 'batch' ? [{ id: '-', name: '不指定批次，保留系列和卡類' }] : []),
                ...choices.map((x) => ({ id: x.id, name: idx.label(x) })),
                ...(e.kind === 'channel' ? [{ id: '-', name: '無通路' }] : []),
              ]}
            />
          </>
        )}
      </div>
    </Modal>
  )
}
