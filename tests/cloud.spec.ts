import { test, expect, type Page } from '@playwright/test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { createHash } from 'node:crypto'
import { ZipWriter, Uint8ArrayWriter, TextReader } from '@zip.js/zip.js'
import { readFile } from 'node:fs/promises'
import { fixture } from './fixtures'
import type { Library } from '../src/model'

const baseURL = 'http://127.0.0.1:4182'
test.use({ baseURL })

async function thumbnailCount(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('pocalume-thumbnails')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const count = db.transaction('images').objectStore('images').count()
    db.close()
    return new Promise<number>((resolve, reject) => {
      count.onsuccess = () => resolve(count.result)
      count.onerror = () => reject(count.error)
    })
  })
}

// Local stand-in for Auth, PostgREST and private Storage. Run the real
// browser SDK and HTTP multipart uploads without external accounts.
function mockCloud() {
  const user = {
    id: '00000000-0000-4000-a000-000000000001',
    email: 'one@example.invalid',
    app_metadata: { provider: 'google' },
    user_metadata: {},
    aud: 'authenticated',
  }
  const state = {
    record: null as null | { revision: number; library: Library; objects: Record<string, string> },
    files: new Map<string, Blob>(),
    failUpload: false,
    gets: [] as string[],
    challenges: new Map<string, string>(),
    exchanges: 0,
    nonceHash: '',
  }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, baseURL)
    const path = url.pathname
    res.setHeader('Access-Control-Allow-Origin', baseURL)
    res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || '*')
    res.setHeader('Access-Control-Allow-Methods', 'POST,GET,OPTIONS,PATCH,DELETE')
    res.setHeader('Content-Type', 'application/json')
    const send = (data: unknown, status = 200) => {
      res.statusCode = status
      res.end(JSON.stringify(data))
    }
    if (req.method === 'OPTIONS') return send(null, 204)
    if (path === '/auth/v1/authorize') {
      if (url.searchParams.get('provider') !== 'google' || !url.searchParams.has('code_challenge'))
        return send({}, 400)
      const code = crypto.randomUUID()
      state.challenges.set(code, url.searchParams.get('code_challenge')!)
      res.writeHead(302, { Location: baseURL + '/?code=' + code })
      return res.end()
    }
    if (path === '/auth/v1/token') {
      state.exchanges++
      let body = ''
      for await (const chunk of req) body += chunk
      const { auth_code, code_verifier, provider, id_token, nonce, refresh_token } = JSON.parse(body)
      if (url.searchParams.get('grant_type') === 'refresh_token') {
        if (refresh_token !== 'test-refresh') return send({}, 400)
      } else if (url.searchParams.get('grant_type') === 'id_token') {
        if (
          provider !== 'google' ||
          id_token !== 'test-google' ||
          createHash('sha256').update(nonce).digest('hex') !== state.nonceHash
        )
          return send({ message: 'Invalid token' }, 400)
      } else {
        const challenge = createHash('sha256').update(code_verifier).digest('base64url')
        if (state.challenges.get(auth_code) !== challenge)
          return send({ code: 'bad_code_verifier', message: 'Mismatch' }, 400)
        state.challenges.delete(auth_code)
      }
      return send({
        access_token: 'test-token',
        refresh_token: 'test-refresh',
        token_type: 'bearer',
        expires_in: 3600,
        user,
      })
    }
    if (req.headers.authorization !== 'Bearer test-token') return send({ message: 'not signed in' }, 401)
    if (path === '/auth/v1/user') return send(user)
    if (path === '/auth/v1/logout') return send(null, 204)
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk)
    const body = Buffer.concat(chunks)
    const json = () => JSON.parse(body.toString())
    if (path === '/rest/v1/pocalume_libraries') {
      if (req.method === 'GET') {
        const row = state.record
        return send(
          row ? [url.searchParams.get('select') === 'revision' ? { revision: row.revision } : row] : [],
        )
      }
      if (req.method === 'POST' && state.record) return send({ code: '23505' }, 409)
      if (req.method === 'PATCH' && url.searchParams.get('revision') !== 'eq.' + state.record?.revision)
        return send([])
      const row = json()
      if (row.user_id !== user.id) return send({}, 403)
      state.record = row
      return send([{ revision: row.revision }])
    }
    if (path.startsWith('/storage/v1/object/')) {
      const key = path.replace(/^\/storage\/v1\/object\/(authenticated\/)?pocalume\/?/, '')
      if (req.method === 'DELETE') {
        for (const name of json().prefixes) state.files.delete(name)
        return send([])
      }
      if (!key.startsWith(user.id + '/')) return send({}, 403)
      if (req.method === 'POST') {
        if (state.failUpload && key.endsWith('/full')) return send({ message: 'quota' }, 413)
        const form = await new Response(body, {
          headers: { 'content-type': req.headers['content-type']! },
        }).formData()
        const file = form.get('')
        if (!(file instanceof Blob) || !file.size) return send({}, 400)
        state.files.set(key, file)
        return send({ Key: key })
      }
      const file = state.files.get(key)
      if (!file) return send({}, 404)
      state.gets.push(key)
      res.setHeader('Content-Type', file.type)
      return res.end(Buffer.from(await file.arrayBuffer()))
    }
    send({}, 404)
  })
  return { server, state }
}

