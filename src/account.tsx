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
type Ready = { library: Library; cloud?: CloudLibrary }

function createBackend() {
  const localServer = loopback && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url)
  if (!url || !key?.startsWith('sb_publishable_') || (!localServer && !/^https:\/\//.test(url))) return
  try {
    return createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: true } })
  } catch {
    return
  }
}
const backend = createBackend()

async function login(client: SupabaseClient) {
  const path = location.pathname + location.search
  if (!new URLSearchParams(location.search).has('code')) sessionStorage.setItem(returnTo, path)
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + '/', queryParams: { prompt: 'select_account' } },
  })
  if (error) throw error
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
      } = await client.auth.getSession()
      if (!active) return
      if (error) throw Error('登入狀態無法驗證，請重新登入。')
      owner = session?.user.id ?? null
      if (!session) {
        if (
          new URLSearchParams(location.search).has('code') ||
          location.hash.includes('error=') ||
          new URLSearchParams(location.search).has('error')
        ) {
          history.replaceState(null, '', '/')
          fail('登入未完成，請重新選擇 Google 帳號。')
        }
        show('login')
        return
      }
      resume()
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
