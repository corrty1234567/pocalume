import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ButtonHTMLAttributes,
} from 'react'
import { ArrowDown, ArrowUp, Check, ChevronDown, ImageIcon, Plus, Search, X } from 'lucide-react'
import {
  contains,
  kinds,
  type Kind,
  type Library,
  type Index,
  type Entity,
  type Filters,
  type Settings,
  type Photo,
} from './model'
import { imageBlob, type Media } from './storage'
import type { CloudLibrary } from './cloud'
import { type Page, type DetailKind, detailHref } from './routes'
export { pages, type Page } from './routes'

type AppContext = {
  cloud?: CloudLibrary
  signOut: () => void
  data: Library
  idx: Index
  busy: boolean
  show: (modal: ReactNode) => void
  close: (n?: number) => void
  save: (lib: Library, msg?: string, imported?: Map<string, Media>) => Promise<boolean>
  toast: (msg: string) => void
  settings: (patch: Partial<Settings>) => void
  visit: (url: string) => void
  go: (p: Page, filters?: Filters, query?: string) => void
  href: (p: Page, filters?: Filters, query?: string) => string
}
export const Context = createContext<AppContext>(null!)
export const useApp = () => useContext(Context)

export function DetailLink({
  kind,
  id,
  ...props
}: { kind: DetailKind; id: string } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const { visit } = useApp()
  const url = detailHref(kind, id)
  return (
    <a
      {...props}
      href={url}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        visit(url)
      }}
    />
  )
}

export function SeriesLink({
  id,
  className,
  children,
}: {
  id?: string
  className?: string
  children: ReactNode
}) {
  const { href, go } = useApp()
  const filters = id ? { series: id } : {}
  return (
    <a
      href={href('series', filters)}
      className={className}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        go('series', filters)
      }}
    >
      {children}
    </a>
  )
}