async function localLibrary(page: Page) {
  await page.evaluate(async (lib) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('pocalume', 1)
      req.onupgradeneeded = () => {
        req.result.createObjectStore('state')
        req.result.createObjectStore('media')
      }
      req.onerror = () => reject(req.error)
      req.onsuccess = () => resolve(req.result)
    })
    const blob = await (await fetch('/mark.svg')).blob()
    const tx = db.transaction(['state', 'media'], 'readwrite')
    tx.objectStore('state').put({ schema: 2, version: 1, lib }, 'main')
    for (const key of ['front', 'back'])
      tx.objectStore('media').put({ thumb: blob, full: blob, original: blob }, key)
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    db.close()
  }, fixture())
}

const googleScript = 'https://accounts.google.com/gsi/client'
async function draftArchive() {
  const lib = fixture()
  for (const c of lib.cards) {
    c.front = { key: 'newfront' }
    c.back = { key: 'newback' }
  }
  const zip = new ZipWriter(new Uint8ArrayWriter(), { level: 0, useWebWorkers: false })
  const files: Record<string, string> = {}
  const svg = await readFile('public/lumi.svg', 'utf8')
  for (const key of ['newfront', 'newback'])
    for (const part of ['thumb', 'full', 'original']) {
      const name = 'media/' + key + '/' + part
      files[name] = 'image/svg+xml'
      await zip.add(name, new TextReader(svg))
    }
  await zip.add('pocalume.json', new TextReader(JSON.stringify({ schema: 'draft-1', lib, files })))
  return { name: 'draft.zip', mimeType: 'application/zip', buffer: Buffer.from(await zip.close()) }
}

test('draft ZIP requires confirmation and never replaces existing cloud pictures', async ({ page }) => {
  const { server, state } = mockCloud()
  server.listen(4183, '127.0.0.1')
  await once(server, 'listening')
  try {
    await page.route(googleScript, (route) => route.abort())
    await page.goto('/')
    await localLibrary(page)
    await page.getByRole('button', { name: '使用 Google 登入' }).click()
    await page.getByRole('button', { name: '匯入雲端' }).click()
    await page.getByRole('button', { name: '確認匯入' }).click()
    await expect(page.locator('article')).toHaveCount(4)
    const paths = Array.from(state.files.keys())
    const file = await draftArchive()
    await page.getByRole('link', { name: '網站設定' }).click()
    await page.getByLabel('匯入備份').setInputFiles(file)
    await expect(page.locator('dialog')).toContainText('確認合併')
    await expect(page.locator('dialog')).not.toContainText('覆蓋並還原')
    expect(state.files.size).toBe(6)
    expect(state.record?.revision).toBe(1)
    await page.getByRole('button', { name: '確認合併' }).click()
    await expect(page.locator('article')).toHaveCount(8)
    expect(state.files.size).toBe(12)
    expect(paths.every((key) => state.files.has(key))).toBe(true)
    await page.reload()
    await expect(page.locator('article')).toHaveCount(8)
    await page.getByRole('link', { name: '網站設定' }).click()
    await page.getByLabel('匯入備份').setInputFiles(file)
    await expect(page.getByText(/沒有可新增的暫存資料/)).toBeVisible()
    expect(state.record?.revision).toBe(2)
  } finally {
    server.closeAllConnections()
    server.close()
  }
})

