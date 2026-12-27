import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  ListFilter,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Type,
  WrapText,
  ZoomIn,
} from 'lucide-react'
import { contains, type Card, type Entity } from './model'
import { Confirm, IconBtn, Modal, Picture, SearchBox, Toggle, useApp } from './ui'
import { defaultSheet, restoreSheet, saveSheet, updateSheetTypes, type SheetDraft } from './sheetPresets'
import {
  captionKey,
  captionLines,
  defaultTypography,
  extraFields,
  headingFonts,
  labelFor,
  nameFields,
  renderSheet,
  rowsPerPage,
  themes,
  type CaptionPart,
  type HeadingFont,
  type SheetOptions,
} from './sheet'
import './sheet.css'

type Result = Awaited<ReturnType<typeof renderSheet>>
type SheetType = Pick<Entity, 'id' | 'name' | 'fields'> & { count: number }

const formats: Record<SheetOptions['label'], string> = {
  short: '通路與批次',
  main: '主要卡名',
  title: '完整卡名',
  withoutSeries: '完整卡名（系列名稱除外）',
  none: '不顯示卡名',
  custom: '自訂組合',
}

const batchParts = ['channel', 'batchName'] as const

function PercentageControl({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  min: number
  max: number
}) {
  const [draft, setDraft] = useState<string>()
  return (
    <>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        aria-valuetext={value + '%'}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
      <div className="sheet-percent">
        <input
          type="number"
          min={min}
          max={max}
          value={draft ?? value}
          aria-label={label + '百分比'}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setDraft(e.target.value)
            const n = e.target.valueAsNumber
            if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, Math.round(n))))
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onBlur={() => setDraft(undefined)}
        />
        <span>%</span>
      </div>
    </>
  )
}

