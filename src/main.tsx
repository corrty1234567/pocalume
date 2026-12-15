import { createRoot } from 'react-dom/client'
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  Album,
  BookHeart,
  Check,
  ChevronDown,
  CircleUserRound,
  Database,
  Heart,
  House,
  LayoutGrid,
  Menu,
  Moon,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Sun,
  UsersRound,
  X,
} from 'lucide-react'
import '@fontsource-variable/nunito'
import '@fontsource-variable/noto-sans-tc'
import './style.css'
import { makeIndex, type Filters, type Library, type Settings as Preferences } from './model'
import { discard, loadLibrary, saveLibrary, type Media } from './storage'
import { Context, GroupIcon, IconBtn, Picture, pages, type Page } from './ui'
import { Browse, Home, Pins, SeriesPage } from './browse'
import { makeRoutes } from './routes'
import { CardForm } from './forms'
import { Gallery } from './gallery'
import { SettingsPage } from './settings'

const routes = {
  home: House,
  cards: LayoutGrid,
  groups: UsersRound,
  series: Album,
  owned: BookHeart,
  wish: Heart,
  manage: Database,
  settings: Settings,
}
function App({ initial }: { initial: Library }) {
  const [data, set] = useState(initial)
  const idx = useMemo(() => makeIndex(data.entities), [data.entities])
  const { href, read } = useMemo(() => makeRoutes(data.entities), [data.entities])
  const [route, routeTo] = useState(() => read(location))
  const { page, filters, q, seriesId } = route
  const series = seriesId ? idx.get(seriesId) : undefined
  const query = useDeferredValue(q)
  const [revision, bump] = useState(0)
  const [modals, stack] = useState<ReactNode[]>([])
  const [mobile, toggle] = useState(false)
  const [profile, open] = useState(false)
  const [busy, wait] = useState(false)
  const [message, say] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const account = useRef<HTMLDivElement>(null)
  const writing = useRef(false)
  const timer = useRef(0)
  const s = data.settings
  function toast(msg: string) {
    say(msg)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => say(''), 3600)
  }
  async function save(next: Library, msg?: string, imported?: Map<string, Media>) {
    if (writing.current) return false
    writing.current = true
    wait(true)
    try {
      await saveLibrary(next, data, imported)
      set(next)
      if (msg) toast(msg)
      return true
    } catch (err) {
      window.alert(
        (err as Error).name === 'QuotaExceededError'
          ? '儲存空間不足，請匯出備份並釋出空間再試。'
          : '儲存失敗。' + (err as Error).message,
      )
      return false
    } finally {
      writing.current = false
      wait(false)
    }
  }
  function settings(p: Partial<Preferences>) {
    void save({ ...data, settings: { ...s, ...p } })
  }
  function show(node: ReactNode) {
    stack((a) => [...a, node])
    open(false)
    toggle(false)
  }
  function close(n = 1) {
    stack((a) => a.slice(0, -n))
  }
  function reset() {
    routeTo(read(location))
    bump((n) => n + 1)
    stack([])
    toggle(false)
    open(false)
    window.scrollTo(0, 0)
  }
  function go(page: Page, f: Filters = {}, q = '') {
    const url = href(page, f, q)
    if (url !== location.pathname + location.search + location.hash) history.pushState(null, '', url)
    reset()
  }
  function find(q: string) {
    if (page !== 'cards') go('cards', {}, q)
    else {
      history.replaceState(null, '', href('cards', {}, q))
      routeTo({ page: 'cards', q, filters: {} })
      if (!route.q) bump((n) => n + 1)
    }
  }
  useEffect(() => {
    document.documentElement.dataset.theme = s.dark ? 'dark' : 'light'
    document.title = (series ? series.name + ' · ' + idx.name(series.group) : pages[page]) + ' · Pocalume'
  }, [s.dark, page, series, idx])
  useEffect(() => {
    if (!seriesId) return
    const canonical = href('series', { series: seriesId })
    if (location.pathname !== canonical) history.replaceState(null, '', canonical + location.search)
    if (!series) routeTo(read(location))
  }, [seriesId, series, href, read])
  useEffect(() => {
    if (!modals.length && !writing.current) discard()
    document.body.classList.toggle('locked', !!modals.length || mobile)
  }, [modals.length, mobile])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        search.current?.focus()
      }
      if (e.key === 'Escape') {
        toggle(false)
        open(false)
        search.current?.blur()
      }
    }
    function outside(e: PointerEvent) {
      if (!account.current?.contains(e.target as Node)) open(false)
    }
    window.addEventListener('popstate', reset)
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('popstate', reset)
      document.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', outside)
    }
  }, [read])
  function nav(keys: Page[]) {
    return keys.map((k) => {
      const Icon = routes[k]
      return (
        <a
          key={k}
          href={href(k)}
          className={'nav-item ' + (k === page ? 'current' : '')}
          aria-current={k === page ? 'page' : undefined}
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
              e.preventDefault()
              go(k)
            }
          }}
        >
          <Icon />
          {pages[k]}
        </a>
      )
    })
  }
  const notice = message && (
    <div role="status" className="toast">
      <Check size={17} />
      {message}
    </div>
  )
  const lastDialog = document.querySelectorAll('dialog[open]')
  return (
    <Context.Provider value={{ data, idx, busy, save, go, href, show, close, settings, toast }}>
      {mobile && <button className="scrim" aria-label="關閉選單" onClick={() => toggle(false)} />}
      <aside className={mobile ? 'shown' : ''}>
        <div className="brand-row">
          <a
            href={href('home')}
            className="brand"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
              e.preventDefault()
              go('home')
            }}
          >
            <img src="/mark.svg" alt="" />
            Pocalume
          </a>
          <IconBtn title="收合選單" className="mobile" onClick={() => toggle(false)}>
            <PanelLeftClose />
          </IconBtn>
        </div>
        <div className="side-scroll">
          <nav>{nav(['home', 'cards', 'groups', 'series', 'owned', 'wish'])}</nav>
          <div className="pinned">
            <div className="side-title">
              常用團體
              <IconBtn title="管理常用團體" onClick={() => show(<Pins />)}>
                <Plus />
              </IconBtn>
            </div>
            {s.pins.map((id) => {
              const g = idx.get(id)
              return (
                g && (
                  <button key={id} className="nav-item" onClick={() => go('cards', { group: id })}>
                    <GroupIcon group={g} />
                    {g.name}
                  </button>
                )
              )
            })}
          </div>
        </div>
        <nav className="bottom-nav">{nav(['manage', 'settings'])}</nav>
      </aside>
      <main>
        <div className="shell">
          <header>
            <IconBtn className="mobile" title="開啟選單" onClick={() => toggle(true)}>
              <Menu />
            </IconBtn>
            <div className="global">
              <Search />
              <input
                ref={search}
                type="text"
                value={q}
                aria-label="全站搜尋"
                placeholder="搜尋小卡、團體、成員、系列…"
                onChange={(e) => find(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) go('cards', {}, q)
                }}
              />
              {!q && <span className="phone-hint">搜尋小卡…</span>}
              {q ? (
                <IconBtn title="清除搜尋" onClick={() => find('')}>
                  <X />
                </IconBtn>
              ) : (
                <kbd>{/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd>
              )}
            </div>
            <div className="spacer" />
            <IconBtn
              className="theme"
              title={'切換' + (s.dark ? '淺色' : '深色') + '模式'}
              onClick={() => settings({ dark: !s.dark })}
            >
              {s.dark ? <Sun /> : <Moon />}
            </IconBtn>
            <button
              className="btn primary add-card"
              aria-label="新增小卡"
              onClick={() => show(<CardForm seriesId={series?.id} />)}
            >
              <Plus />
              <span>新增小卡</span>
            </button>
            <div className="account" ref={account}>
              <button aria-label="個人選單" onClick={() => open(!profile)}>
                {s.avatar ? <Picture photo={s.avatar} /> : <img src="/lumi.svg" alt="" />}
                <ChevronDown size={16} />
              </button>
              {profile && (
                <div className="popover">
                  <strong>{s.nickname}</strong>
                  <button onClick={() => go('settings')}>
                    <CircleUserRound />
                    個人設定
                  </button>
                  <button onClick={() => go('manage')}>
                    <Database />
                    管理與備份
                  </button>
                </div>
              )}
            </div>
          </header>
          <div className="content" key={revision}>
            {page === 'home' ? (
              <Home />
            ) : page === 'cards' || page === 'wish' || page === 'owned' ? (
              <Gallery page={page} init={filters} q={query} />
            ) : page === 'settings' ? (
              <SettingsPage />
            ) : seriesId !== undefined ? (
              <SeriesPage series={series} />
            ) : (
              <Browse page={page} />
            )}
          </div>
        </div>
      </main>
      {modals.map((node, i) => (
        <div key={i}>{node}</div>
      ))}
      {notice &&
        (!modals.length
          ? notice
          : lastDialog.length === modals.length
            ? createPortal(notice, lastDialog[modals.length - 1])
            : null)}
    </Context.Provider>
  )
}
const root = createRoot(document.getElementById('root')!)
loadLibrary()
  .then((initial) => root.render(<App initial={initial} />))
  .catch(() =>
    root.render(
      <div className="empty">
        <h2>無法開啟本機圖鑑</h2>
        <p>請允許瀏覽器儲存網站資料，然後重新整理。</p>
        <button className="btn primary" onClick={() => location.reload()}>
          重新整理
        </button>
      </div>,
    ),
  )
