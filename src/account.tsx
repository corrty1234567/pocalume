import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Cloud, LogOut, RefreshCw } from 'lucide-react'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Library } from './model'
import { CloudLibrary } from './cloud'
import { connect, loadLibrary, localCopy, localMedia } from './storage'
import './account.css'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
const preview = loopback && !url && !key
const returnTo = 'pocalume-return'
const pendingFlow = 'pocalume-google-flow'
const googleId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
type Ready = { library: Library; cloud?: CloudLibrary }

function createBackend() {
  const localServer = loopback && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url)
  if (!url || !key?.startsWith('sb_publishable_') || (!localServer && !/^https:\/\//.test(url))) return
  try {
    // Exchange each callback once, using the verifier for the initiating tab.
    return createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: false } })
  } catch {
    return
  }
}
const backend = createBackend()

type GoogleIdentity = {
  initialize(config: {
    client_id: string
    nonce: string
    ux_mode: 'popup'
    callback: (value: { credential: string }) => void
  }): void
  renderButton(target: HTMLElement, options: Record<string, string | number>): void
}
function googleIdentity() {
  return (window as Window & { google?: { accounts?: { id?: GoogleIdentity } } }).google?.accounts?.id
}
function GoogleLogin({ client, fail }: { client: SupabaseClient; fail: (s: string) => void }) {
  const target = useRef<HTMLDivElement>(null)
  const [popup, available] = useState(false)
  const [busy, wait] = useState(false)
  useEffect(() => {
    const host = target.current
    if (!googleId || !host) return
    let active = true
    let inFlight = false
    const script = document.createElement('script')
    async function render() {
      const id = googleIdentity()
      if (!id || !active || !host) return
      const nonce = crypto.randomUUID() + crypto.randomUUID()
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce))
      const hash = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
      if (!active) return
      id.initialize({
        client_id: googleId,
        nonce: hash,
        ux_mode: 'popup',
        callback: async ({ credential }) => {
          if (!active || inFlight) return
          inFlight = true
          wait(true)
          fail('')
          try {
            const result = await client.auth.signInWithIdToken({
              provider: 'google',
              token: credential,
              nonce,
            })
            if (result.error || !result.data.session) throw result.error
            // SIGNED_IN reloads this tab with the persisted session.
          } catch {
            if (!active) return
            fail('Google 登入驗證失敗。請確認 Google 用戶端 ID 和 Supabase 設定一致，再試一次。')
            inFlight = false
            wait(false)
            void render().catch(() => available(false))
          }
        },
      })
      host.replaceChildren()
      id.renderButton(host, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'signin_with',
        width: Math.min(320, host.clientWidth),
      })
      available(true)
    }
    const start = () => void render().catch(() => available(false))
    if (googleIdentity()) start()
    else {
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.onload = start
      document.head.append(script)
    }
    return () => {
      active = false
      script.remove()
      host.replaceChildren()
    }
  }, [client, fail])
  return (
    <div className="stack snug">
      <div ref={target} className="google-login" hidden={busy} />
      {busy && <small role="status">正在驗證 Google 帳號…</small>}
      <button
        className={popup ? 'link' : 'btn sign-in'}
        disabled={busy}
        onClick={async () => {
          wait(true)
          try {
            await login(client)
          } catch {
            fail('無法開始登入，請允許瀏覽器儲存網站資料後再試。')
            wait(false)
          }
        }}
      >
        {!popup && <img src="/google.png" width="20" height="20" alt="" />}
        {popup ? '改用網頁跳轉登入' : '使用 Google 登入'}
      </button>
    </div>
  )
}

