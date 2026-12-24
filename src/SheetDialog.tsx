import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Download, RefreshCw, WrapText, ZoomIn } from 'lucide-react'
import type { Card } from './model'
import { IconBtn, Modal, Picture, Toggle, useApp } from './ui'
import { captionKey, labelFor, renderSheet, rowsPerPage, themes, type SheetOptions } from './sheet'
import './sheet.css'

type Result = Awaited<ReturnType<typeof renderSheet>>

const formats: Record<SheetOptions['label'], string> = {
  short: '通路與批次',
  main: '主要卡名',
  title: '完整卡名',
  withoutSeries: '完整卡名（系列名稱除外）',
  none: '不顯示卡名（保留卡類）',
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
  const { idx } = useApp()
  const input = useRef<HTMLTextAreaElement>(null)
  const [selected, select] = useState<number>()
  const [warning, warn] = useState(false)
  const labels = useMemo(() => cards.map((c) => labelFor(idx, c, options.label)), [cards, idx, options.label])
  const index = selected ?? Math.max(0, lines?.findIndex((row) => row.length > 1) ?? -1)
  const card = cards[index]
  const key = captionKey(options.label, card)
  const original = labels[index]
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
              {options.breaks.has(captionKey(options.label, c))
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
      theme: 0,
      columns: Math.min(10, Math.round(Math.sqrt(cards.length * 1.2))),
      label: 'short',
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
  const size = options.columns * rowsPerPage
  const total = Math.ceil(cards.length / size)
  const current = useMemo(() => cards.slice(page * size, (page + 1) * size), [cards, size, page])
  const name = (options.title.trim() || '小卡圖鑑').replace(/[\\/:*?"<>|]/g, '_')
  const suffix = (i: number) => (total > 1 ? '-' + String(i + 1).padStart(2, '0') : '')
  function changePage(next: number) {
    show(undefined)
    go(next)
  }
  function change(patch: Partial<SheetOptions>) {
    if (patch.columns) go(0)
    set({ ...options, ...patch })
    show(undefined)
  }
  useEffect(() => {
    const controller = new AbortController()
    let url = ''
    show(undefined)
    fail('')
    update(0)
    const timer = setTimeout(async () => {
      try {
        const image = await renderSheet(current, idx, data.records, options, controller.signal, update)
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
              lines={result?.lines}
              change={change}
              done={() => edit(false)}
            />
          ) : (
            <>
              <label className="field">
                圖鑑標題
                <input
                  placeholder="留空可隱藏標題"
                  maxLength={48}
                  value={options.title}
                  onChange={(e) => change({ title: e.target.value })}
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
                        style={{ background: 'linear-gradient(140deg,' + t.top + ',' + t.bottom + ')' }}
                      />
                      {t.name}
                      {options.theme === i && <Check size={14} />}
                    </button>
                  ))}
                </div>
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
              <label className="field">
                卡片標籤
                <select
                  value={options.label}
                  onChange={(e) => change({ label: e.target.value as SheetOptions['label'] })}
                >
                  {Object.entries(formats).map(([id, text]) => (
                    <option key={id} value={id}>
                      {text}
                    </option>
                  ))}
                </select>
              </label>
              {options.label !== 'none' && (
                <button className="btn soft" onClick={() => edit(true)}>
                  <WrapText /> 自訂卡名換行
                </button>
              )}
              <div className="stack snug">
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
            </>
          )}
        </fieldset>
      </div>
    </Modal>
  )
}