function FontScale({
  label,
  value,
  onChange,
  face,
  onFace,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  face?: HeadingFont
  onFace?: (face: HeadingFont) => void
}) {
  return (
    <div className="sheet-scale">
      <span>{label}</span>
      {onFace ? (
        <select
          aria-label={label + '字型'}
          value={face}
          onChange={(e) => onFace(e.target.value as HeadingFont)}
        >
          {Object.keys(headingFonts).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      ) : (
        <small>全部小卡</small>
      )}
      <PercentageControl label={label + '字級'} min={50} max={200} value={value} onChange={onChange} />
    </div>
  )
}

function TextOptions({
  options,
  change,
  photosOnly,
  togglePhotosOnly,
}: {
  options: SheetOptions
  change: (patch: Partial<SheetOptions>) => void
  photosOnly: boolean
  togglePhotosOnly: () => void
}) {
  const { typography, showTitle, showSubtitle } = options
  const update = (patch: Partial<typeof typography>) => change({ typography: { ...typography, ...patch } })
  const captions = options.label !== 'none'
  const spacing = (key: 'titleLineSpacing' | 'subtitleLineSpacing' | 'headingSpacing', label: string) => {
    const between = key === 'headingSpacing'
    return (
      <div className="sheet-scale">
        <span className="sheet-spacing-label">{label}</span>
        <PercentageControl
          label={label}
          min={between ? 0 : 85}
          max={between ? 400 : 200}
          value={typography[key]}
          onChange={(value) => update({ [key]: value })}
        />
      </div>
    )
  }
  return (
    <>
      <div className="stack snug">
        <div className="row wrap sheet-heading-switches">
          <Toggle value={showTitle} onChange={(showTitle) => change({ showTitle })}>
            顯示標題
          </Toggle>
          <Toggle value={showSubtitle} onChange={(showSubtitle) => change({ showSubtitle })}>
            顯示次標題
          </Toggle>
          <button className="link" onClick={togglePhotosOnly}>
            {photosOnly ? '還原顯示設定' : '只留卡圖'}
          </button>
        </div>
        {showTitle && (
          <textarea
            aria-label="圖鑑標題"
            rows={1}
            placeholder="輸入圖鑑標題"
            maxLength={96}
            value={options.title}
            onChange={(e) => change({ title: e.target.value })}
          />
        )}
        {showSubtitle && (
          <textarea
            aria-label="圖鑑次標題"
            rows={1}
            placeholder="輸入次標題"
            maxLength={96}
            value={options.subtitle}
            onChange={(e) => change({ subtitle: e.target.value })}
          />
        )}
        {(showTitle || showSubtitle) && <small>按 Enter 換行。標題或次標題較長時，圖鑑會自動加寬。</small>}
      </div>
      {(showTitle || showSubtitle || captions) && (
        <div className="stack snug sheet-section">
          <div className="row between">
            <h3>文字樣式</h3>
            <button className="link" onClick={() => change({ typography: defaultTypography })}>
              <RotateCcw />
              重設樣式
            </button>
          </div>
          {showTitle && (
            <FontScale
              label="標題"
              value={typography.titleScale}
              onChange={(titleScale) => update({ titleScale })}
              face={typography.titleFont}
              onFace={(titleFont) => update({ titleFont })}
            />
          )}
          {showSubtitle && (
            <FontScale
              label="次標題"
              value={typography.subtitleScale}
              onChange={(subtitleScale) => update({ subtitleScale })}
              face={typography.subtitleFont}
              onFace={(subtitleFont) => update({ subtitleFont })}
            />
          )}
          {captions && (
            <FontScale
              label="卡名"
              value={typography.captionScale}
              onChange={(captionScale) => update({ captionScale })}
            />
          )}
          {captions && <small>卡名字級套用至所有小卡，換行時會按比例縮小。</small>}
          {showTitle && showSubtitle && spacing('headingSpacing', '標題與次標題間距')}
          {showTitle && options.title.trim().includes('\n') && spacing('titleLineSpacing', '標題行距')}
          {showSubtitle &&
            options.subtitle.trim().includes('\n') &&
            spacing('subtitleLineSpacing', '次標題行距')}
        </div>
      )}
    </>
  )
}

function TypePicker({
  types,
  included,
  count,
  change,
}: {
  types: SheetType[]
  included: Set<string>
  count: number
  change: (next: Set<string>) => void
}) {
  const [query, search] = useState('')
  const visible = types.filter((t) => contains(t.name, query))
  function toggle(id: string, checked: boolean) {
    const next = new Set(included)
    if (checked) next.add(id)
    else next.delete(id)
    change(next)
  }
  return (
    <div className="stack sheet-types">
      <div className="stack snug">
        <div className="row between wrap">
          <h3 aria-live="polite">
            已選 {included.size} / {types.length} 種，共 {count} 張
          </h3>
          <div className="row">
            <button
              className="link"
              disabled={included.size === types.length}
              onClick={() => change(new Set(types.map((t) => t.id)))}
            >
              全選
            </button>
            <button className="link" disabled={!included.size} onClick={() => change(new Set())}>
              全不選
            </button>
          </div>
        </div>
        <small>只收錄勾選的卡類，保留原本的小卡順序。</small>
      </div>
      {types.length > 8 && <SearchBox value={query} onChange={search} placeholder="搜尋卡類" />}
      <div className="sheet-type-list" role="group" aria-label="收錄卡類">
        {visible.map(({ id, name, count }) => (
          <div className="sheet-type" key={id}>
            <Toggle value={included.has(id)} onChange={(checked) => toggle(id, checked)}>
              <span>{name}</span>
              <small aria-hidden="true">{count} 張</small>
            </Toggle>
            {types.length > 1 && (
              <button
                className="link"
                aria-label={'只選' + name}
                disabled={included.size === 1 && included.has(id)}
                onClick={() => change(new Set([id]))}
              >
                只選
              </button>
            )}
          </div>
        ))}
        {!visible.length && <small>找不到符合的卡類</small>}
      </div>
    </div>
  )
}

function ContentOptions({
  types,
  included,
  options,
  change,
}: {
  types: SheetType[]
  included: Set<string>
  options: SheetOptions
  change: (patch: Partial<SheetOptions>) => void
}) {
  const fields = useMemo(
    () =>
      types
        .filter((t) => included.has(t.id))
        .flatMap((type) =>
          type.fields.map((f) => ({
            key: `field:${f.id}` as const,
            name: (included.size > 1 ? type.name + ' · ' : '') + f.name,
          })),
        ),
    [types, included],
  )
  const { parts } = options
  function preset(label: SheetOptions['label']) {
    const next = new Set<CaptionPart>()
    if (label === 'short' || label === 'title' || label === 'withoutSeries') {
      for (const k of batchParts) next.add(k)
    }
    if (label === 'short') next.add('fallback')
    if (label === 'title') next.add('series')
    if (label === 'main' || label === 'title' || label === 'withoutSeries') next.add('main')
    if (label === 'title' || label === 'withoutSeries') {
      for (const type of types) {
        for (const f of type.fields) if (f.inTitle) next.add(`field:${f.id}`)
      }
    }
    change({ label, parts: next })
  }
  function toggle(keys: readonly CaptionPart[], checked: boolean) {
    const next = new Set(parts)
    for (const k of keys) {
      if (checked) next.add(k)
      else next.delete(k)
    }
    if (next.has('main') || !batchParts.some((k) => next.has(k))) next.delete('fallback')
    change({ parts: next, label: next.size ? 'custom' : 'none' })
  }
  const field = (key: CaptionPart, label: string) => (
    <Toggle key={key} value={parts.has(key)} onChange={(v) => toggle([key], v)}>
      {label}
    </Toggle>
  )
  return (
    <>
      <div className="stack snug sheet-section">
        <h3>小卡資訊</h3>
        <div className="sheet-checks">
          <Toggle value={options.showType} onChange={(showType) => change({ showType })}>
            顯示卡類
          </Toggle>
          <Toggle value={options.member} onChange={(member) => change({ member })}>
            顯示成員
          </Toggle>
          <Toggle value={options.owned} onChange={(owned) => change({ owned })}>
            標記已收藏
          </Toggle>
          <Toggle value={options.back} onChange={(back) => change({ back })}>
            使用卡背
          </Toggle>
        </div>
      </div>
      <label className="field">
        卡片標籤
        <select value={options.label} onChange={(e) => preset(e.target.value as SheetOptions['label'])}>
          {Object.entries(formats).map(([id, text]) => (
            <option
              key={id}
              value={id}
              disabled={id === 'custom'}
              hidden={id === 'custom' && options.label !== 'custom'}
            >
              {text}
            </option>
          ))}
        </select>
      </label>
      <div className="sheet-fields stack snug">
        <div className="sheet-batch stack snug">
          <Toggle value={batchParts.some((k) => parts.has(k))} onChange={(v) => toggle(batchParts, v)}>
            批次
          </Toggle>
          <div className="sheet-checks">
            {field('channel', '通路')}
            {field('batchName', '批次名稱')}
          </div>
        </div>
        <div className="sheet-checks">
          {Object.entries(nameFields).map(([k, v]) => field(k as keyof typeof nameFields, v))}
        </div>
        {!parts.has('main') &&
          batchParts.some((k) => parts.has(k)) &&
          field('fallback', '無通路與批次名稱時顯示主要卡名')}
        {!!fields.length && (
          <details>
            <summary>
              卡類自訂欄位 <ChevronDown />
            </summary>
            <div className="stack snug">{fields.map((f) => field(f.key, f.name))}</div>
          </details>
        )}
        <details>
          <summary>
            更多資訊與個人紀錄 <ChevronDown />
          </summary>
          <div className="sheet-checks">
            {Object.entries(extraFields).map(([k, v]) => field(k as keyof typeof extraFields, v))}
          </div>
          <small>勾選的內容會出現在下載的圖片中。</small>
        </details>
      </div>
    </>
  )
}

function CaptionEditor({
  cards,
  offset,
  index,
  select,
  options,
  lines,
  change,
}: {
  cards: Card[]
  offset: number
  index: number
  select: (index: number) => void
  options: SheetOptions
  lines?: string[][]
  change: (patch: Partial<SheetOptions>) => void
}) {
  const { idx, data } = useApp()
  const input = useRef<HTMLTextAreaElement>(null)
  const labels = useMemo(
    () =>
      cards.map((c) => {
        const original = labelFor(idx, c, options.parts, data.records[c.id])
        return { original, key: captionKey(c, options), people: idx.people(c) }
      }),
    [cards, idx, options.parts, options.label, data.records],
  )
  const card = cards[index]
  const { original, key, people } = labels[index]
  const value = options.captionEdits.get(key) ?? original
  const edited = options.captionEdits.has(key)
  const sample = lines?.[index] ?? captionLines(value)
  function edit(next?: string) {
    select(index)
    const captionEdits = new Map(options.captionEdits)
    if (next === undefined) captionEdits.delete(key)
    else captionEdits.set(key, next)
    change({ captionEdits })
  }
  function insert() {
    const field = input.current!
    const pos = field.selectionStart
    edit(value.slice(0, pos) + '\n' + value.slice(field.selectionEnd))
    field.focus()
    requestAnimationFrame(() => field.setSelectionRange(pos + 1, pos + 1))
  }
  return (
    <div className="stack sheet-captions">
      <div className="stack snug">
        <div className="row between">
          <h3>自訂卡名與換行</h3>
          <small>{formats[options.label]}</small>
        </div>
        <small>點預覽選卡。修改只影響輸出卡名，原卡名會保留。</small>
      </div>
      <div className="row tight">
        <IconBtn title="上一張小卡" disabled={index === 0} onClick={() => select(index - 1)}>
          <ChevronLeft />
        </IconBtn>
        <select aria-label="選擇要編輯的小卡" value={index} onChange={(e) => select(Number(e.target.value))}>
          {labels.map((label, i) => (
            <option key={cards[i].id} value={i}>
              {offset + i + 1}.{' '}
              {options.captionEdits.has(label.key)
                ? '〔已調整〕'
                : (lines?.[i].length ?? 0) > 1
                  ? '〔多行〕'
                  : ''}
              {label.people} · {(options.captionEdits.get(label.key) ?? label.original).trim() || '無卡名'}
            </option>
          ))}
        </select>
        <IconBtn title="下一張小卡" disabled={index === cards.length - 1} onClick={() => select(index + 1)}>
          <ChevronRight />
        </IconBtn>
      </div>
      <div className="sheet-caption-sample">
        <Picture photo={options.back ? card.back : card.front} />
        <div>
          <small>
            {people} · 第 {offset + index + 1} 張
          </small>
          {sample.length ? sample.map((line, i) => <strong key={i}>{line}</strong>) : <span>不顯示卡名</span>}
          {edited && <small className="sheet-original">預設卡名　{original || '無卡名'}</small>}
        </div>
      </div>
      <div className="stack snug">
        <div className="row between">
          <label htmlFor="sheet-name">
            <strong>輸出卡名</strong>
          </label>
          <button className="link" disabled={!edited} onClick={() => edit()}>
            <RotateCcw />
            還原預設
          </button>
        </div>
        <textarea
          id="sheet-name"
          ref={input}
          rows={3}
          value={value}
          placeholder="輸入卡名，留空可隱藏這張的卡名"
          spellCheck={false}
          onFocus={() => select(index)}
          onChange={(e) => edit(e.target.value)}
        />
        <div className="row tight sheet-caption-tools">
          <button className="btn soft" onClick={insert}>
            <WrapText />
            插入換行
          </button>
          <button
            className="btn"
            disabled={sample.length < 2 && !value.includes('\n')}
            onClick={() => edit(captionLines(value).join(' '))}
          >
            合併為一行
          </button>
          <button className="link" disabled={!value} onClick={() => edit('')}>
            清空
          </button>
        </div>
        <small>按 Enter 換行，長行會縮字。留空可隱藏卡名。</small>
      </div>
    </div>
  )
}

const panels = [
  { id: 'layout', title: '版面設計', Icon: LayoutGrid },
  { id: 'types', title: '選擇卡類', Icon: ListFilter },
  { id: 'content', title: '顯示內容', Icon: SlidersHorizontal },
  { id: 'captions', title: '編輯卡名', Icon: Type },
] as const

// Writes replace the entire versioned library. Debounce edits and let an
// in-flight write finish before saving a newer draft against the new revision.
function useSheetSave(seriesId: string, draft: SheetDraft, defaults: SheetDraft) {
  const { data, save, busy, close } = useApp()
  const [saved, setSaved] = useState(draft)
  const [mode, request] = useState<'auto' | 'now' | 'close' | 'failed'>('auto')
  const pending = !!seriesId && saved !== draft
  useEffect(() => {
    if (!pending) return
    const flushHidden = () => {
      if (document.hidden) request((current) => (current === 'auto' ? 'now' : current))
    }
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    document.addEventListener('visibilitychange', flushHidden)
    window.addEventListener('beforeunload', warn)
    return () => {
      document.removeEventListener('visibilitychange', flushHidden)
      window.removeEventListener('beforeunload', warn)
    }
  }, [pending])
  useEffect(() => {
    if (!pending) {
      if (mode === 'close') close()
      return
    }
    if (busy || mode === 'failed') return
    const timer = window.setTimeout(
      async () => {
        const sheetPresets = { ...data.sheetPresets }
        if (draft === defaults) delete sheetPresets[seriesId]
        else sheetPresets[seriesId] = saveSheet(draft)
        if (await save({ ...data, sheetPresets })) {
          setSaved(draft)
          request((current) => (current === 'close' ? 'close' : 'auto'))
        } else request('failed')
      },
      mode === 'auto' ? 1200 : 0,
    )
    return () => window.clearTimeout(timer)
  }, [pending, busy, mode, data, draft, defaults, seriesId, save, close])
  return {
    pending,
    busy,
    failed: mode === 'failed',
    closing: mode === 'close',
    flush: () => {
      if (pending) request('now')
    },
    dismiss: () => (pending ? request('close') : close()),
  }
}

export function SheetDialog({ cards: source }: { cards: Card[] }) {
  const { idx, data, show: open, close } = useApp()
  const [{ seriesId, defaults, initial }] = useState(() => {
    const first = idx.links(source[0])
    const seriesId = source.every((c) => idx.links(c).series === first.series) ? first.series : ''
    const group = source.every((c) => idx.links(c).group === first.group)
    const defaults = defaultSheet(
      seriesId ? idx.name(seriesId) : group ? idx.name(first.group) : '我的小卡圖鑑',
    )
    const saved = seriesId && data.sheetPresets?.[seriesId]
    return { seriesId, defaults, initial: saved ? restoreSheet(saved) : defaults }
  })
  const [draft, setDraft] = useState(initial)
  const { preferences, beforePhotos } = draft
  const persistence = useSheetSave(seriesId, draft, defaults)
  const types = useMemo(() => {
    const counts = new Map<string, number>()
    for (const card of source) {
      const { type } = idx.links(card)
      counts.set(type, (counts.get(type) ?? 0) + 1)
    }
    return idx
      .list('type')
      .filter((t) => counts.has(t.id))
      .map((t) => ({ ...t, count: counts.get(t.id)! }))
  }, [source, idx])
  const [included, include] = useState(() => {
    const ids = types.map((t) => t.id)
    const allowed = new Set(initial.typeIds ?? ids)
    const selected = ids.filter((id) => allowed.has(id))
    // A narrower batch may have no types in common with the last export.
    return new Set(selected.length ? selected : ids)
  })
  // Filter the current selection once, before pagination, caption editing and export.
  const cards = useMemo(() => source.filter((c) => included.has(idx.links(c).type)), [source, included, idx])
  const maxColumns = Math.max(1, Math.min(cards.length, 12))
  const autoColumns = Math.min(10, Math.round(Math.sqrt(Math.max(1, cards.length) * 1.2)))
  const columns = Math.min(maxColumns, preferences.columns ?? autoColumns)
  const options = useMemo(() => ({ ...preferences, columns }), [preferences, columns])
  const [page, go] = useState(0)
  const [attempt, retry] = useState(0)
  const [progress, update] = useState(0)
  const [error, fail] = useState('')
  const [preview, show] = useState<
    Result & { url: string; cards: Card[]; options: SheetOptions; attempt: number }
  >()
  const [packing, pack] = useState(0)
  const [panel, setPanel] = useState<(typeof panels)[number]['id']>('layout')
  const [selected, select] = useState<number>()
  const [lines, setLines] = useState<string[][]>()
  const size = options.columns * rowsPerPage
  const total = Math.ceil(cards.length / size)
  const current = useMemo(() => cards.slice(page * size, (page + 1) * size), [cards, size, page])
  const result =
    preview?.cards === current && preview.options === options && preview.attempt === attempt
      ? preview
      : undefined
  const editing = panel === 'captions' && options.label !== 'none'
  const index = selected ?? Math.max(0, lines?.findIndex((row) => row.length > 1) ?? -1)
  const name = ((options.showTitle && options.title.trim()) || '小卡圖鑑')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/[\\/:*?"<>|]/g, '_')
  const suffix = (i: number) => (total > 1 ? '-' + String(i + 1).padStart(2, '0') : '')
  function changePage(next: number) {
    select(undefined)
    setLines(undefined)
    go(next)
  }
  function changeTypes(next: Set<string>) {
    include(next)
    if (seriesId && next.size) {
      const all = new Set<string>()
      for (const card of data.cards) {
        const links = idx.links(card)
        if (links.series === seriesId) all.add(links.type)
      }
      const typeIds = updateSheetTypes(all, new Set(types.map((t) => t.id)), next, draft.typeIds)
      setDraft({ ...draft, typeIds })
    }
    changePage(0)
    show(undefined)
  }
  function change(patch: Partial<SheetOptions>) {
    if (patch.columns && patch.columns !== options.columns) go(0)
    if (patch.columns || patch.parts) select(undefined)
    setLines(undefined)
    setDraft({ ...draft, preferences: { ...preferences, ...patch }, beforePhotos: undefined })
  }
  function togglePhotosOnly() {
    if (beforePhotos) {
      setDraft({ ...draft, preferences: beforePhotos, beforePhotos: undefined })
      setLines(undefined)
      select(undefined)
      return
    }
    change({
      showPhoto: true,
      showTitle: false,
      showSubtitle: false,
      showType: false,
      member: false,
      label: 'none',
      parts: new Set(),
      owned: false,
      placeholder: false,
      ornaments: false,
      frame: false,
    })
    setDraft((next) => ({ ...next, beforePhotos: preferences }))
  }
  function resetSheet() {
    open(
      <Confirm
        title="重設系列圖鑑設定"
        ok="確認重設"
        action={() => {
          setDraft(defaults)
          include(new Set(types.map((t) => t.id)))
          changePage(0)
          show(undefined)
          setPanel('layout')
        }}
      >
        將清除這個系列的版面、卡類篩選及所有自訂輸出卡名。原本的小卡資料會保留。
      </Confirm>,
    )
  }
  // Keep the last image visible while typing, but only offer the current result for download.
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url)
    },
    [preview],
  )
  useEffect(() => {
    fail('')
    update(0)
    if (!current.length) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const image = await renderSheet(
          current,
          idx,
          data.records,
          options,
          controller.signal,
          update,
          setLines,
        )
        if (controller.signal.aborted) return
        show({ ...image, url: URL.createObjectURL(image.blob), cards: current, options, attempt })
      } catch (e) {
        if (!controller.signal.aborted) fail(e instanceof Error ? e.message : '製作失敗，請再試一次。')
      }
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [current, idx, data.records, options, attempt])

  function zoom() {
    if (!result) return
    open(
      <Modal wide title="放大圖鑑">
        <img
          className="sheet-large"
          src={result.url}
          alt="圖鑑大圖"
          style={{ width: Math.min(result.width, Math.max(650, options.columns * 150)) }}
        />
      </Modal>,
    )
  }
  async function downloadAll() {
    if (!result || packing) return
    persistence.flush()
    pack(1)
    fail('')
    try {
      const { ZipWriter, BlobWriter, BlobReader } = await import('@zip.js/zip.js')
      const zip = new ZipWriter(new BlobWriter('application/zip'), { level: 0, useWebWorkers: false })
      for (let i = 0; i < total; i++) {
        pack(i + 1)
        const image =
          i === page
            ? result
            : await renderSheet(
                cards.slice(i * size, (i + 1) * size),
                idx,
                data.records,
                options,
                new AbortController().signal,
                () => {},
              )
        if (image.failed) throw Error('第 ' + (i + 1) + ' 頁有圖片載入失敗，請檢查連線後重試。')
        await zip.add(name + suffix(i) + '.png', new BlobReader(image.blob))
      }
      const a = document.createElement('a')
      a.href = URL.createObjectURL(await zip.close())
      a.download = name + '.zip'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    } catch (e) {
      fail(e instanceof Error ? e.message : '下載失敗，請改為逐頁下載。')
    } finally {
      pack(0)
    }
  }
  return (
    <Modal
      title="製作圖鑑"
      wide
      error={error}
      busy={!!packing || persistence.closing}
      onDismiss={persistence.dismiss}
      extra={
        <>
          {seriesId ? (
            <div className="sheet-preset">
              <small role="status">
                {persistence.failed
                  ? '系列設定未儲存'
                  : persistence.busy || persistence.closing
                    ? '正在儲存系列設定…'
                    : persistence.pending
                      ? '等待自動儲存'
                      : draft === defaults
                        ? '此系列會自動儲存設定'
                        : draft === initial
                          ? '已沿用上次的系列設定'
                          : '系列設定已儲存'}
              </small>
              {persistence.failed ? (
                <>
                  <button className="link" onClick={persistence.flush}>
                    重試儲存
                  </button>
                  <button className="link red" disabled={!!packing} onClick={() => close()}>
                    不儲存並關閉
                  </button>
                </>
              ) : (
                <button
                  className="link"
                  disabled={!!packing || persistence.busy || persistence.closing}
                  onClick={resetSheet}
                >
                  <RotateCcw />
                  重設系列設定
                </button>
              )}
            </div>
          ) : (
            <small className="sheet-preset">跨系列製作，設定僅套用本次</small>
          )}
          {total > 1 && (
            <button disabled={!result || !!packing || !!result.failed} className="btn" onClick={downloadAll}>
              {packing ? '製作中 ' + packing + ' / ' + total : '全部下載 ZIP'}
            </button>
          )}
          {result && !packing ? (
            <a
              className="btn primary"
              href={result.url}
              download={name + suffix(page) + '.png'}
              onClick={persistence.flush}
            >
              <Download />
              {total > 1 ? '下載本頁 PNG' : '下載 PNG'}
            </a>
          ) : (
            <button className="btn primary" disabled>
              <Download />
              下載 PNG
            </button>
          )}
        </>
      }
    >
      <div className="sheet-editor">
        <div className="sheet-preview">
          <div className="sheet-paper">
            {preview && (result || !error) && (
              <div
                className="sheet-print"
                style={{
                  aspectRatio: preview.width / preview.height,
                  width: 'min(100cqw, ' + (100 * preview.width) / preview.height + 'cqh)',
                }}
              >
                <img src={preview.url} alt={result ? '圖鑑預覽' : ''} />
                {editing &&
                  preview.cards === current &&
                  preview.spots.map((spot, i) => (
                    <button
                      key={current[i].id}
                      aria-label={'編輯第 ' + (page * size + i + 1) + ' 張卡名'}
                      aria-pressed={index === i}
                      style={spot}
                      disabled={!!packing}
                      tabIndex={-1}
                      className="sheet-spot"
                      onClick={() => select(i)}
                    />
                  ))}
                {!editing && result && (
                  <button className="sheet-enlarge" aria-label="放大圖鑑" onClick={zoom} />
                )}
              </div>
            )}
            {!cards.length && (
              <div className="sheet-loading" role="status">
                <strong>請至少勾選一種卡類</strong>
                {panel !== 'types' && (
                  <button className="link center" onClick={() => setPanel('types')}>
                    前往選擇卡類
                  </button>
                )}
              </div>
            )}
            {!!cards.length && !result && (!preview || error) && (
              <div className="sheet-loading" role="status">
                <strong>{error ? '預覽失敗' : '正在製作圖鑑'}</strong>
                {!error && <progress max={current.length} value={progress} />}
              </div>
            )}
            {result && (
              <IconBtn title={editing ? '放大圖鑑' : '放大預覽'} onClick={zoom}>
                <ZoomIn />
              </IconBtn>
            )}
          </div>
          <div className="sheet-meta row between wrap">
            <small>
              {cards.length} 張小卡{included.size < types.length && ' · 已篩選卡類'}
              {result ? ' · ' + result.width + ' × ' + result.height + ' px' : ''}
              {preview && !result && !error && <span role="status"> · 更新預覽中…</span>}
            </small>
            {(['price', 'date', 'personal', 'notes'] as const).some((part) => options.parts.has(part)) && (
              <small className="red">已勾選個人紀錄或備註，分享前請確認。</small>
            )}
            {total > 1 && (
              <div className="row tight">
                <IconBtn title="上一頁" disabled={!!packing || !page} onClick={() => changePage(page - 1)}>
                  <ChevronLeft />
                </IconBtn>
                <b>
                  {page + 1} / {total}
                </b>
                <IconBtn
                  title="下一頁"
                  disabled={!!packing || page === total - 1}
                  onClick={() => changePage(page + 1)}
                >
                  <ChevronRight />
                </IconBtn>
              </div>
            )}
            {!!result?.missing && (
              <small>
                本頁有 {result.missing} 張缺少{options.back ? '背面' : '正面'}圖片，已保留位置。
              </small>
            )}
            {(!!result?.failed || error) && (
              <button className="link red" disabled={!!packing} onClick={() => retry(attempt + 1)}>
                <RefreshCw />
                {result?.failed ? result.failed + ' 張載入失敗，' : ''}重新製作
              </button>
            )}
          </div>
        </div>
        <fieldset className="sheet-options" disabled={!!packing || persistence.closing}>
          <div className="sheet-tabs" role="group" aria-label="圖鑑設定">
            {panels.map(({ id, title, Icon }) => (
              <button
                key={id}
                aria-pressed={panel === id}
                disabled={id === 'captions' && !cards.length}
                onClick={() => setPanel(id)}
              >
                <Icon size={17} />
                {title}
              </button>
            ))}
          </div>
          <div className="sheet-panel" key={panel}>
            {panel === 'captions' &&
              (options.label === 'none' ? (
                <div className="stack snug">
                  <h3>目前已隱藏卡名</h3>
                  <button
                    className="btn soft"
                    onClick={() => change({ label: 'main', parts: new Set<CaptionPart>(['main']) })}
                  >
                    顯示主要卡名並編輯
                  </button>
                </div>
              ) : (
                <CaptionEditor
                  cards={current}
                  offset={page * size}
                  index={index}
                  select={select}
                  options={options}
                  lines={lines}
                  change={change}
                />
              ))}
            {panel === 'types' && (
              <TypePicker types={types} included={included} count={cards.length} change={changeTypes} />
            )}
            {panel === 'content' && (
              <ContentOptions types={types} included={included} options={options} change={change} />
            )}
            {panel === 'layout' && (
              <div className="stack sheet-layout">
                <TextOptions
                  options={options}
                  change={change}
                  photosOnly={!!beforePhotos}
                  togglePhotosOnly={togglePhotosOnly}
                />
                <label className="field">
                  <span className="row between">
                    每排張數<b>{options.columns} 張</b>
                  </span>
                  <input
                    type="range"
                    aria-label="每排張數"
                    min="1"
                    max={maxColumns}
                    value={options.columns}
                    disabled={cards.length <= 1}
                    onChange={(e) => change({ columns: Number(e.target.value) })}
                  />
                </label>
                <div className="field">
                  <span>配色</span>
                  <div className="sheet-palettes">
                    {themes.map((t, i) => (
                      <button
                        key={t.name}
                        aria-pressed={options.theme === i}
                        onClick={() => change({ theme: i })}
                      >
                        <span
                          style={{
                            background:
                              'linear-gradient(140deg,' + t.top + ',' + t.mid + ',' + t.bottom + ')',
                          }}
                        />
                        {t.name}
                        {options.theme === i && <Check size={14} />}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="stack snug sheet-section">
                  <h3>卡圖與裝飾</h3>
                  <div className="sheet-checks">
                    <Toggle value={options.showPhoto} onChange={(showPhoto) => change({ showPhoto })}>
                      顯示卡圖
                    </Toggle>
                    <Toggle value={options.placeholder} onChange={(placeholder) => change({ placeholder })}>
                      缺圖提示文字
                    </Toggle>
                    <Toggle value={options.frame} onChange={(frame) => change({ frame })}>
                      彩色外框
                    </Toggle>
                    <Toggle value={options.ornaments} onChange={(ornaments) => change({ ornaments })}>
                      裝飾圖案
                    </Toggle>
                  </div>
                </div>
              </div>
            )}
          </div>
        </fieldset>
      </div>
    </Modal>
  )
}
