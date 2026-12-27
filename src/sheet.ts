import { imageBlob } from './storage'
import { display, type Card, type Collection, type Index, type Library } from './model'

export const themes = [
  {
    name: '莓果愛心',
    motif: 'heart',
    top: '#391023',
    mid: '#a71f58',
    bottom: '#ff82ad',
    ink: '#351425',
    accent: '#bb3769',
    tint: '#fff0f5',
  },
  {
    name: '紫夜星光',
    motif: 'star',
    top: '#25164d',
    mid: '#7755cd',
    bottom: '#d5baff',
    ink: '#2e2052',
    accent: '#7751c5',
    tint: '#f3efff',
  },
  {
    name: '海鹽藍',
    motif: 'star',
    top: '#0a4061',
    mid: '#3287b1',
    bottom: '#99e9e1',
    ink: '#113853',
    accent: '#167c98',
    tint: '#eaf7fa',
  },
  {
    name: '簡約白',
    motif: 'plain',
    top: '#ffffff',
    mid: '#ffffff',
    bottom: '#ffffff',
    ink: '#20202a',
    accent: '#626275',
    tint: '#f2f2f5',
  },
  {
    name: '櫻花牛奶',
    motif: 'heart',
    top: '#efa7bc',
    mid: '#ffdae1',
    bottom: '#fff2ef',
    ink: '#71384f',
    accent: '#b64c77',
    tint: '#fff1f4',
  },
  {
    name: '蜜桃日落',
    motif: 'heart',
    top: '#a63c61',
    mid: '#ff886c',
    bottom: '#ffda96',
    ink: '#652e39',
    accent: '#b34832',
    tint: '#fff1e9',
  },
  {
    name: '焦糖奶茶',
    motif: 'star',
    top: '#674334',
    mid: '#c49973',
    bottom: '#ffedcf',
    ink: '#4e3326',
    accent: '#926038',
    tint: '#fcf2e7',
  },
  {
    name: '抹茶森林',
    motif: 'star',
    top: '#20493d',
    mid: '#749959',
    bottom: '#d5e89d',
    ink: '#263f2b',
    accent: '#537438',
    tint: '#eff6e7',
  },
  {
    name: '薄荷汽水',
    motif: 'heart',
    top: '#118586',
    mid: '#66d9c1',
    bottom: '#defad9',
    ink: '#16474a',
    accent: '#157771',
    tint: '#e2faf4',
  },
  {
    name: '極光夢境',
    motif: 'star',
    top: '#37236b',
    mid: '#8384f3',
    bottom: '#72f1dd',
    ink: '#272556',
    accent: '#5255b2',
    tint: '#eeefff',
  },
  {
    name: '霧藍銀灰',
    motif: 'star',
    top: '#46556e',
    mid: '#9dacc5',
    bottom: '#edf6ff',
    ink: '#303d54',
    accent: '#506887',
    tint: '#edf2f9',
  },
  {
    name: '曜石黑金',
    motif: 'star',
    top: '#15151a',
    mid: '#39312c',
    bottom: '#c6a264',
    ink: '#282320',
    accent: '#916923',
    tint: '#f9f3e6',
  },
] as const
export const nameFields = {
  group: '團體名稱',
  series: '系列名稱',
  main: '主要卡名',
  aliases: '其他卡名',
} as const
export const extraFields = {
  category: '系列分類',
  released: '發行日期',
  status: '收藏狀態',
  qty: '持有數量',
  date: '入手日期',
  price: '入手價格',
  notes: '小卡備註',
  personal: '個人備註',
} as const
export type CaptionPart =
  | keyof typeof nameFields
  | keyof typeof extraFields
  | 'channel'
  | 'batchName'
  | 'fallback'
  | `field:${string}`
