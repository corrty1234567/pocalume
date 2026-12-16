import { useEffect, useState, type ReactNode } from 'react'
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
        location.replace('/')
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
            <button
              className="btn sign-in"
              disabled={busy}
              onClick={() => perform(() => login(backend!), '無法開始登入，請稍後再試。')}
            >
              <img src="/google.png" width="20" height="20" alt="" />
              使用 Google 登入
            </button>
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