export function IconBtn({
  title,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={title} title={title} className={'icon ' + className} {...props}>
      {children}
    </button>
  )
}
export function Input({
  label,
  value,
  onChange,
  area = false,
  required = false,
  type = 'text',
  placeholder = '',
  min,
  step,
}: {
  label: string
  value: string
  onChange: (s: string) => void
  area?: boolean
  required?: boolean
  type?: string
  placeholder?: string
  min?: number
  step?: number | string
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required && <em> *</em>}
      </span>
      {area ? (
        <textarea
          rows={3}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          type={type}
          value={value}
          min={min}
          step={step}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  )
}
export function Toggle({
  children,
  onChange,
  value,
}: {
  children: ReactNode
  value: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  )
}
export function SearchBox({
  value,
  onChange,
  placeholder = '搜尋…',
}: {
  value: string
  onChange: (s: string) => void
  placeholder?: string
}) {
  return (
    <div className="searchbox">
      <Search size={18} />
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
export function Modal({
  title,
  children,
  ok = '儲存',
  onOk,
  wide = false,
  danger = false,
  extra,
  busy = false,
  error = '',
  onDismiss,
}: {
  title: string
  children: ReactNode
  ok?: string
  onOk?: () => void
  wide?: boolean
  danger?: boolean
  extra?: ReactNode
  busy?: boolean
  error?: string
  onDismiss?: () => void
}) {
  const { close, busy: writing } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  const dismiss = () => {
    if (busy) return
    if (onDismiss) onDismiss()
    else if (!writing) close()
  }
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    const search = d.querySelector<HTMLInputElement>('.picker input')
    if (search) search.focus()
    else d.focus()
    return () => d.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      className={wide ? 'wide' : ''}
      onClick={(e) => {
        if (e.target === ref.current) {
          const b = ref.current.getBoundingClientRect()
          if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
            dismiss()
        }
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <IconBtn title="關閉" onClick={dismiss}>
          <X />
        </IconBtn>
      </div>
      <div className="modal-body">{children}</div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {(onOk || extra) && (
        <div className="modal-foot">
          {extra}
          {onOk && (
            <>
              <button className="btn cancel" disabled={busy || writing} onClick={dismiss}>
                取消
              </button>
              <button
                className={'btn ' + (danger ? 'danger' : 'primary')}
                disabled={busy || writing}
                onClick={onOk}
              >
                {busy || writing ? '處理中…' : ok}
              </button>
            </>
          )}
        </div>
      )}
    </dialog>
  )
}
export function Confirm({
  title,
  children,
  ok = '確認',
  action,
  danger = false,
}: {
  title: string
  children: ReactNode
  ok?: string
  action: () => void
  danger?: boolean
}) {
  const { close } = useApp()
  return (
    <Modal
      title={title}
      ok={ok}
      onOk={() => {
        close()
        action()
      }}
      danger={danger}
    >
      <p>{children}</p>
    </Modal>
  )
}
const waiting = new WeakMap<Element, () => void>()
let observer: IntersectionObserver | undefined
function nearScreen(element: Element, load: () => void) {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          observer!.unobserve(entry.target)
          waiting.get(entry.target)?.()
          waiting.delete(entry.target)
        }
    },
    { rootMargin: '400px' },
  )
  waiting.set(element, load)
  observer.observe(element)
  return () => {
    waiting.delete(element)
    observer!.unobserve(element)
  }
}

export function Picture({
  photo,
  defer = false,
  full = false,
  alt = '',
  className = '',
}: {
  photo?: Photo
  defer?: boolean
  full?: boolean
  alt?: string
  className?: string
}) {
  const key = photo?.key
  const cloud = useApp()?.cloud
  const version = key && cloud?.objectId(key)
  const placeholder = useRef<HTMLSpanElement>(null)
  const [img, setImg] = useState<{ key: string; version?: string; url: string }>()
  useEffect(() => {
    if (!key) return
    let alive = true,
      url = ''
    const preview = full && cloud?.preview(key)
    if (preview) {
      url = URL.createObjectURL(preview)
      setImg({ key, version, url })
    }
    const load = () =>
      imageBlob(key, full ? 'full' : 'thumb')
        .then((blob) => {
          if (alive) {
            if (url) URL.revokeObjectURL(url)
            url = URL.createObjectURL(blob)
            setImg({ key, version, url })
          }
        })
        .catch(() => {})
    const stop =
      defer && placeholder.current && typeof IntersectionObserver !== 'undefined'
        ? nearScreen(placeholder.current, load)
        : undefined
    if (!stop) void load()
    return () => {
      stop?.()
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [key, full, defer, cloud, version])
  const src = key && img?.key === key && img.version === version ? img.url : ''
  return src ? (
    <img
      src={src}
      alt={alt}
      draggable={false}
      className={className}
      decoding="async"
      loading={full || defer ? 'eager' : 'lazy'}
    />
  ) : (
    <span ref={placeholder} className={'no-img ' + className}>
      <ImageIcon />
    </span>
  )
}
export function GroupIcon({ group }: { group: Entity }) {
  if (group.image) return <Picture className="group-icon" photo={group.image} alt={group.name} />
  return <span className="group-icon letter">{group.name.slice(0, 3)}</span>
}
export type Option = { id: string; name: string; keywords?: string }
type PickProps = {
  label: string
  options: Option[] | readonly string[]
  value: string
  onChange: (id: string) => void
  placeholder?: string
  required?: boolean
  add?: () => void
  hint?: string
  compact?: boolean
  clear?: boolean
}
function Picker({ options, label, placeholder, onChange, value, clear, add }: PickProps) {
  const { close } = useApp()
  const [query, set] = useState('')
  const [limit, more] = useState(80)
  const items = options
    .map((o) => (typeof o === 'string' ? { name: o, id: o, keywords: '' } : o))
    .filter((o) => !query || contains(o.name + ' ' + (o.keywords || ''), query))
  const pick = (id: string) => {
    close()
    onChange(id)
  }
  return (
    <Modal title={label}>
      <div className="picker stack">
        <SearchBox value={query} onChange={set} placeholder={'搜尋' + label + '…'} />
        <div className="options">
          {clear && !query && (
            <button onClick={() => pick('')}>
              {placeholder || '不指定'}
              {!value && <Check />}
            </button>
          )}
          {items.slice(0, limit).map((o) => (
            <button key={o.id} className={value === o.id ? 'chosen' : ''} onClick={() => pick(o.id)}>
              {o.name}
              {value === o.id && <Check />}
            </button>
          ))}
          {items.length > limit && <button onClick={() => more(limit + 80)}>顯示更多</button>}
          {!items.length && <p className="muted">沒有符合的選項</p>}
        </div>
        {add && (
          <button
            className="btn soft"
            onClick={() => {
              close()
              add()
            }}
          >
            <Plus />
            新增{label}
          </button>
        )}
      </div>
    </Modal>
  )
}
export function Pick(props: PickProps) {
  const { show } = useApp()
  const { value, options, label, required, placeholder, compact, add } = props
  const opt = options.find((o) => (typeof o === 'string' ? o : o.id) === value)
  const name = typeof opt === 'string' ? opt : opt?.name
  return (
    <div className={'field ' + (compact ? 'compact' : '')}>
      {!compact && (
        <div className="row between">
          <span>
            {label}
            {required && <em> *</em>}
            {props.hint && <small>（{props.hint}）</small>}
          </span>
          {add && (
            <button type="button" className="link" onClick={add}>
              <Plus />
              新增{label}
            </button>
          )}
        </div>
      )}
      <div className="row tight">
        <button
          type="button"
          aria-label={label}
          className={'pick ' + (name ? '' : 'muted')}
          onClick={() => show(<Picker {...props} />)}
        >
          <span>{name || placeholder || '選擇' + label}</span>
          <ChevronDown size={16} />
        </button>
      </div>
    </div>
  )
}
export function entityOptions(idx: Index, k: Kind, filter?: (e: Entity) => boolean) {
  return idx
    .menu(k)
    .filter((e) => !filter || filter(e))
    .map((e) => ({
      id: e.id,
      name: idx.label(e),
      keywords: k === 'batch' ? idx.batchTerms(e) : idx.terms(e),
    }))
}
export function EntityPick({
  kind,
  filter,
  options,
  ...props
}: Omit<PickProps, 'label' | 'options'> & {
  kind: Kind
  filter?: (e: Entity) => boolean
  options?: Option[]
}) {
  const { idx } = useApp()
  return <Pick label={kinds[kind]} options={options || entityOptions(idx, kind, filter)} {...props} />
}
export function Arrows({ i, total, onMove }: { i: number; total: number; onMove: (by: number) => void }) {
  return (
    <div className="row tight">
      <IconBtn title="上移" disabled={i === 0} onClick={() => onMove(-1)}>
        <ArrowUp />
      </IconBtn>
      <IconBtn title="下移" disabled={i === total - 1} onClick={() => onMove(1)}>
        <ArrowDown />
      </IconBtn>
    </div>
  )
}
export function Empty({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <ImageIcon size={36} />
      <h3>{text}</h3>
      {children}
    </div>
  )
}
export function Section({
  title,
  children,
  icon,
}: {
  title: string
  children?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="section">
      <h2>
        {icon}
        {title}
      </h2>
      {children}
    </div>
  )
}