test('a copied card follows the saved series order on a second device', async ({ page, browser }) => {
  const { server } = mockCloud()
  server.listen(4183, '127.0.0.1')
  await once(server, 'listening')
  const phone = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } })
  try {
    for (const device of [page, phone]) await device.route(googleScript, (route) => route.abort())
    await page.goto('/')
    await localLibrary(page)
    await page.getByRole('button', { name: '使用 Google 登入' }).click()
    await page.getByRole('button', { name: '匯入雲端' }).click()
    await page.getByRole('button', { name: '確認匯入' }).click()
    await expect(page.locator('article')).toHaveCount(4)
    const series = '/series/group_a/series_a'
    await page.goto(series)
    await page.getByRole('button', { name: '製作圖鑑', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: '製作圖鑑' })
    await sheet.getByLabel('圖鑑標題', { exact: true }).fill('系列甲')
    await sheet.getByRole('button', { name: '編輯卡名', exact: true }).click()
    await sheet.getByLabel('選擇要編輯的小卡').selectOption('1')
    await sheet.getByLabel('輸出卡名').fill('A2\n自訂')
    await sheet.getByRole('button', { name: '關閉', exact: true }).click()
    await expect(sheet).toHaveCount(0)
    await page.getByText('一鍵翻轉').click()
    await page.getByText('儲存順序').click()
    await expect(page.getByText('儲存順序')).toHaveCount(0)
    await page.locator('.series-detail article .open-card').first().click()
    await page.getByRole('button', { name: '複製', exact: true }).click()
    await page.getByRole('button', { name: '新增卡名' }).click()
    await page.getByLabel('自訂卡名 1').fill('新版')
    await page.getByRole('button', { name: '儲存小卡' }).click()
    await expect(page.locator('dialog')).toHaveCount(0)
    await phone.goto(series)
    await phone.getByRole('button', { name: '使用 Google 登入' }).click()
    await expect(phone.locator('.caption small')).toHaveText(['A2', 'A1', 'A2'])
    await expect(phone.locator('.caption strong').last()).toContainText('新版')
    await phone.getByRole('button', { name: '製作圖鑑', exact: true }).click()
    const restored = phone.getByRole('dialog', { name: '製作圖鑑' })
    await expect(restored.getByLabel('圖鑑標題', { exact: true })).toHaveValue('系列甲')
    await restored.getByRole('button', { name: '編輯卡名', exact: true }).click()
    await restored.getByLabel('選擇要編輯的小卡').selectOption('0')
    await expect(restored.getByLabel('輸出卡名')).toHaveValue('A2\n自訂')
    await restored.getByLabel('選擇要編輯的小卡').selectOption('2')
    await expect(restored.getByLabel('輸出卡名')).toHaveValue('sa 2.0')
    await expect(restored.getByText('已沿用上次的系列設定')).toBeVisible()
    await expect(restored.getByRole('link', { name: '下載 PNG' })).toBeVisible()
    await phone.screenshot({ path: 'test-results/sheet-series-mobile.png' })
  } finally {
    await phone.close()
    server.closeAllConnections()
    server.close()
  }
})