const font = '"Nunito Variable", "Noto Sans TC Variable", sans-serif'
export const headingFonts = {
  圓體: font,
  黑體: '"Noto Sans TC Variable", sans-serif',
  明體: 'Georgia, "Noto Serif TC", "Songti TC", "PMingLiU", serif',
}
export type HeadingFont = keyof typeof headingFonts
export const defaultTypography = {
  titleFont: '圓體' as HeadingFont,
  subtitleFont: '黑體' as HeadingFont,
  titleScale: 100,
  subtitleScale: 100,
  captionScale: 100,
  titleLineSpacing: 100,
  subtitleLineSpacing: 100,
  headingSpacing: 100,
}
export type SheetOptions = {
  title: string
  showTitle: boolean
  subtitle: string
  showSubtitle: boolean
  typography: typeof defaultTypography
  frame: boolean
  ornaments: boolean
  showPhoto: boolean
  placeholder: boolean
  showType: boolean
  theme: number
  columns: number
  label: 'short' | 'title' | 'withoutSeries' | 'main' | 'none' | 'custom'
  parts: ReadonlySet<CaptionPart>
  captionEdits: ReadonlyMap<string, string>
  member: boolean
  back: boolean
  owned: boolean
}

type Pen = CanvasRenderingContext2D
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

const sheetPadding = 48

function layoutHeadings(ctx: Pen, options: SheetOptions) {
  const theme = themes[options.theme]
  const styles = options.typography
  let width = 0,
    height = 0
  let previousLeading = 0
  const blocks = []
  for (const kind of ['title', 'subtitle'] as const) {
    const main = kind === 'title'
    const text = options[kind].trim()
    if (!text || !(main ? options.showTitle : options.showSubtitle)) continue
    const lines = text.split(/\r?\n/).map((line) => line.trim())
    const scale = (main ? styles.titleScale : styles.subtitleScale) / 100
    const family = headingFonts[main ? styles.titleFont : styles.subtitleFont]
    const size = (main ? 54 : 32) * scale
    const face = (main ? '900 ' : '700 ') + size + 'px ' + family
    const lineHeight = (main ? 64 : 40) * scale
    const leading = (lineHeight - size) / 2
    const spacing = main ? styles.titleLineSpacing : styles.subtitleLineSpacing
    const step = (lineHeight * spacing) / 100
    ctx.font = face
    const lineWidth = Math.max(...lines.map((line) => ctx.measureText(line).width))
    const decoration = main && options.ornaments ? scale : 0
    width = Math.max(width, lineWidth + 2 * (24 + 15) * decoration)
    // Scale only the space between the two text blocks, including their inner padding.
    if (blocks.length) height += ((previousLeading + 6 + leading) * styles.headingSpacing) / 100
    else height += leading
    const firstY = height + size / 2
    const lastY = firstY + (lines.length - 1) * step
    blocks.push({
      lines,
      face,
      step,
      firstY,
      lastY,
      lineWidth,
      decoration,
      color: main ? theme.ink : theme.accent,
    })
    height = lastY + size / 2
    previousLeading = leading
  }
  return { blocks, width: Math.ceil(width), height: height ? height + previousLeading + 30 : 0 }
}

