import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const googleId = env.VITE_GOOGLE_CLIENT_ID?.trim()
  if (googleId && !/^[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(googleId)) {
    throw Error('VITE_GOOGLE_CLIENT_ID 只能使用 Google 網頁用戶端 ID，請勿填入密鑰。')
  }
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (key && !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw Error('VITE_SUPABASE_PUBLISHABLE_KEY 只能填入 sb_publishable_ 開頭的公開金鑰。')
  }
  const url = env.VITE_SUPABASE_URL?.trim()
  if (
    url &&
    !/^https:\/\/[a-z0-9.-]+\/?$/i.test(url) &&
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url)
  ) {
    throw Error('VITE_SUPABASE_URL 請填入 HTTPS Project URL，請勿使用資料庫連線字串。')
  }
  return {
    plugins: [react()],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/node_modules/@supabase/')) return 'supabase'
          },
        },
      },
    },
  }
})