test('PNG series settings keep unsaved changes on failure and queue edits during a retry', async ({
  page,
}) => {
  const { server, state } = mockCloud()
  const library = fixture()
  for (const card of library.cards) {
    delete card.front
    delete card.back
    card.needsFront = true
  }
  state.record = { revision: 1, library, objects: {} }
  server.listen(4183, '127.0.0.1')
  await once(server, 'listening')
  let resume!: () => void
  const retry = new Promise<void>((resolve) => {
    resume = resolve
  })
  try {
    await page.route(googleScript, (route) => route.abort())
    let writes = 0
    await page.route('**/rest/v1/pocalume_libraries*', async (route) => {
      if (route.request().method() === 'PATCH') {
        writes++
        if (writes === 1) return route.fulfill({ status: 403, json: { message: 'write failed' } })
        if (writes === 2) await retry
      }
      await route.continue()
    })
    await page.goto('/series/group_a/series_a')
    await page.getByRole('button', { name: '使用 Google 登入' }).click()
    await page.getByRole('button', { name: '製作圖鑑', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: '製作圖鑑' })
    const title = sheet.getByLabel('圖鑑標題', { exact: true })
    const close = sheet.getByRole('button', { name: '關閉', exact: true })
    await title.fill('保留輸入')
    await close.click()
    await expect(sheet.getByText('系列設定未儲存')).toBeVisible()
    await expect(title).toHaveValue('保留輸入')
    await sheet.getByRole('button', { name: '重試儲存' }).click()
    await expect.poll(() => writes).toBe(2)
    await title.fill('最新修改')
    await close.click()
    resume()
    await expect(sheet).toHaveCount(0)
    expect(writes).toBe(3)
    expect(state.record.revision).toBe(3)
    expect(Object.values(state.record.library.sheetPresets!)[0].layout.title).toBe('最新修改')
  } finally {
    resume()
    server.closeAllConnections()
    server.close()
  }
})

test('failed refresh stops repeated token requests and keeps the session for recovery', async ({ page }) => {
  const { server, state } = mockCloud()
  server.listen(4183, '127.0.0.1')
  await once(server, 'listening')
  try {
    await page.route(googleScript, (route) => route.abort())
    await page.goto('/')
    await page.getByRole('button', { name: '使用 Google 登入' }).click()
    await expect(page.locator('.empty')).toBeVisible()
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))!
      const session = JSON.parse(localStorage.getItem(key)!)
      localStorage.setItem(key, JSON.stringify({ ...session, expires_at: 1 }))
    })
    let refreshes = 0
    await page.route('**/auth/v1/token?grant_type=refresh_token', (route) => {
      refreshes++
      return route.fulfill({ status: 500, json: { message: 'database unavailable' } })
    })
    await page.route('**/rest/v1/pocalume_libraries**', (route) =>
      route.fulfill({ status: 503, json: { code: 'PGRST000' } }),
    )
    await page.goto('/#cards')
    await page.reload()
    await expect(page.getByRole('heading', { name: '暫時連不上雲端圖鑑' })).toBeVisible()
    await expect(page.getByRole('button', { name: '使用 Google 登入' })).toHaveCount(0)
    await page.getByRole('button', { name: '重新檢查連線' }).click()
    await expect(page.getByRole('alert')).toContainText('503')
    await page.waitForTimeout(1200)
    expect(refreshes).toBe(1)
    expect(state.record).toBeNull()
    await page.unroute('**/rest/v1/pocalume_libraries**')
    await page.unroute('**/auth/v1/token?grant_type=refresh_token')
    await page.getByRole('button', { name: '重新檢查連線' }).click()
    await expect(page.locator('.empty')).toBeVisible()
    await expect(page.getByText('雲端已連線')).toBeVisible()
    expect(state.exchanges).toBe(2)
  } finally {
    server.closeAllConnections()
    server.close()
  }
})

