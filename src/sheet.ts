import { imageBlob } from './storage'
import type { Card, Index, Library } from './model'

export const themes = [
  {
    name: '莓果愛心',
    top: '#391023',
    mid: '#a71f58',
    bottom: '#ff82ad',
    ink: '#351425',
    accent: '#bb3769',
    tint: '#fff0f5',
  },
  {
    name: '紫夜星光',
    top: '#25164d',
    mid: '#7755cd',
    bottom: '#d5baff',
    ink: '#2e2052',
    accent: '#7751c5',
    tint: '#f3efff',
  },
  {
    name: '海鹽藍',
    top: '#0a4061',
    mid: '#3287b1',
    bottom: '#99e9e1',
    ink: '#113853',
    accent: '#167c98',
    tint: '#eaf7fa',
  },
  {
    name: '簡約白',
    top: '#ffffff',
    mid: '#ffffff',
    bottom: '#ffffff',
    ink: '#20202a',
    accent: '#626275',
    tint: '#f2f2f5',
  },
]
export type SheetOptions = {
  title: string
  theme: number
  columns: number
  label: 'short' | 'title' | 'withoutSeries' | 'main' | 'none'
  breaks: ReadonlyMap<string, string>
  member: boolean
  back: boolean
  owned: boolean
}

type Pen = CanvasRenderingContext2D
const font = '"Nunito Variable", "Noto Sans TC Variable", sans-serif'
const cardWidth = 220,
  cardHeight = 340,
  cardRadius = 11,
  gap = 12
export const rowsPerPage = 16

function box(ctx: Pen, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
}

