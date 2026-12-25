import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  WrapText,
  ZoomIn,
} from 'lucide-react'
import type { Card } from './model'
import { IconBtn, Modal, Picture, Toggle, useApp } from './ui'
import {
  captionKey,
  extraFields,
  labelFor,
  nameFields,
  renderSheet,
  rowsPerPage,
  themes,
  type CaptionPart,
  type SheetOptions,
} from './sheet'
import './sheet.css'

type Result = Awaited<ReturnType<typeof renderSheet>>

const formats: Record<SheetOptions['label'], string> = {
  short: '通路與批次',
  main: '主要卡名',
  title: '完整卡名',
  withoutSeries: '完整卡名（系列名稱除外）',
  none: '不顯示卡名',
  custom: '自訂組合',
}

const batchParts = ['channel', 'batchName'] as const

function ContentOptions({
  cards,
  options,
  change,
}: {
  cards: Card[]
  options: SheetOptions
  change: (patch: Partial<SheetOptions>) => void
}) {
  const { idx } = useApp()
  const fields = useMemo(() => {
    const types = new Set(cards.map((c) => idx.links(c).type))
    return [...types].flatMap((type) =>
      (idx.get(type)?.fields ?? []).map((f) => ({
        key: `field:${f.id}` as const,
        name: (types.size > 1 ? idx.name(type) + ' · ' : '') + f.name,
        inTitle: f.inTitle,
      })),
    )
  }, [cards, idx])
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
      for (const f of fields) if (f.inTitle) next.add(f.key)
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
  options,
  lines,
  change,
  done,
}: {
  cards: Card[]
  offset: number
  options: SheetOptions
  lines?: string[][]
  change: (patch: Partial<SheetOptions>) => void
  done: () => void
}) {
  const { idx, data } = useApp()
  const input = useRef<HTMLTextAreaElement>(null)
  const [selected, select] = useState<number>()
  const [warning, warn] = useState(false)
  const labels = useMemo(
    () => cards.map((c) => labelFor(idx, c, options.parts, data.records[c.id])),
    [cards, idx, options.parts, data.records],
  )
  const index = selected ?? Math.max(0, lines?.findIndex((row) => row.length > 1) ?? -1)
  const card = cards[index]
  const original = labels[index]
  const key = captionKey(card, original, options.label)
  const value = options.breaks.get(key) ?? original
  function pick(i: number) {
    select(i)
    warn(false)
  }
  function edit(next?: string) {
    pick(index)
    if (next !== undefined && next.replace(/\s/g, '') !== original.replace(/\s/g, '')) {
      warn(true)
      return
    }
    const breaks = new Map(options.breaks)
    if (next === undefined) breaks.delete(key)
    else breaks.set(key, next)
    change({ breaks })
  }
  function insert() {
    const field = input.current!
    const pos = field.selectionStart
    edit(value.slice(0, pos) + '\n' + value.slice(pos))
    field.focus()
    requestAnimationFrame(() => field.setSelectionRange(pos + 1, pos + 1))
  }
  return (
    <div className="stack sheet-breaks">
      <div className="row between">
        <strong>自訂卡名換行</strong>
        <button className="link" onClick={done}>
          <Check />
          完成
        </button>
      </div>
      <div className="row tight">
        <IconBtn title="上一張小卡" disabled={index === 0} onClick={() => pick(index - 1)}>
          <ChevronLeft />
        </IconBtn>
        <select aria-label="選擇要換行的小卡" value={index} onChange={(e) => pick(Number(e.target.value))}>
          {cards.map((c, i) => (
            <option key={c.id} value={i}>
              {offset + i + 1}.{' '}
              {options.breaks.has(captionKey(c, labels[i], options.label))
                ? '〔已調整〕'
                : (lines?.[i].length ?? 0) > 1
                  ? '〔多行〕'
                  : ''}
              {idx.people(c)} · {labels[i] || '無卡名'}
            </option>
          ))}
        </select>
        <IconBtn title="下一張小卡" disabled={index === cards.length - 1} onClick={() => pick(index + 1)}>
          <ChevronRight />
        </IconBtn>
      </div>
      <div className="sheet-caption-sample">
        <Picture photo={options.back ? card.back : card.front} />
        <div>
          <small>
            {idx.people(card)} · 第 {offset + index + 1} 張
          </small>
          {lines?.[index]?.map((line, i) => (
            <strong key={i}>{line}</strong>
          ))}
          {!lines && <span>更新預覽中…</span>}
        </div>
      </div>
      <label className="field">
        <span>卡名換行位置</span>
        <textarea
          ref={input}
          rows={3}
          value={value}
          disabled={!original}
          placeholder="此格式沒有卡名"
          spellCheck={false}
          onFocus={() => select(index)}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      <div className="row between">
        <button className="btn soft" onClick={insert} disabled={!original}>
          <WrapText />
          插入換行
        </button>
        <button className="link" disabled={!options.breaks.has(key)} onClick={() => edit()}>
          還原預設
        </button>
      </div>
      {warning && (
        <small className="sync-warn" role="alert">
          只能調整空格和換行，請保留卡名文字。
        </small>
      )}
      <small>
        點選文字中間按 Enter 或「插入換行」。過長的行會縮字。只套用到這次圖鑑的「{formats[options.label]}
        」，原卡名不會更動。
      </small>
    </div>
  )
}