test('reused callback can recover via Google popup without another redirect', async ({ page }) => {
  const { server, state } = mockCloud()
  server.listen(4183, '127.0.0.1')
  await once(server, 'listening')
  try {
    await page.route(googleScript, (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: `
      window.google={accounts:{id:{
        initialize(options){this.config=options},
        renderButton(host){
          const button=document.createElement('button')
          button.textContent='Google popup'
          button.dataset.hash=this.config.nonce
          button.onclick=()=>{this.config.callback({credential:'test-google'});this.config.callback({credential:'test-google'})}
          host.append(button)
        }
      }}}
    `,
      }),
    )
    const failed = '/?error=invalid_request&error_code=flow_state_already_used'
    await page.goto(failed)
    await expect(page.getByRole('alert')).toContainText('轉址已經用過')
    const button = page.getByRole('button', { name: 'Google popup' })
    state.nonceHash = (await button.getAttribute('data-hash'))!
    await button.click()
    await expect(page.locator('.empty')).toBeVisible()
    await page.goto(failed)
    await expect(page.locator('.empty')).toBeVisible()
    await expect(page).toHaveURL(baseURL + '/')
    expect(state.exchanges).toBe(1)
    expect(state.challenges.size).toBe(0)
  } finally {
    server.closeAllConnections()
    server.close()
  }
})

test('Google callbacks use the verifier of their own tab and hide sensitive URL data', async ({
  page,
  context,
}) => {
  const { server, state } = mockCloud()
  server.listen(4183, '127.0.0.1')
  await once(server, 'listening')
  try {
    await context.route(googleScript, (route) => route.abort())
    await page.goto('/?code=no-local-verifier')
    await expect(page.getByRole('alert')).toContainText('同一個瀏覽器分頁')
    await expect(page).toHaveURL(baseURL + '/')
    await page.goto('/?error=server_error&error_code=unexpected_failure&error_description=private-text')
    await expect(page.getByRole('alert')).toContainText('unexpected_failure')
    await expect(page.locator('body')).not.toContainText('private-text')
    await expect(page).toHaveURL(baseURL + '/')
    const other = await context.newPage()
    for (const tab of [page, other]) {
      await tab.goto('/#cards')
      await tab.route('**/auth/v1/authorize**', async (route) => {
        const u = new URL(route.request().url())
        const id = tab === page ? 'first' : 'second'
        state.challenges.set(id, u.searchParams.get('code_challenge')!)
        await route.fulfill({ status: 200, contentType: 'text/html', body: 'Google sign-in' })
      })
      await tab.getByRole('button', { name: '使用 Google 登入' }).click()
      await expect(tab.locator('body')).toContainText('Google sign-in')
    }
    await page.goto('/?code=first')
    await expect(page.getByRole('heading', { name: /小卡圖鑑/ })).toBeVisible()
    await expect(page).toHaveURL(baseURL + '/#cards')
    expect(state.exchanges).toBe(1)
    await other.close()
  } finally {
    server.closeAllConnections()
    server.close()
  }
})

