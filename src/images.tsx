import { useEffect, useRef, useState } from 'react'
import {
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  RotateCcw,
  RotateCw,
  Scan,
  SlidersHorizontal,
  Trash2,
  Undo2,
  ZoomIn,
} from 'lucide-react'
import { uid, type Photo, type Transform } from './model'
import { imageBlob, stage } from './storage'
import { fresh, frame, ratio } from './crop'
import { adjustPixels, neutralTone, toneKeys, toneLabels, type Tone } from './color'
import { IconBtn, Modal, Picture, useApp } from './ui'

type Source = HTMLImageElement
async function decode(blob: Blob) {
  const img = new Image()
  img.src = URL.createObjectURL(blob)
  try {
    await img.decode()
    return img
  } catch {
    throw Error('無法讀取圖片，請使用有效的 JPG、PNG、WebP 或 AVIF 檔案。')
  } finally {
    URL.revokeObjectURL(img.src)
  }
}
const getOriginal = (p: Photo) => imageBlob(p.key, 'original')
function draw(canvas: HTMLCanvasElement, img: Source, t: Transform, width: number) {
  const { x, y, height, scale, a } = frame(img.width, img.height, t, width)
  canvas.width = width
  canvas.height = Math.round(height)
  const ctx = canvas.getContext('2d', { willReadFrequently: width === 660 })!
  ctx.imageSmoothingQuality = 'high'
  ctx.translate(width / 2 + x, height / 2 + y)
  ctx.rotate(a)
  ctx.scale(t.flipX ? -scale : scale, t.flipY ? -scale : scale)
  ctx.drawImage(img, -img.width / 2, -img.height / 2)
  const tone = t.tone
  if (tone && toneKeys.some((key) => tone[key] !== 0)) {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    adjustPixels(pixels.data, tone)
    ctx.putImageData(pixels, 0, 0)
  }
}
async function encode(img: Source, crop: Transform, width: number) {
  const canvas = document.createElement('canvas')
  draw(canvas, img, crop, width)
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error('圖片處理失敗'))),
      'image/webp',
      width <= 400 ? 0.82 : 0.95,
    ),
  )
}
async function storeImage(original: Blob, img: Source, crop: Transform) {
  const key = uid()
  const full = await encode(img, crop, crop.ratio === ratio ? 1584 : 1600)
  const thumb = await encode(img, crop, crop.ratio === ratio ? 396 : 400)
  stage(key, { original, full, thumb })
  return { key, crop }
}
export async function autoCrop(f: File) {
  return storeImage(f, await decode(f), fresh(true))
}

function ToneSlider({
  name,
  value,
  onChange,
}: {
  name: keyof Tone
  value: number
  onChange: (v: number) => void
}) {
  const label = toneLabels[name]
  const [empty, setEmpty] = useState(false)
  return (
    <div className={'tone-row ' + name}>
      <span>{label}</span>
      <input
        aria-label={label}
        type="range"
        min="-100"
        max="100"
        step="1"
        value={value}
        onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
      />
      <input
        aria-label={label + '數值'}
        type="number"
        min="-100"
        max="100"
        step="1"
        value={empty ? '' : value}
        onFocus={(e) => e.target.select()}
        onBlur={() => setEmpty(false)}
        onChange={(e) => {
          const n = e.currentTarget.valueAsNumber
          setEmpty(Number.isNaN(n))
          onChange(Number.isNaN(n) ? 0 : Math.max(-100, Math.min(100, Math.round(n))))
        }}
      />
    </div>
  )
}