function frame(
  ctx: Pen,
  w: number,
  h: number,
  edge: number,
  options: SheetOptions,
  headings: ReturnType<typeof layoutHeadings>,
) {
  const t = themes[options.theme]
  const heart = t.motif === 'heart'
  if (edge) {
    const gradient = ctx.createLinearGradient(0, 0, w * 0.18, h)
    gradient.addColorStop(0, t.top)
    gradient.addColorStop(0.52, t.mid)
    gradient.addColorStop(1, t.bottom)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
    const nx = options.ornaments ? Math.round(w / 110) : 0,
      ny = options.ornaments ? Math.round(h / 110) : 0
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
  const room = w - 2 * (edge + sheetPadding)
  for (const block of headings.blocks) {
    const { lines, firstY, lastY, step, lineWidth, decoration } = block
    const top = edge + sheetPadding
    ctx.font = block.face
    ctx.fillStyle = block.color
    lines.forEach((line, i) => {
      if (line) ctx.fillText(line, w / 2, top + firstY + i * step)
    })
    if (!decoration) continue
    const centerY = top + (firstY + lastY) / 2
    for (const side of [-1, 1]) {
      const x = w / 2 + side * (lineWidth / 2 + 24 * decoration)
      ornament(ctx, x, centerY, 15 * decoration, heart, t.accent)
      if (room - lineWidth > 156 * decoration) {
        ctx.beginPath()
        ctx.moveTo(x + side * 29 * decoration, centerY)
        ctx.lineTo(w / 2 + (side * room) / 2, centerY)
        ctx.strokeStyle = t.accent + '65'
        ctx.lineWidth = 2
        ctx.stroke()
      }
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

export function captionLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function layoutCaption(ctx: Pen, text: string, manual: boolean, scale: number) {
  const paragraphs = captionLines(text)
  // Keep each caption tier proportional to the same user setting. Measure
  // with the scaled font so automatic breaks still fit the card.
  const base = paragraphs.length <= 1 ? 26 : 19
  ctx.font = labelFont(base * scale)
  const width = Math.max(0, ...paragraphs.map((s) => ctx.measureText(s).width))
  const fitted = Math.floor((base * cardWidth) / Math.max(width, 1))
  if (manual) {
    // Honor the chosen lines exactly. fillText's maxWidth fits even a very
    // long line inside its own column without adding another break.
    const count = paragraphs.length
    const height = count > 2 ? count * 18 : count === 2 ? 40 : count * 28
    return {
      lines: paragraphs,
      size: Math.max(17, Math.min(count > 2 ? 17 : base, fitted)) * scale,
      height: height * scale,
    }
  }
  if (paragraphs.length <= 1 && fitted >= 20)
    return {
      lines: paragraphs,
      size: Math.min(base, fitted) * scale,
      height: paragraphs.length ? 28 * scale : 0,
    }
  ctx.font = labelFont(19 * scale)
  let lines = paragraphs.flatMap((s) => wrapCaption(ctx, s))
  if (lines.length <= 2) return { lines, size: 19 * scale, height: 40 * scale }
  ctx.font = labelFont(17 * scale)
  lines = paragraphs.flatMap((s) => wrapCaption(ctx, s))
  return { lines, size: 17 * scale, height: lines.length * 18 * scale }
}

export function captionKey(card: Card, options: Pick<SheetOptions, 'label' | 'parts'>) {
  // Card IDs survive reordering. Keep custom field combinations separate without
  // copying the original label (which may contain personal notes) into a key.
  const fields = options.label === 'custom' ? [...options.parts].sort().join(',') : ''
  return card.id + ':' + options.label + ':' + fields
}

export function labelFor(idx: Index, c: Card, parts: ReadonlySet<CaptionPart>, record?: Collection) {
  if (!parts.size) return ''
  const source = idx.links(c)
  const series = idx.get(source.series)
  const batch = idx.get(c.batch)
  const main = c.main || c.names[0] || ''
  const channel = idx.channel(batch)
  const hasBatchText = [channel, batch?.name].some((s) => s?.trim() && s.trim() !== '不適用')
  const sections: string[] = []
  function add(key: CaptionPart, text?: string) {
    if (parts.has(key) && text?.trim() && text.trim() !== '不適用') sections.push(text.trim())
  }
  add('group', idx.name(source.group))
  add('series', series?.name)
  add('category', series?.category)
  add('released', series?.date)
  add('channel', channel)
  add('batchName', batch?.name)
  for (const field of idx.fields(source)) add(`field:${field.id}`, display(c.values[field.id]))
  if (parts.has('main')) add('main', main)
  else if (!hasBatchText) add('fallback', main)
  add('aliases', c.names.filter((n) => n !== main).join('、'))
  add('status', record?.status ?? '未收藏')
  add('qty', '×' + (record?.qty ?? 0))
  add('date', record?.date && '入手 ' + record.date)
  add('price', record?.price && '價格 ' + record.price)
  add('notes', c.notes)
  add('personal', record?.notes)
  return sections.join(' ')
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
  onLayout?: (lines: string[][]) => void,
) {
  const t = themes[options.theme]
  const edge = options.frame && t.motif !== 'plain' ? 74 : 0
  const margin = edge + sheetPadding
  const cols = options.columns
  const rows = Math.ceil(cards.length / cols)
  const originals = cards.map((c) => labelFor(idx, c, options.parts, records[c.id]))
  const overrides = cards.map((c) => options.captionEdits.get(captionKey(c, options)))
  const labels = originals.map((text, i) => overrides[i] ?? text)
  const members = cards.map((c) => (options.member ? idx.people(c) : ''))
  const types = cards.map((c) => (options.showType ? idx.name(idx.links(c).type) : ''))
  const sample = [
    options.showTitle ? options.title : '',
    options.showSubtitle ? options.subtitle : '',
    ...labels,
    ...members,
    ...types,
    '尚無圖片',
  ].join('')
  await Promise.all(
    ['Nunito Variable', 'Noto Sans TC Variable'].map((name) =>
      document.fonts.load('800 29px "' + name + '"', sample).catch(() => []),
    ),
  )
  signal.throwIfAborted()
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw Error('無法建立圖鑑，請縮小匯出範圍。')
  const headings = layoutHeadings(ctx, options)
  const captionScale = options.typography.captionScale / 100
  const captions = labels.map((label, i) =>
    layoutCaption(ctx, label, overrides[i] !== undefined, captionScale),
  )
  onLayout?.(captions.map((caption) => caption.lines))
  const standardHeight = Math.min(40 * captionScale, Math.max(...captions.map((c) => c.height)))
  const memberHeight = options.member ? 23 : 0
  const photoHeight = options.showPhoto ? cardHeight : 0
  const tagHeight = options.showType ? 22 : 0
  const tagGap = photoHeight && tagHeight ? 3 : 0
  const textGap = (standardHeight || memberHeight) && (photoHeight || tagHeight) ? 3 : 0
  const rowGap = photoHeight && (tagHeight || memberHeight || standardHeight) ? 3 : gap
  if (!photoHeight && !tagHeight && !memberHeight && !standardHeight)
    throw Error('本頁沒有可顯示的內容，請勾選卡圖或其他小卡資訊。')
  const rowTop: number[] = []
  const rowHeights: number[] = []
  const contentHeight = photoHeight + tagGap + tagHeight + textGap + memberHeight
  let nextY = margin + headings.height
  for (let row = 0; row < rows; row++) {
    rowTop.push(nextY)
    const height = Math.max(
      standardHeight,
      ...captions.slice(row * cols, (row + 1) * cols).map((c) => c.height),
    )
    rowHeights.push(height)
    nextY += contentHeight + height + rowGap
  }
  const gridWidth = cols * (cardWidth + gap) - gap
  const w = 2 * margin + Math.max(gridWidth, headings.width)
  const h = nextY + margin - rowGap
  // Use the same positions for drawing and selecting cards in the preview.
  const positions = cards.map((_, i) => {
    const row = Math.floor(i / cols)
    const count = Math.min(cols, cards.length - row * cols)
    const rowWidth = count * (cardWidth + gap) - gap
    const x = (w - rowWidth) / 2 + (i % cols) * (cardWidth + gap)
    return { x, y: rowTop[row], height: contentHeight + rowHeights[row] }
  })
  const scale = Math.min(1.8, Math.sqrt(13_000_000 / (w * h)), 7600 / Math.max(w, h))
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  ctx.scale(canvas.width / w, canvas.height / h)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.imageSmoothingQuality = 'high'
  frame(ctx, w, h, edge, options, headings)
  let next = 0,
    done = 0,
    failed = 0,
    missing = 0
  async function worker(pen: Pen) {
    while (next < cards.length) {
      signal.throwIfAborted()
      const i = next++,
        c = cards[i]
      const row = Math.floor(i / cols)
      const { x, y } = positions[i]
      const center = x + cardWidth / 2
      if (options.showPhoto) {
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
          if (options.ornaments)
            ornament(
              pen,
              center,
              y + (options.placeholder ? 146 : 170),
              34,
              t.motif === 'heart',
              t.accent + '80',
            )
          pen.fillStyle = t.accent
          pen.font = '700 23px ' + font
          if (options.placeholder)
            pen.fillText(
              photo ? '載入失敗' : options.back ? '尚無卡背' : '尚無圖片',
              center,
              y + (options.ornaments ? 208 : 170),
            )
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
      }
      const tagY = y + photoHeight + tagGap
      const caption = captions[i]
      const tagOffset = caption.height && !options.member ? 2 : 0
      if (types[i]) drawTag(pen, types[i], center, tagY + tagOffset, tagHeight, t)
      const textY = tagY + tagHeight
      if (options.member) {
        pen.fillStyle = t.accent
        pen.font = '700 22px ' + font
        pen.fillText(members[i], center, textY + textGap + memberHeight / 2, cardWidth)
      }
      pen.fillStyle = t.ink
      pen.font = labelFont(caption.size)
      const extra = rowHeights[row] - caption.height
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
      spots: positions.map(({ x, y, height }) => ({
        left: (x / w) * 100 + '%',
        top: (y / h) * 100 + '%',
        width: (cardWidth / w) * 100 + '%',
        height: (height / h) * 100 + '%',
      })),
    }
  } finally {
    canvas.width = canvas.height = 0
  }
}