export function SheetDialog({ cards }: { cards: Card[] }) {
  const { idx, data, show: open } = useApp()
  const [options, set] = useState<SheetOptions>(() => {
    const first = idx.links(cards[0])
    const series = cards.every((c) => idx.links(c).series === first.series)
    const group = cards.every((c) => idx.links(c).group === first.group)
    return {
      title: series ? idx.name(first.series) : group ? idx.name(first.group) : '我的小卡圖鑑',
      showTitle: true,
      frame: true,
      ornaments: true,
      placeholder: true,
      showType: true,
      showPhoto: true,
      theme: 0,
      columns: Math.min(10, Math.round(Math.sqrt(cards.length * 1.2))),
      label: 'short',
      parts: new Set<CaptionPart>([...batchParts, 'fallback']),
      breaks: new Map(),
      member: false,
      owned: false,
      back: false,
    }
  })
  const [page, go] = useState(0)
  const [attempt, retry] = useState(0)
  const [progress, update] = useState(0)
  const [error, fail] = useState('')
  const [result, show] = useState<Result & { url: string }>()
  const [packing, pack] = useState(0)
  const [editing, edit] = useState(false)
  const [beforePhotos, remember] = useState<SheetOptions>()
  const [lines, setLines] = useState<string[][]>()
  const size = options.columns * rowsPerPage
  const total = Math.ceil(cards.length / size)
  const current = useMemo(() => cards.slice(page * size, (page + 1) * size), [cards, size, page])
  const name = ((options.showTitle && options.title.trim()) || '小卡圖鑑').replace(/[\\/:*?"<>|]/g, '_')
  const suffix = (i: number) => (total > 1 ? '-' + String(i + 1).padStart(2, '0') : '')
  function changePage(next: number) {
    show(undefined)
    setLines(undefined)
    go(next)
  }
  function change(patch: Partial<SheetOptions>) {
    if (patch.columns && patch.columns !== options.columns) go(0)
    remember(undefined)
    setLines(undefined)
    set({ ...options, ...patch })
    show(undefined)
  }
  function togglePhotosOnly() {
    if (beforePhotos) {
      change(beforePhotos)
      return
    }
    change({
      showPhoto: true,
      showTitle: false,
      showType: false,
      member: false,
      label: 'none',
      parts: new Set(),
      owned: false,
      placeholder: false,
      ornaments: false,
      frame: false,
    })
    remember(options)
  }
  useEffect(() => {
    const controller = new AbortController()
    let url = ''
    show(undefined)
    fail('')
    update(0)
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
        url = URL.createObjectURL(image.blob)
        show({ ...image, url })
      } catch (e) {
        if (!controller.signal.aborted) fail(e instanceof Error ? e.message : '製作失敗，請再試一次。')
      }
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [current, idx, data.records, options, attempt])

  async function downloadAll() {
    if (!result || packing) return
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
      busy={!!packing}
      extra={
        <>
          {total > 1 && (
            <button disabled={!result || !!packing || !!result.failed} className="btn" onClick={downloadAll}>
              {packing ? '製作中 ' + packing + ' / ' + total : '全部下載 ZIP'}
            </button>
          )}
          {result && !packing ? (
            <a className="btn primary" href={result.url} download={name + suffix(page) + '.png'}>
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
        <div className="sheet-preview stack snug">
          <div className="sheet-paper">
            {result ? (
              <button
                className="sheet-zoom"
                aria-label="放大圖鑑"
                onClick={() =>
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
              >
                <img src={result.url} alt="圖鑑預覽" />
                <ZoomIn size={32} />
              </button>
            ) : (
              <div className="stack snug" role="status">
                <strong>{error ? '預覽失敗' : '正在製作圖鑑'}</strong>
                <progress max={current.length} value={progress} />
              </div>
            )}
          </div>
          <div className="row between wrap">
            <small>
              {cards.length} 張小卡{result ? ' · ' + result.width + ' × ' + result.height + ' px' : ''}
            </small>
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
          </div>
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
        <fieldset className="sheet-options stack" disabled={!!packing}>
          {editing ? (
            <CaptionEditor
              key={page}
              cards={current}
              offset={page * size}
              options={options}
              lines={lines}
              change={change}
              done={() => edit(false)}
            />
          ) : (
            <>
              <div className="stack snug">
                <div className="row between">
                  <Toggle value={options.showTitle} onChange={(showTitle) => change({ showTitle })}>
                    顯示標題
                  </Toggle>
                  <button className="link" onClick={togglePhotosOnly}>
                    {beforePhotos ? '還原顯示設定' : '只留卡圖'}
                  </button>
                </div>
                <input
                  aria-label="圖鑑標題"
                  disabled={!options.showTitle}
                  placeholder="留空可隱藏標題"
                  maxLength={48}
                  value={options.title}
                  onChange={(e) => change({ title: e.target.value })}
                />
              </div>
              <label className="field">
                <span className="row between">
                  每排張數<b>{options.columns} 張</b>
                </span>
                <input
                  type="range"
                  min="1"
                  max={Math.min(cards.length, 12)}
                  value={options.columns}
                  disabled={cards.length === 1}
                  onChange={(e) => change({ columns: Number(e.target.value) })}
                />
              </label>
              <ContentOptions cards={cards} options={options} change={change} />
              {options.label !== 'none' && (
                <button className="btn soft" onClick={() => edit(true)}>
                  <WrapText /> 自訂卡名換行
                </button>
              )}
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
                        style={{ background: 'linear-gradient(140deg,' + t.top + ',' + t.bottom + ')' }}
                      />
                      {t.name}
                      {options.theme === i && <Check size={14} />}
                    </button>
                  ))}
                </div>
              </div>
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
            </>
          )}
        </fieldset>
      </div>
    </Modal>
  )
}