export function CropModal({
  file,
  photo,
  card = true,
  onChange,
}: {
  file?: File
  photo?: Photo
  card?: boolean
  onChange: (p: Photo) => void | Promise<boolean>
}) {
  const { close } = useApp()
  const [img, load] = useState<Source>()
  const blob = useRef<Blob>(file)
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const [t, set] = useState(photo?.crop || fresh(card))
  const [mode, setMode] = useState<'crop' | 'tone'>('crop')
  const tone = t.tone ?? neutralTone
  const [before, view] = useState(false)
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  useEffect(() => {
    ;(async () => {
      try {
        const b = file || (await getOriginal(photo!))
        blob.current = b
        load(await decode(b))
      } catch (e) {
        fail((e as Error).message)
      }
    })()
  }, [file, photo])
  useEffect(() => {
    if (!img || !canvas.current) return
    const c = canvas.current
    if (before) {
      c.width = 720
      c.height = 720 / t.ratio
      const scale = Math.min(c.width / img.width, c.height / img.height)
      c.getContext('2d')!.drawImage(
        img,
        (c.width - img.width * scale) / 2,
        (c.height - img.height * scale) / 2,
        img.width * scale,
        img.height * scale,
      )
    } else {
      const id = requestAnimationFrame(() => draw(c, img, t, 660))
      return () => cancelAnimationFrame(id)
    }
  }, [img, t, before])
  function change(p: Partial<Transform>) {
    if (!img) return
    view(false)
    set((prev) => frame(img.width, img.height, { ...prev, ...p }, 660).transform)
  }
  async function save() {
    if (!img || !blob.current) return
    wait(true)
    try {
      const saved = await onChange(await storeImage(blob.current, img, t))
      if (saved !== false) close()
    } catch {
      fail('圖片處理失敗，請嘗試較小的圖片。')
    } finally {
      wait(false)
    }
  }
  return (
    <Modal
      wide={card}
      title={card ? '編輯小卡圖片' : '裁切圖片'}
      ok={card ? '套用編輯' : '套用裁切'}
      onOk={save}
      busy={busy}
      error={error}
    >
      <div className={card ? 'cropper card-cropper' : 'cropper stack'}>
        <div className="crop-preview stack">
          <div className="row center">
            <button className={'pill ' + (before ? 'active' : '')} onClick={() => view(true)}>
              原圖
            </button>
            <button className={'pill ' + (!before ? 'active' : '')} onClick={() => view(false)}>
              {card ? '編輯預覽 11∶17' : '裁切預覽'}
            </button>
          </div>
          <div className="cropstage">
            <canvas
              ref={canvas}
              style={{
                aspectRatio: t.ratio,
                width: 'min(100%, ' + 40 * t.ratio + 'dvh, ' + 420 * t.ratio + 'px)',
              }}
              aria-label="拖曳調整圖片位置"
              onPointerDown={(e) => {
                if (before) return
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { x: e.clientX, y: e.clientY }
              }}
              onPointerUp={() => (drag.current = null)}
              onLostPointerCapture={() => (drag.current = null)}
              onPointerMove={(e) => {
                if (!drag.current) return
                const b = e.currentTarget.getBoundingClientRect()
                change({
                  x: t.x + (e.clientX - drag.current.x) / b.width,
                  y: t.y + (e.clientY - drag.current.y) / b.height,
                })
                drag.current = { x: e.clientX, y: e.clientY }
              }}
            />
          </div>
        </div>
        <div className="crop-controls stack" data-mode={mode}>
          {card && (
            <div className="crop-modes" role="group" aria-label="圖片編輯工具">
              <button aria-pressed={mode === 'crop'} onClick={() => setMode('crop')}>
                <Crop size={16} />
                裁切
              </button>
              <button aria-pressed={mode === 'tone'} onClick={() => setMode('tone')}>
                <SlidersHorizontal size={16} />
                調色
              </button>
            </div>
          )}
          <div className="crop-geometry stack">
            {card && <h3>裁切與旋轉</h3>}
            {!card && (
              <div className="row center">
                {[
                  [1, '正方形'],
                  [4 / 3, '橫向'],
                  [3 / 4, '直向'],
                ].map(([v, l]) => (
                  <button
                    key={l}
                    className={'pill ' + (v === t.ratio ? 'active' : '')}
                    onClick={() => change({ ratio: +v })}
                  >
                    {l}
                  </button>
                ))}
              </div>
            )}
            <div className="row center tools">
              <IconBtn title="向左旋轉" onClick={() => change({ angle: (t.angle - 90) % 360 })}>
                <RotateCcw />
              </IconBtn>
              <IconBtn title="向右旋轉" onClick={() => change({ angle: (t.angle + 90) % 360 })}>
                <RotateCw />
              </IconBtn>
              <IconBtn
                title="水平翻轉"
                className={t.flipX ? 'active' : ''}
                onClick={() => change({ flipX: !t.flipX })}
              >
                <FlipHorizontal2 />
              </IconBtn>
              <IconBtn
                title="垂直翻轉"
                className={t.flipY ? 'active' : ''}
                onClick={() => change({ flipY: !t.flipY })}
              >
                <FlipVertical2 />
              </IconBtn>
              <IconBtn title="自動置中" onClick={() => change({ x: 0, y: 0 })}>
                <Scan />
              </IconBtn>
              <IconBtn title="重設" onClick={() => change(fresh(card))}>
                <Undo2 />
              </IconBtn>
            </div>
            <label className="row">
              <ZoomIn size={18} />
              縮放
              <input
                type="range"
                min="1"
                max="5"
                step=".01"
                value={t.zoom}
                onChange={(e) => change({ zoom: +e.target.value })}
              />
              <span>{Math.round(t.zoom * 100)}%</span>
            </label>
            <label className="row">
              <RotateCw size={18} />
              角度
              <input
                type="range"
                min="-360"
                max="360"
                step=".1"
                value={t.angle}
                onChange={(e) => change({ angle: +e.target.value })}
              />
              <input
                aria-label="旋轉角度"
                type="number"
                min="-360"
                max="360"
                step=".1"
                value={t.angle}
                onChange={(e) => change({ angle: +e.target.value % 360 })}
              />
            </label>
          </div>
          {card && (
            <div className="tone-controls stack snug">
              <div className="row between">
                <h3>調色</h3>
                <button
                  className="link"
                  disabled={!toneKeys.some((key) => tone[key] !== 0)}
                  onClick={() => change({ tone: undefined })}
                >
                  <Undo2 />
                  重設調色
                </button>
              </div>
              {toneKeys.map((key) => (
                <ToneSlider
                  key={key}
                  name={key}
                  value={tone[key]}
                  onChange={(value) => change({ tone: { ...tone, [key]: value } })}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
export function ImageField({
  label = '代表圖片',
  value,
  onChange,
  card = false,
}: {
  label?: string
  value?: Photo
  onChange: (p?: Photo) => void | Promise<boolean>
  card?: boolean
}) {
  const { show } = useApp()
  return (
    <div className={'image-field ' + (card ? 'portrait' : '')}>
      <span>{label}</span>
      {value ? (
        <div className="with-img">
          <button
            className="edit-img"
            onClick={() => show(<CropModal photo={value} card={card} onChange={onChange} />)}
          >
            <Picture photo={value} />
            <span>
              <Crop size={16} />
              編輯
            </span>
          </button>
          <IconBtn title={'移除' + label} onClick={() => onChange(undefined)}>
            <Trash2 />
          </IconBtn>
        </div>
      ) : (
        <label className="upload">
          <ImagePlus />
          <span>上傳圖片</span>
          <input
            hidden
            type="file"
            accept="image/*"
            aria-label={label}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) show(<CropModal file={file} card={card} onChange={onChange} />)
              e.target.value = ''
            }}
          />
        </label>
      )}
    </div>
  )
}