test('private sign-in, local migration, photo uploads, sync, stale edits and sign-out', async ({
  page,
  browser,
}) => {
  const { server, state } = mockCloud()
  server.listen(4183, '127.0.0.1')
  await once(server, 'listening')
  const phone = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } })
  for (const device of [page, phone]) await device.route(googleScript, (route) => route.abort())
  const errors: string[] = []
  for (const device of [page, phone]) device.on('pageerror', (e) => errors.push(e.message))
  const login = (device: Page) => device.getByRole('button', { name: '使用 Google 登入' })
  const alerts: string[] = []
  page.on('dialog', async (d) => {
    alerts.push(d.message())
    await d.accept()
  })
  try {
    await page.goto('/')
    await expect(login(page)).toBeVisible()
    await page.screenshot({ path: 'test-results/sign-in.png' })
    await localLibrary(page)
    await login(page).click()
    await expect(page.getByText('找到舊版本機圖鑑')).toBeVisible()
    expect(state.record).toBeNull()
    expect(state.files.size).toBe(0)
    const upload = async () => {
      await page.getByRole('button', { name: '匯入雲端' }).click()
      await expect(page.locator('dialog')).toContainText('one@example.invalid')
      await page.getByRole('button', { name: '確認匯入' }).click()
    }
    state.failUpload = true
    await upload()
    await expect.poll(() => alerts.length).toBe(1)
    expect(alerts[0]).toContain('圖片未上傳完成')
    expect(state.files.size).toBe(0)
    expect(state.record).toBeNull()
    state.failUpload = false
    await upload()
    await expect(page.locator('article')).toHaveCount(4)
    expect(state.files.size).toBe(6)
    expect(state.record?.revision).toBe(1)
    await expect(page.locator('article .open-card img')).toHaveCount(4)
    await expect.poll(() => thumbnailCount(page)).toBe(2)
    expect(state.gets).toHaveLength(0)
    await phone.goto('/series/group_a/series_a')
    await expect(login(phone)).toBeVisible()
    await phone.screenshot({ path: 'test-results/sign-in-mobile.png' })
    await login(phone).click()
    await expect(phone.locator('.series-detail article img')).toHaveCount(2)
    await expect.poll(() => thumbnailCount(phone)).toBe(1)
    expect(state.gets).toHaveLength(1)
    await phone.reload()
    await expect(phone.locator('.series-detail article img')).toHaveCount(2)
    expect(state.gets).toHaveLength(1)
    expect(state.gets.every((path) => path.endsWith('/thumb'))).toBeTruthy()
    await phone.locator('.open-card').first().click()
    await expect(phone.locator('.lightbox img')).toBeVisible()
    await expect.poll(() => state.gets.some((path) => path.endsWith('/full'))).toBeTruthy()
    await phone.goBack()
    await page.getByRole('button', { name: '切換深色模式' }).click()
    await expect.poll(() => state.record?.revision).toBe(2)
    await phone.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(phone.locator('html')).toHaveAttribute('data-theme', 'dark')
    await phone.reload()
    await expect(phone.locator('article')).toHaveCount(2)
    await page.getByRole('button', { name: '新增小卡' }).click()
    await page.getByRole('button', { name: '新增卡類' }).click()
    await page.getByLabel('卡類名稱').fill('未送出的修改')
    await phone.getByRole('button', { name: '切換淺色模式' }).click()
    await expect.poll(() => state.record?.revision).toBe(3)
    await page.locator('dialog').last().getByRole('button', { name: '儲存', exact: true }).click()
    await expect.poll(() => alerts.length).toBe(2)
    expect(alerts[1]).toContain('其他裝置已更新')
    expect(state.record?.revision).toBe(3)
    await page.reload()
    await expect(page.locator('article')).toHaveCount(4)
    await expect(page.getByText('找到舊版本機圖鑑')).toHaveCount(0)
    await page.getByRole('link', { name: '網站設定' }).click()
    await page.getByLabel('個人頭像').setInputFiles('public/lumi.svg')
    await page.getByRole('button', { name: '套用裁切' }).click()
    await expect.poll(() => state.files.size).toBe(9)
    await expect(page.locator('.account img')).toHaveAttribute('src', /^blob:/)
    await phone.reload()
    await expect(phone.locator('.account img')).toHaveAttribute('src', /^blob:/)
    await page.getByRole('button', { name: '移除個人頭像' }).click()
    await expect.poll(() => state.files.size).toBe(6)
    const originalPaths = Array.from(state.files.keys())
    const backup = page.waitForEvent('download')
    await page.getByRole('button', { name: '匯出備份', exact: true }).click()
    await page.getByLabel('匯入備份').setInputFiles(await (await backup).path())
    await expect(page.locator('dialog')).toContainText('所有裝置')
    await page.getByRole('button', { name: '覆蓋並還原' }).click()
    await expect(page.locator('article .open-card img')).toHaveCount(4)
    expect(state.files.size).toBe(6)
    expect(originalPaths.some((key) => state.files.has(key))).toBeFalsy()
    const previousGets = state.gets.length
    await phone.reload()
    await expect(phone.locator('.series-detail article img')).toHaveCount(2)
    expect(
      state.gets.slice(previousGets).some((path) => !originalPaths.includes(path) && path.endsWith('/thumb')),
    ).toBe(true)
    await page.getByRole('button', { name: '個人選單' }).click()
    await page.getByRole('button', { name: '登出' }).click()
    await expect(login(page)).toBeVisible()
    await expect(page.locator('article')).toHaveCount(0)
    expect(await thumbnailCount(page)).toBe(0)
    expect(errors).toEqual([])
  } finally {
    await phone.close()
    server.closeAllConnections()
    server.close()
  }
})