function ornament(ctx: Pen, x: number, y: number, size: number, heart: boolean, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  ctx.beginPath()
  if (heart) {
    ctx.moveTo(0, 0.85)
    ctx.bezierCurveTo(-1.9, -0.5, -0.6, -1.42, 0, -0.58)
    ctx.bezierCurveTo(0.6, -1.42, 1.9, -0.5, 0, 0.85)
  } else {
    ctx.moveTo(0, -1)
    for (let i = 0; i < 4; i++) {
      ctx.quadraticCurveTo(0, 0, 1, 0)
      ctx.rotate(Math.PI / 2)
    }
  }
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

function frame(ctx: Pen, w: number, h: number, edge: number, options: SheetOptions) {
  const t = themes[options.theme]
  const heart = options.theme === 0
  if (edge) {
    const gradient = ctx.createLinearGradient(0, 0, w * 0.18, h)
    gradient.addColorStop(0, t.top)
    gradient.addColorStop(0.52, t.mid)
    gradient.addColorStop(1, t.bottom)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
    const nx = Math.round(w / 110),
      ny = Math.round(h / 110)
    for (let i = 0; i < nx; i++)
      for (const y of [edge / 2, h - edge / 2])
        ornament(ctx, ((i + 0.5) * w) / nx, y, i % 2 ? 10 : 16, heart && i % 2 === 0, '#ffffff36')
    for (let j = 1; j < ny - 1; j++)
      for (const x of [edge / 2, w - edge / 2])
        ornament(ctx, x, ((j + 0.5) * h) / ny, j % 2 ? 16 : 10, heart && j % 2 === 1, '#ffffff36')
    box(ctx, edge, edge, w - edge * 2, h - edge * 2, 62, '#fff')
    ctx.strokeStyle = t.ink
    ctx.lineWidth = 9
    ctx.stroke()
    box(ctx, edge + 14, edge + 14, w - edge * 2 - 28, h - edge * 2 - 28, 50, '#fff')
    ctx.strokeStyle = t.accent + '40'
    ctx.lineWidth = 2
    ctx.stroke()
  } else {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
  }
  const title = options.title.trim()
  if (!title) return
  const room = w - 2 * edge - 96
  ctx.font = '900 54px ' + font
  ctx.fillStyle = t.ink
  const width = Math.min(room - 60, ctx.measureText(title).width)
  ctx.fillText(title, w / 2, edge + 80, width)
  for (const side of [-1, 1]) {
    const x = w / 2 + side * (width / 2 + 24)
    ornament(ctx, x, edge + 80, 15, heart, t.accent)
    if (room - width > 156) {
      ctx.beginPath()
      ctx.moveTo(x + side * 29, edge + 80)
      ctx.lineTo(w / 2 + (side * room) / 2, edge + 80)
      ctx.strokeStyle = t.accent + '65'
      ctx.lineWidth = 2
      ctx.stroke()
    }
  }
}

// Keep each label inside its own column, including long unbroken names.
const labelFont = (size: number) => '800 ' + size + 'px ' + font

// Center the visible glyphs independently of the Latin and CJK font baselines.
function drawTag(
  ctx: Pen,
  text: string,
  center: number,
  top: number,
  height: number,
  theme: (typeof themes)[number],
) {
  ctx.save()
  ctx.font = '800 19px ' + font
  ctx.textBaseline = 'alphabetic'
  const metrics = ctx.measureText(text)
  const inkWidth = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight
  ctx.translate(center, top + height / 2)
  ctx.scale(Math.min(1, cardWidth / Math.max(1, inkWidth)), 1)
  ctx.fillStyle = theme.accent
  ctx.fillText(
    text,
    (metrics.actualBoundingBoxLeft - metrics.actualBoundingBoxRight) / 2,
    (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2,
  )
  ctx.restore()
}
function wrapCaption(ctx: Pen, text: string) {
  const width = (s: string) => ctx.measureText(s).width
  if (width(text) <= cardWidth) return [text]
  // Keep words, versions and parenthesized qualifiers together whenever possible.
  const tokens = text.match(/\([^()]+\)|（[^（）]+）|[\u3000-\u9fff]|[^\s\u3000-\u9fff]+|\s+/gu) || []
  const parts = tokens.flatMap((part) => (width(part) > cardWidth ? Array.from(part) : [part]))
  function fit(limit: number) {
    const lines: string[] = []
    let line = ''
    for (const part of parts) {
      if (line && part.trim() && width(line + part) > limit) {
        lines.push(line.trim())
        line = ''
      }
      if (line || part.trim()) line += part
    }
    if (line) lines.push(line.trim())
    return lines
  }
  // Balance the lines without adding an extra one for a short trailing word.
  let best = fit(cardWidth)
  let low = 0,
    high = cardWidth
  for (let i = 0; i < 6; i++) {
    const mid = (low + high) / 2
    const lines = fit(mid)
    if (lines.length > best.length) low = mid
    else {
      high = mid
      best = lines
    }
  }
  return best
}

function layoutCaption(ctx: Pen, text: string, manual: boolean) {
  const paragraphs = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  const size = paragraphs.length <= 1 ? 26 : 19
  ctx.font = labelFont(size)
  const width = Math.max(0, ...paragraphs.map((s) => ctx.measureText(s).width))
  const fitted = Math.floor((size * cardWidth) / Math.max(width, 1))
  if (manual) {
    // Honor the chosen lines exactly. fillText's maxWidth fits even a very
    // long line inside its own column without adding another break.
    const count = paragraphs.length
    const height = count > 2 ? count * 18 : count === 2 ? 40 : count * 28
    return { lines: paragraphs, size: Math.max(17, Math.min(count > 2 ? 17 : size, fitted)), height }
  }
  if (paragraphs.length <= 1 && fitted >= 20)
    return { lines: paragraphs, size: Math.min(size, fitted), height: paragraphs.length ? 28 : 0 }
  ctx.font = labelFont(19)
  let lines = paragraphs.flatMap((s) => wrapCaption(ctx, s))
  if (lines.length <= 2) return { lines, size: 19, height: 40 }
  ctx.font = labelFont(17)
  lines = paragraphs.flatMap((s) => wrapCaption(ctx, s))
  return { lines, size: 17, height: lines.length * 18 }
}

export function captionKey(mode: SheetOptions['label'], card: Card) {
  return mode + ':' + card.id
}

export function labelFor(idx: Index, c: Card, mode: SheetOptions['label']) {
  if (mode === 'none') return ''
  if (mode === 'main') return c.main || c.names[0] || ''
  if (mode === 'title' || mode === 'withoutSeries')
    return idx.title(c, { includeSeries: mode === 'title', includeType: false, preserveBreaks: true })
  const batch = idx.get(c.batch)
  const short = [idx.channel(batch), batch?.name].filter((s) => s && s !== '不適用').join(' ')
  return short || c.main || c.names[0] || ''
}

async function drawPhoto(ctx: Pen, key: string, x: number, y: number, signal: AbortSignal) {
  const blob = await imageBlob(key, 'thumb')
  signal.throwIfAborted()
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    signal.throwIfAborted()
    ctx.save()
    try {
      ctx.beginPath()
      ctx.roundRect(x, y, cardWidth, cardHeight, cardRadius)
      ctx.clip()
      const scale = Math.max(cardWidth / image.naturalWidth, cardHeight / image.naturalHeight)
      const w = image.naturalWidth * scale,
        h = image.naturalHeight * scale
      ctx.drawImage(image, x + (cardWidth - w) / 2, y + (cardHeight - h) / 2, w, h)
    } finally {
      ctx.restore()
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function renderSheet(
  cards: Card[],
  idx: Index,
  records: Library['records'],
  options: SheetOptions,
  signal: AbortSignal,
  progress: (done: number) => void,
) {
  const t = themes[options.theme]
  const edge = options.theme === 3 ? 0 : 74
  const margin = edge + 48
  const cols = Math.min(options.columns, cards.length)
  const rows = Math.ceil(cards.length / cols)
  const header = options.title.trim() ? 94 : 0
  const overrides = cards.map((c) => options.breaks.get(captionKey(options.label, c)))
  const labels = cards.map((c, i) => overrides[i] ?? labelFor(idx, c, options.label))
  const members = cards.map((c) => (options.member ? idx.people(c) : ''))
  const types = cards.map((c) => idx.name(idx.links(c).type))
  const sample = [options.title, ...labels, ...members, ...types, '尚無圖片'].join('')
  await Promise.all(
    ['Nunito Variable', 'Noto Sans TC Variable'].map((name) =>
      document.fonts.load('800 29px "' + name + '"', sample).catch(() => []),
    ),
  )
  signal.throwIfAborted()
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw Error('無法建立圖鑑，請縮小匯出範圍。')
  const captions = labels.map((label, i) => layoutCaption(ctx, label, overrides[i] !== undefined))
  const standardHeight = Math.min(40, Math.max(...captions.map((c) => c.height)))
  const memberHeight = options.member ? 23 : 0
  const tagHeight = 22
  const tagGap = 3
  const textGap = 3
  const rowGap = 3
  const rowTop: number[] = []
  const rowHeights: number[] = []
  let nextY = margin + header
  for (let row = 0; row < rows; row++) {
    rowTop.push(nextY)
    const height = Math.max(
      standardHeight,
      ...captions.slice(row * cols, (row + 1) * cols).map((c) => c.height),
    )
    rowHeights.push(height)
    nextY += cardHeight + tagGap + tagHeight + memberHeight + (height ? textGap + height : 0) + rowGap
  }
  const w = 2 * margin + cols * (cardWidth + gap) - gap
  const h = nextY + margin - rowGap
  const scale = Math.min(1.8, Math.sqrt(13_000_000 / (w * h)), 7600 / h)
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  ctx.scale(canvas.width / w, canvas.height / h)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.imageSmoothingQuality = 'high'
  frame(ctx, w, h, edge, options)
  let next = 0,
    done = 0,
    failed = 0,
    missing = 0
  async function worker(pen: Pen) {
    while (next < cards.length) {
      signal.throwIfAborted()
      const i = next++,
        c = cards[i]
      const x = margin + (i % cols) * (cardWidth + gap)
      const y = rowTop[Math.floor(i / cols)]
      const center = x + cardWidth / 2
      const photo = options.back ? c.back : c.front
      let loaded = false
      if (photo) {
        try {
          await drawPhoto(pen, photo.key, x, y, signal)
          loaded = true
        } catch {
          signal.throwIfAborted()
          failed++
        }
      } else missing++
      if (!loaded) {
        box(pen, x, y, cardWidth, cardHeight, cardRadius, t.tint)
        ornament(pen, center, y + 146, 34, options.theme === 0, t.accent + '80')
        pen.fillStyle = t.accent
        pen.font = '700 23px ' + font
        pen.fillText(photo ? '載入失敗' : options.back ? '尚無卡背' : '尚無圖片', center, y + 208)
      }
      if (options.owned && records[c.id]?.status === '已收藏') {
        box(pen, x + cardWidth - 53, y + cardHeight - 53, 44, 44, 22, t.accent)
        pen.strokeStyle = '#fff'
        pen.lineWidth = 4
        pen.stroke()
        pen.beginPath()
        pen.moveTo(x + cardWidth - 42, y + cardHeight - 32)
        pen.lineTo(x + cardWidth - 34, y + cardHeight - 24)
        pen.lineTo(x + cardWidth - 20, y + cardHeight - 39)
        pen.stroke()
      }
      const tagY = y + cardHeight + tagGap
      const caption = captions[i]
      const tagOffset = caption.height && !options.member ? 2 : 0
      drawTag(pen, types[i], center, tagY + tagOffset, tagHeight, t)
      const textY = tagY + tagHeight
      if (options.member) {
        pen.fillStyle = t.accent
        pen.font = '700 22px ' + font
        pen.fillText(members[i], center, textY + textGap + memberHeight / 2, cardWidth)
      }
      pen.fillStyle = t.ink
      pen.font = labelFont(caption.size)
      const extra = rowHeights[Math.floor(i / cols)] - caption.height
      const top = textY + textGap + memberHeight + Math.min(3, extra / 2)
      caption.lines.forEach((line, j) =>
        pen.fillText(line, center, top + ((j + 0.5) * caption.height) / caption.lines.length, cardWidth),
      )
      progress(++done)
    }
  }
  try {
    await Promise.all(Array.from({ length: Math.min(cards.length, 5) }, () => worker(ctx)))
    signal.throwIfAborted()
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('無法輸出 PNG，請縮小匯出範圍。'))), 'image/png'),
    )
    return {
      blob,
      failed,
      missing,
      width: canvas.width,
      height: canvas.height,
      lines: captions.map((c) => c.lines),
    }
  } finally {
    canvas.width = canvas.height = 0
  }
}