async function login(client: SupabaseClient) {
  sessionStorage.setItem(returnTo, location.pathname + location.search + location.hash)
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: location.origin + '/',
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  })
  if (error || !data.url) throw error
  if (data.flowId) sessionStorage.setItem(pendingFlow, data.flowId)
  else sessionStorage.removeItem(pendingFlow)
  location.assign(data.url)
}
function signInError(code?: string, status?: number) {
  switch (code) {
    case 'flow_state_already_used':
      return googleId
        ? '這次登入轉址已經用過。請點上方 Google 按鈕，在彈出視窗重新登入。'
        : '這次登入轉址已經用過。請關閉其他登入分頁，在無痕視窗重新開始登入。'
    case 'pkce_code_verifier_not_found':
    case 'bad_code_verifier':
      return '找不到相符的登入驗證資料。請允許網站儲存資料，並在同一個瀏覽器分頁重新登入。'
    case 'flow_state_not_found':
    case 'flow_state_expired':
      return '這次登入連結已使用或過期。請重新登入，避免重新整理 Google 返回的頁面。'
    case 'signup_disabled':
      return '網站未開放新帳號註冊。請聯絡管理員檢查 Supabase 的註冊設定。'
    case 'access_denied':
      return 'Google 授權未完成。請重新登入並同意授權，或確認帳號有測試權限。'
    case 'bad_oauth_callback':
    case 'bad_oauth_state':
      return 'Google 回傳驗證失敗。請確認 Supabase 的 Google 設定和回呼網址。'
  }
  if (status === 0) return '無法連線到 Supabase，請確認網路連線後再登入。'
  if (status === 429) return '登入次數過多，請稍後再試。'
  const reason = code && /^[a-z_]{2,48}$/.test(code) ? code : status || 'auth_error'
  return '登入驗證失敗（' + reason + '）。請重新登入。若仍失敗，請提供括號內的錯誤代碼。'
}
async function sessionForPage(client: SupabaseClient) {
  const query = new URLSearchParams(location.search)
  const hash = new URLSearchParams(location.hash.slice(1))
  const get = (name: string) => query.get(name) || hash.get(name)
  const failure = get('error_code') || get('error')
  const code = query.get('code')
  if (!failure && !code) return client.auth.getSession()
  history.replaceState(null, '', location.pathname)
  const flowId = sessionStorage.getItem(pendingFlow)
  sessionStorage.removeItem(pendingFlow)
  if (failure === 'flow_state_already_used') {
    const existing = await client.auth.getSession()
    if (existing.data.session) return existing
  }
  if (failure || !code)
    return { data: { session: null }, error: { code: failure ?? 'auth_error', status: undefined } }
  return client.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined)
}
function resume() {
  const path = sessionStorage.getItem(returnTo)
  sessionStorage.removeItem(returnTo)
  if (path && path.startsWith('/') && new URL(path, location.origin).origin === location.origin) {
    history.replaceState(null, '', path)
  }
}

export function Start({ children }: { children: (ready: Ready) => ReactNode }) {
  const [ready, setReady] = useState<Ready>()
  const [phase, show] = useState<'loading' | 'login' | 'failed' | 'config'>('loading')
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  useEffect(() => {
    if (preview) {
      loadLibrary()
        .then((library) => setReady({ library }))
        .catch(() => {
          fail('本機預覽無法讀取圖鑑，請允許瀏覽器儲存資料。')
          show('failed')
        })
      return
    }
    const client = backend
    if (!client) {
      show('config')
      return
    }
    let active = true
    let owner: string | null | undefined
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id ?? null
      if (owner !== undefined && owner !== next) {
        active = false
        setReady(undefined)
        document.body.classList.remove('locked')
        if (owner === null && next) location.reload()
        else location.replace('/')
      }
    })
    async function openAccount(client: SupabaseClient) {
      const {
        data: { session },
        error,
      } = await sessionForPage(client)
      if (!active) return
      resume()
      owner = session?.user.id ?? null
      if (!session) {
        if (error) fail(signInError(error.code, error.status))
        show('login')
        return
      }
      const cloud = new CloudLibrary(client, session.user)
      const snapshot = await cloud.read()
      if (!active) return
      connect(cloud)
      setReady({ library: cloud.accept(snapshot), cloud })
    }
    openAccount(client).catch((e: Error) => {
      if (active) {
        fail(e.message)
        show('failed')
      }
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])
  async function perform(action: () => Promise<unknown>, message: string) {
    wait(true)
    fail('')
    try {
      await action()
    } catch {
      fail(message)
    } finally {
      wait(false)
    }
  }
  if (ready) return children(ready)
  return (
    <div className="account-screen">
      <div className="account-card stack">
        <div className="brand">
          <img src="/mark.svg" alt="" />
          Pocalume
        </div>
        {phase === 'loading' && <p role="status">正在開啟圖鑑…</p>}
        {phase === 'login' && (
          <>
            <div>
              <h1>登入你的私人圖鑑</h1>
              <p>在手機和電腦上同步你的小卡收藏。</p>
            </div>
            <GoogleLogin client={backend!} fail={fail} />
            <small className="row tight">
              <Cloud />
              照片、收藏進度與設定會自動儲存至雲端
            </small>
          </>
        )}
        {phase === 'config' && (
          <>
            <h1>尚未連接雲端圖鑑</h1>
            <p>請依照專案 README 設定 Supabase，並在 Vercel 填入專案網址與公開金鑰後重新部署。</p>
            <small>舊版圖鑑仍在原本的瀏覽器。完成設定後可以匯入雲端。</small>
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                perform(async () => {
                  const lib = await localCopy()
                  if (!lib) throw Error()
                  await (await import('./backup')).exportData(lib, localMedia)
                }, '找不到可匯出的完整資料，請使用原本儲存圖鑑的瀏覽器。')
              }
            >
              匯出本機備份
            </button>
          </>
        )}
        {phase === 'failed' && (
          <>
            <h1>無法開啟圖鑑</h1>
            <button className="btn primary" onClick={() => location.reload()}>
              <RefreshCw />
              再試一次
            </button>
            {backend && (
              <button
                className="btn"
                onClick={() =>
                  void backend.auth.signOut({ scope: 'local' }).then(() => location.replace('/'))
                }
              >
                <LogOut />
                重新登入
              </button>
            )}
          </>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
      </div>
    </div>
  )
}
