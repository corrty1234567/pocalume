import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { fixture } from './fixtures'
import { blank, emptyCard, emptyEntity, emptyRecord, type Library } from '../src/model'
const card1 = 'public/mark.svg'
const card2 = 'public/lumi.svg'

async function openWithState(page: Page, lib: Library) {
  await page.goto('/')
  await expect(page.locator('.empty')).toBeVisible()
  await page.evaluate(async (lib) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('pocalume')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const front = await (await fetch('/mark.svg')).blob()
    const back = await (await fetch('/lumi.svg')).blob()
    const tx = db.transaction(['state', 'media'], 'readwrite')
    tx.objectStore('state').put({ version: 2, lib }, 'main')
    for (const [key, blob] of Object.entries({ front, back })) {
      tx.objectStore('media').put({ original: blob, full: blob, thumb: blob }, key)
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    db.close()
  }, lib)
  await page.reload()
}
test('PNG sheet uses visible order, theme, captions and selected cards on mobile', async ({ page }) => {
  const lib = fixture()
  lib.cards.forEach((c, i) => {
    c.created = 10 - i
  })
  lib.cards[3].back = undefined
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('一鍵翻轉').click()
  await page.getByText('製作圖鑑').click()
  const modal = page.getByRole('dialog', { name: '製作圖鑑' })
  const image = modal.getByAltText('圖鑑預覽')
  await expect(image).toBeVisible()
  await expect(modal.getByText(/載入失敗/)).toHaveCount(0)
  await page.screenshot({ path: 'test-results/sheet-editor.png' })
  await modal.getByLabel('放大圖鑑').click()
  const large = page.getByRole('dialog', { name: '放大圖鑑' })
  await expect(large.getByAltText('圖鑑大圖')).toBeVisible()
  await large.getByLabel('關閉').click()
  await modal.getByLabel('圖鑑標題').fill('小卡收藏')
  await modal.getByText('紫夜星光').click()
  await modal.getByRole('button', { name: '顯示內容' }).click()
  await modal.getByLabel('卡片標籤').selectOption('title')
  await modal.getByLabel('卡片標籤').selectOption({ label: '完整卡名（系列名稱除外）' })
  await modal.getByText('顯示成員').click()
  await modal.getByText('使用卡背').click()
  await expect(modal.getByText(/1 張缺少背面/)).toBeVisible()
  await expect(image).toBeVisible()
  const download = page.waitForEvent('download')
  await modal.getByRole('link', { name: '下載 PNG' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('小卡收藏.png')
  const bytes = await readFile(await file.path())
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect(bytes.readUInt32BE(16)).toBe(await image.evaluate((el) => (el as HTMLImageElement).naturalWidth))
  await image.screenshot({ path: 'test-results/sheet.png' })
  await modal.getByLabel('關閉').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByText('批次操作').click()
  await page.locator('.open-card').first().click()
  await page.getByText('製作所選圖鑑').click()
  await expect(image).toBeVisible({ timeout: 15000 })
  await expect(modal.getByText(/1 張小卡/)).toBeVisible()
  await page.screenshot({ path: 'test-results/sheet-mobile.png' })
  expect(await modal.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
})
test('PNG type selection filters batch and direct cards without losing order or caption edits', async ({
  page,
}) => {
  const lib = fixture()
  const [first, second] = lib.entities.filter((e) => e.kind === 'batch')
  const gift = { ...emptyEntity('type'), name: '特典卡' }
  const event = { ...emptyEntity('type'), name: '活動卡' }
  lib.entities.push(gift, event, { ...emptyEntity('type'), name: '未使用卡類' })
  second.type = gift.id
  lib.cards[1] = { ...lib.cards[1], batch: '', series: first.series, type: event.id }
  lib.cards.forEach((card, i) => (card.created = 10 - i))
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('一鍵翻轉').click()
  await page.getByText('製作圖鑑').click()
  const modal = page.getByRole('dialog')
  const click = (name: string) => modal.getByRole('button', { name, exact: true }).click()
  const check = (name: string) => modal.getByRole('checkbox', { name, exact: true })
  const preview = modal.getByAltText('圖鑑預覽')
  const columns = modal.getByRole('slider', { name: '每排張數' })
  await columns.press('End')
  await click('編輯卡名')
  await modal.getByLabel('輸出卡名').fill('限定版')
  await click('選擇卡類')
  await expect(modal.getByRole('checkbox')).toHaveCount(3)
  await expect(modal.getByText('已選 3 / 3 種，共 4 張')).toBeVisible()
  await expect(check('特典卡')).toBeChecked()
  await check('測試卡類').uncheck()
  await expect(modal.getByText('已選 2 / 3 種，共 3 張')).toBeVisible()
  await expect(preview).toBeVisible()
  await page.screenshot({ path: 'test-results/sheet-types.png' })
  await click('只選活動卡')
  await click('版面設計')
  await expect(columns).toHaveValue('1')
  await click('顯示內容')
  await check('顯示卡類').uncheck()
  await click('編輯卡名')
  await expect(modal.locator('.sheet-spot')).toHaveCount(1)
  await expect(modal.locator('.sheet-caption-sample small').first()).toContainText('A2')
  await page.setViewportSize({ width: 360, height: 800 })
  await click('選擇卡類')
  await click('全不選')
  await expect(modal.getByText('請至少勾選一種卡類')).toBeVisible()
  await expect(modal.getByRole('button', { name: '下載 PNG' })).toBeDisabled()
  await expect(modal.getByRole('button', { name: '編輯卡名' })).toBeDisabled()
  await expect(preview).toHaveCount(0)
  await click('全選')
  await click('版面設計')
  await expect(columns).toHaveValue('4')
  await click('選擇卡類')
  await check('活動卡').uncheck()
  await expect(preview).toBeVisible()
  await page.screenshot({ path: 'test-results/sheet-types-mobile.png' })
  expect(await modal.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await click('編輯卡名')
  await expect(modal.locator('.sheet-spot')).toHaveCount(3)
  await expect(modal.getByLabel('輸出卡名')).toHaveValue('限定版')
  await expect(modal.getByLabel('選擇要編輯的小卡').locator('option')).toHaveText([/B2/, /B1/, /A1/])
  const download = page.waitForEvent('download')
  await modal.getByRole('link', { name: '下載 PNG' }).click()
  const bytes = await readFile(await (await download).path())
  expect(bytes.readUInt32BE(16)).toBe(await preview.evaluate((el) => (el as HTMLImageElement).naturalWidth))
  await modal.getByLabel('關閉').click()
  await expect(page.locator('.caption small')).toHaveText(['B2', 'B1', 'A2', 'A1'])
})
test('PNG multiline titles leave room above the cards and new themes change the sheet', async ({ page }) => {
  await openWithState(page, fixture())
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('製作圖鑑').click()
  const modal = page.getByRole('dialog')
  const preview = modal.getByAltText('圖鑑預覽')
  const title = modal.getByLabel('圖鑑標題')
  await expect(preview).toBeVisible()
  expect((await modal.locator('.sheet-options').boundingBox())!.width).toBeGreaterThan(420)
  await expect(modal.locator('.sheet-palettes button')).toHaveCount(12)
  const first = await preview.getAttribute('src')
  await modal.getByRole('button', { name: '薄荷汽水' }).click()
  await expect(preview).toBeVisible()
  await expect(preview).not.toHaveAttribute('src', first!)
  const height = await preview.evaluate((el: HTMLImageElement) => el.naturalHeight)
  await page.evaluate(() => {
    const ctx = CanvasRenderingContext2D.prototype
    const draw = ctx.fillText
    const labels: [string, number, number][] = []
    Object.assign(window, { labels })
    ctx.fillText = function (...args) {
      labels.push([args[0], args[1], args[2]])
      draw.apply(this, args)
    }
  })
  await title.fill('我的收藏')
  await title.press('Enter')
  await title.pressSequentially('VOL. 02')
  await expect(preview).toBeVisible()
  const labels = await page.evaluate(
    () => (window as unknown as { labels: [string, number, number][] }).labels,
  )
  const firstLine = labels.find(([s]) => s === '我的收藏')!
  const secondLine = labels.find(([s]) => s === 'VOL. 02')!
  expect(firstLine[1]).toEqual(secondLine[1])
  expect(secondLine[2] - firstLine[2]).toBeGreaterThan(54)
  expect(await preview.evaluate((el: HTMLImageElement) => el.naturalHeight)).toBeGreaterThan(height)
  await page.screenshot({ path: 'test-results/sheet-themes.png' })
  const download = page.waitForEvent('download')
  await modal.getByRole('link', { name: '下載 PNG' }).click()
  expect((await download).suggestedFilename()).toBe('我的收藏 VOL. 02.png')
  await modal.getByRole('checkbox', { name: '顯示標題' }).uncheck()
  await expect(preview).toBeVisible()
  expect(await preview.evaluate((el: HTMLImageElement) => el.naturalHeight)).toBeLessThan(height)
  await page.setViewportSize({ width: 375, height: 812 })
  await modal.getByRole('button', { name: '曜石黑金' }).click()
  await expect(preview).toBeVisible()
  expect(await modal.locator('.sheet-panel').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
})
test('PNG widens the paper for the longest title line and keeps every row centered', async ({ page }) => {
  const lib = fixture()
  lib.cards.push({ ...lib.cards[0], id: 'last-card' })
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('製作圖鑑').click()
  const modal = page.getByRole('dialog')
  const title = modal.getByLabel('圖鑑標題')
  const preview = modal.getByAltText('圖鑑預覽')
  async function width() {
    await expect(preview).toBeVisible()
    return preview.evaluate((img: HTMLImageElement) => img.naturalWidth)
  }
  await modal.getByRole('slider', { name: '每排張數' }).press('ArrowRight')
  await expect(modal.getByRole('slider', { name: '每排張數' })).toHaveValue('3')
  const original = await width()
  const long = "MINIVE & IVE'S 2027 SGaaaaeeeeee"
  await page.evaluate((long) => {
    const ctx = CanvasRenderingContext2D.prototype
    const draw = ctx.fillText
    ctx.fillText = function (...args) {
      if (args[0] === long) {
        const measured = this.measureText(long).width
        if ((args[3] ?? Infinity) < measured || 2 * args[1] < measured) throw Error('Compressed title')
      }
      draw.apply(this, args)
    }
  }, long)
  await title.fill(long)
  const expanded = await width()
  expect(expanded).toBeGreaterThan(original)
  await preview.screenshot({ path: 'test-results/sheet-wide-title.png' })
  await title.fill('我的收藏\n' + long)
  expect(await width()).toBe(expanded)
  await modal.getByRole('button', { name: '編輯卡名' }).click()
  const spots = await modal.locator('.sheet-spot').evaluateAll((buttons) =>
    buttons.map((button) => {
      const { left, width } = (button as HTMLElement).style
      return parseFloat(left) + parseFloat(width) / 2
    }),
  )
  expect(spots).toHaveLength(5)
  expect(spots[0] + spots[2]).toBeCloseTo(100)
  expect(spots[3] + spots[4]).toBeCloseTo(100)
  expect(spots[1] - spots[0]).toBeCloseTo(spots[4] - spots[3])
  await modal.getByRole('button', { name: '版面設計' }).click()
  await modal.getByRole('checkbox', { name: '裝飾圖案' }).uncheck()
  expect(await width()).toBeLessThan(expanded)
  await title.fill('我的收藏')
  expect(await width()).toBe(original)
})
test('PNG title, subtitle and all captions scale independently including wrapped names', async ({ page }) => {
  const lib = fixture()
  lib.cards.forEach((card, i) => {
    card.created = 10 - i
    card.main = ['春季特別限定版粉色花園小卡', '短卡名', '特典', '原卡名'][i]
  })
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('製作圖鑑').click()
  const modal = page.getByRole('dialog')
  const preview = modal.getByAltText('圖鑑預覽')
  const size = (label: string) => modal.getByRole('spinbutton', { name: label + '字級百分比', exact: true })
  const toggle = (label: string) => modal.getByRole('checkbox', { name: label, exact: true })
  await modal.getByRole('button', { name: '顯示內容' }).click()
  await modal.getByLabel('卡片標籤').selectOption('main')
  await modal.getByRole('button', { name: '編輯卡名' }).click()
  await modal.getByLabel('選擇要編輯的小卡').selectOption('3')
  await modal.getByLabel('輸出卡名').fill('手動\n換行')
  await modal.getByRole('button', { name: '版面設計' }).click()
  await modal.getByLabel('圖鑑標題').fill('My Collection')
  await expect(toggle('顯示次標題')).not.toBeChecked()
  await toggle('顯示次標題').check()
  await modal.getByLabel('圖鑑次標題').fill('SUMMER\n夏季限定')
  await modal.getByLabel('次標題字型', { exact: true }).selectOption('明體')
  await expect(preview).toBeVisible()
  await page.evaluate(() => {
    const ctx = CanvasRenderingContext2D.prototype
    const draw = ctx.fillText
    const fonts: Record<string, string> = {}
    Object.assign(window, { fonts })
    ctx.fillText = function (...args) {
      fonts[args[0]] = this.font
      draw.apply(this, args)
    }
  })
  async function readFonts() {
    await expect(preview).toBeVisible()
    return page.evaluate(() => {
      const { fonts } = window as unknown as { fonts: Record<string, string> }
      const copy = { ...fonts }
      for (const text in fonts) delete fonts[text]
      return copy
    })
  }
  const px = (font: string) => Number(font.match(/([\d.]+)px/)![1])
  await size('標題').fill('125')
  const base = await readFonts()
  expect(px(base['My Collection'])).toBeCloseTo(67.5)
  expect(px(base.SUMMER)).toBe(32)
  expect(base.SUMMER).toContain('Georgia')
  expect(base['My Collection']).toContain('Nunito')
  expect(px(base['短卡名'])).toBe(26)
  const wrapped = Object.keys(base).find((s) => s.startsWith('春季'))!
  expect(px(base[wrapped])).toBe(19)
  await size('次標題').fill('75')
  await size('卡名').fill('125')
  const changed = await readFonts()
  expect(changed['My Collection']).toBe(base['My Collection'])
  expect(px(changed.SUMMER)).toBe(24)
  expect(changed['夏季限定']).toBe(changed.SUMMER)
  for (const name of ['短卡名', '特典', wrapped, '手動', '換行']) {
    expect(px(changed[name])).toBeCloseTo(px(base[name]) * 1.25)
  }
  expect(changed['測試卡類']).toBe(base['測試卡類'])
  await page.screenshot({ path: 'test-results/sheet-fonts.png' })
  await toggle('顯示標題').uncheck()
  const subtitleOnly = await readFonts()
  expect(subtitleOnly['My Collection']).toBeUndefined()
  expect(subtitleOnly.SUMMER).toBe(changed.SUMMER)
  await toggle('顯示標題').check()
  await page.setViewportSize({ width: 375, height: 812 })
  await modal.getByRole('button', { name: '只留卡圖' }).click()
  await expect(preview).toBeVisible()
  await expect(toggle('顯示次標題')).not.toBeChecked()
  await modal.getByRole('button', { name: '還原顯示設定' }).click()
  await expect(size('次標題')).toHaveValue('75')
  await expect(preview).toBeVisible()
  await page.screenshot({ path: 'test-results/sheet-fonts-mobile.png' })
  expect(await modal.locator('.sheet-panel').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await modal.getByRole('button', { name: '重設樣式' }).click()
  for (const name of ['標題', '次標題', '卡名']) await expect(size(name)).toHaveValue('100')
  await expect(modal.getByLabel('圖鑑次標題')).toHaveValue('SUMMER\n夏季限定')
})
test('PNG heading spacing affects only the requested gaps and moves the card grid with the text', async ({
  page,
}) => {
  await openWithState(page, fixture())
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('製作圖鑑').click()
  const modal = page.getByRole('dialog')
  const preview = modal.getByAltText('圖鑑預覽')
  const slider = (name: string) => modal.getByRole('slider', { name, exact: true })
  const field = (name: string) => modal.getByRole('spinbutton', { name: name + '百分比', exact: true })
  await expect(slider('標題行距')).toHaveCount(0)
  await expect(slider('標題與次標題間距')).toHaveCount(0)
  await modal.getByRole('checkbox', { name: '顯示次標題' }).check()
  await expect(slider('標題與次標題間距')).toHaveValue('100')
  await page.evaluate(() => {
    const ctx = CanvasRenderingContext2D.prototype
    const draw = ctx.fillText
    const ys: Record<string, number> = {}
    Object.assign(window, { ys })
    ctx.fillText = function (...args) {
      ys[args[0]] = args[2]
      draw.apply(this, args)
    }
  })
  async function positions() {
    await expect(preview).toBeVisible()
    return preview.evaluate((img: HTMLImageElement) => {
      const { ys } = window as unknown as { ys: Record<string, number> }
      const { SUMMER, COLLECTION, 夏季限定, 特典小卡 } = ys
      return { SUMMER, COLLECTION, 夏季限定, 特典小卡, height: img.naturalHeight }
    })
  }
  await modal.getByLabel('圖鑑標題').fill('SUMMER\nCOLLECTION')
  await modal.getByLabel('圖鑑次標題').fill('夏季限定\n特典小卡')
  const base = await positions()
  expect(base.COLLECTION - base.SUMMER).toBe(64)
  expect(base.夏季限定 - base.COLLECTION).toBe(58)
  expect(base.特典小卡 - base.夏季限定).toBe(40)
  await field('標題行距').fill('125')
  await field('次標題行距').fill('150')
  await field('標題與次標題間距').fill('200')
  const adjusted = await positions()
  expect(adjusted.SUMMER).toBe(base.SUMMER)
  expect(adjusted.COLLECTION - adjusted.SUMMER).toBe(80)
  expect(adjusted.夏季限定 - adjusted.COLLECTION).toBe(73)
  expect(adjusted.特典小卡 - adjusted.夏季限定).toBe(60)
  expect(adjusted.height).toBeGreaterThan(base.height)
  await page.screenshot({ path: 'test-results/sheet-spacing.png' })
  await page.setViewportSize({ width: 375, height: 812 })
  await slider('標題與次標題間距').press('Home')
  const close = await positions()
  expect(close.夏季限定 - close.COLLECTION).toBe(43)
  expect(close.特典小卡 - close.夏季限定).toBe(60)
  await slider('次標題行距').scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/sheet-spacing-mobile.png' })
  expect(await modal.locator('.sheet-panel').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await modal.getByRole('button', { name: '重設樣式' }).click()
  expect(await positions()).toEqual(base)
  await modal.getByLabel('圖鑑次標題').fill('單行')
  await expect(slider('次標題行距')).toHaveCount(0)
  await expect(slider('標題與次標題間距')).toBeVisible()
})
test('PNG wraps complete long card names before the next row', async ({ page }) => {
  const lib = fixture()
  const name = '特別限定版 SuperLongNameWithoutAnySpaces123456789\n最後\n一段'
  lib.cards[0].main = name
  lib.cards[0].names = [name]
  lib.cards[0].created = Date.now() + 10000
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('製作圖鑑').click()
  const modal = page.getByRole('dialog')
  await expect(modal.getByAltText('圖鑑預覽')).toBeVisible()
  await page.evaluate(() => {
    const ctx = CanvasRenderingContext2D.prototype
    const draw = ctx.fillText
    const labels: string[] = []
    Object.assign(window, { labels })
    ctx.fillText = function (...args) {
      labels.push(args[0])
      draw.apply(this, args)
    }
  })
  await modal.getByRole('button', { name: '顯示內容' }).click()
  await modal.getByLabel('卡片標籤').selectOption('title')
  await expect(modal.getByAltText('圖鑑預覽')).toBeVisible()
  const labels = await page.evaluate(() => (window as unknown as { labels: string[] }).labels)
  expect(labels.join('')).not.toContain('…')
  expect(labels).toContain('最後')
  expect(labels).toContain('一段')
  expect(labels.filter((label) => label === '測試卡類')).toHaveLength(lib.cards.length)
  expect(labels.join('').split('測試卡類').length - 1).toBe(lib.cards.length)
  expect(labels.join('').replace(/\s/g, '')).toContain(name.replace(/\s/g, ''))
  await modal.getByAltText('圖鑑預覽').screenshot({ path: 'test-results/long-caption.png' })
  await page.evaluate(() => {
    ;(window as unknown as { labels: string[] }).labels.length = 0
  })
  await modal.getByLabel('卡片標籤').selectOption('main')
  await expect(modal.getByAltText('圖鑑預覽')).toBeVisible()
  const main = await page.evaluate(() => (window as unknown as { labels: string[] }).labels)
  expect(main).toContain('最後')
  expect(main).toContain('一段')
  expect(main.join('')).not.toContain('Series A')
})
test('PNG keeps even rows with one two-line caption and balances Chinese text', async ({ page }) => {
  const lib = fixture()
  lib.cards = Array.from({ length: 9 }, (_, i) => ({
    ...lib.cards[0],
    id: 'mixed-' + i,
    order: i,
    main: i === 4 ? '春季特別限定版粉色花園小卡' : '限定版',
  }))
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('製作圖鑑').click()
  const modal = page.getByRole('dialog')
  const preview = modal.getByAltText('圖鑑預覽')
  await expect(preview).toBeVisible()
  await page.evaluate(() => {
    const ctx = CanvasRenderingContext2D.prototype
    const draw = ctx.fillText
    const drawn: [string, number][] = []
    Object.assign(window, { drawn })
    ctx.fillText = function (...args) {
      drawn.push([args[0], args[2]])
      draw.apply(this, args)
    }
  })
  await modal.getByRole('button', { name: '顯示內容' }).click()
  await modal.getByLabel('卡片標籤').selectOption('main')
  await expect(preview).toBeVisible()
  const drawn = await page.evaluate(() => (window as unknown as { drawn: [string, number][] }).drawn)
  const rows = [...new Set(drawn.filter(([s]) => s === '限定版').map(([, y]) => y))].sort((a, b) => a - b)
  expect(rows).toHaveLength(3)
  expect(rows[2] - rows[1]).toBe(rows[1] - rows[0])
  const parts = drawn.map(([s]) => s).filter((s) => s.includes('春季') || s.includes('花園'))
  expect(parts.join('')).toBe('春季特別限定版粉色花園小卡')
  expect(Math.abs(parts[0].length - parts[1].length)).toBeLessThanOrEqual(1)
  await preview.screenshot({ path: 'test-results/mixed.png' })
})
test('PNG lets the user move automatic breaks without changing the card or other formats', async ({
  page,
}) => {
  const lib = fixture()
  const name = '春季特別限定版粉色花園小卡'
  lib.cards.forEach((c, i) => {
    c.created = 10 - i
    c.main = i === 1 ? name : '短卡名'
  })
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('製作圖鑑').click()
  const modal = page.getByRole('dialog')
  const image = modal.getByAltText('圖鑑預覽')
  const format = modal.getByLabel('卡片標籤')
  const edit = modal.getByRole('button', { name: '編輯卡名' })
  const text = modal.getByLabel('輸出卡名')
  const lines = modal.locator('.sheet-caption-sample strong')
  const content = modal.getByRole('button', { name: '顯示內容' })
  await content.click()
  await format.selectOption('main')
  await expect(image).toBeVisible()
  await edit.click()
  await expect(text).toHaveValue(name)
  await text.focus()
  await text.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(4, 4))
  await text.press('Enter')
  await expect(lines).toHaveText(['春季特別', '限定版粉色花園小卡'])
  await expect(image).toBeVisible()
  await page.screenshot({ path: 'test-results/line-breaks.png' })
  await modal.getByLabel('下一張小卡').click()
  await expect(text).toHaveValue('短卡名')
  await modal.getByLabel('上一張小卡').click()
  await expect(text).toHaveValue('春季特別\n限定版粉色花園小卡')
  await content.click()
  await format.selectOption('short')
  await expect(image).toBeVisible()
  await edit.click()
  await expect(text).toHaveValue('sa 2.0')
  await page.setViewportSize({ width: 390, height: 844 })
  await text.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(2, 2))
  await modal.getByRole('button', { name: '插入換行' }).click()
  await expect(lines).toHaveText(['sa', '2.0'])
  await expect(image).toBeVisible()
  await page.screenshot({ path: 'test-results/line-breaks-mobile.png' })
  expect(await modal.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await modal.getByLabel('下一張小卡').click()
  await expect(lines).toHaveText(['sa 2.0'])
  await content.click()
  await format.selectOption('main')
  await expect(image).toBeVisible()
  await edit.click()
  await expect(lines).toHaveText(['春季特別', '限定版粉色花園小卡'])
  await modal.getByRole('button', { name: '還原預設' }).click()
  await expect(text).toHaveValue(name)
  await expect(lines).toHaveCount(2)
  await content.click()
  await format.selectOption('none')
  await edit.click()
  await expect(text).toHaveCount(0)
  await modal.getByRole('button', { name: '顯示主要卡名並編輯' }).click()
  await expect(image).toBeVisible()
  await expect(text).toHaveValue(name)
  await modal.getByLabel('關閉').click()
  await page.getByText('製作圖鑑').click()
  await edit.click()
  await expect(text).toHaveValue('sa 2.0')
})
test('PNG selects from the preview and edits only the exported name, even for unnamed cards', async ({
  page,
}) => {
  const lib = fixture()
  lib.cards.forEach((card, i) => {
    card.created = 10 - i
    card.main = i === 3 ? '' : '原卡名' + i
  })
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('製作圖鑑').click()
  const modal = page.getByRole('dialog')
  const preview = modal.getByAltText('圖鑑預覽')
  const output = modal.getByLabel('輸出卡名')
  const sample = modal.locator('.sheet-caption-sample strong')
  const edit = modal.getByRole('button', { name: '編輯卡名' })
  const card = (n: number) => modal.getByRole('button', { name: '編輯第 ' + n + ' 張卡名' })
  await modal.getByRole('button', { name: '顯示內容' }).click()
  await modal.getByLabel('卡片標籤').selectOption('main')
  await edit.click()
  await card(4).click()
  await expect(output).toHaveValue('')
  await output.fill('第一次見面\n限定版')
  await expect(preview).toBeVisible()
  await expect(sample).toHaveText(['第一次見面', '限定版'])
  await expect(card(4)).toHaveAttribute('aria-pressed', 'true')
  await modal.getByText('合併為一行').click()
  await expect(output).toHaveValue('第一次見面 限定版')
  await expect(preview).toBeVisible()
  await expect(sample).toHaveCount(1)
  await card(2).click()
  await expect(output).toHaveValue('原卡名1')
  await output.fill('我的版本\n第二行')
  await expect(preview).toBeVisible()
  await page.screenshot({ path: 'test-results/sheet-custom.png' })
  await page.setViewportSize({ width: 360, height: 720 })
  await card(4).click()
  await expect(output).toHaveValue('第一次見面 限定版')
  await card(2).click()
  await expect(output).toHaveValue('我的版本\n第二行')
  expect(await modal.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await modal.getByRole('button', { name: '清空', exact: true }).click()
  await expect(preview).toBeVisible()
  await expect(sample).toHaveCount(0)
  await expect(modal.getByText('不顯示卡名')).toBeVisible()
  await modal.getByLabel('選擇要編輯的小卡').selectOption('3')
  await expect(output).toHaveValue('第一次見面 限定版')
  await modal.getByLabel('選擇要編輯的小卡').selectOption('1')
  await expect(output).toHaveValue('')
  await modal.getByRole('button', { name: '還原預設' }).click()
  await expect(output).toHaveValue('原卡名1')
  await modal.getByLabel('關閉').click()
  await page.getByText('製作圖鑑').click()
  await modal.getByRole('button', { name: '顯示內容' }).click()
  await modal.getByLabel('卡片標籤').selectOption('main')
  await edit.click()
  await card(4).click()
  await expect(output).toHaveValue('')
})
test('PNG toggles individual fields and centers one or two remaining cards', async ({ page }) => {
  const lib = fixture()
  lib.entities
    .find((e) => e.kind === 'type')!
    .fields.push({
      id: 'edition',
      name: '版本',
      help: '',
      type: 'text',
      visible: true,
      inTitle: true,
      initial: '',
      options: [],
      required: false,
    })
  lib.cards.push({ ...lib.cards[0], id: 'one-more' })
  lib.cards.forEach((c, i) => {
    c.created = 10 - i
    c.main = '花園'
    c.values.edition = '限定'
  })
  lib.records[lib.cards[0].id].notes = '不公開'
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('製作圖鑑').click()
  const modal = page.getByRole('dialog')
  const image = modal.getByAltText('圖鑑預覽')
  const check = (name: string) => modal.getByRole('checkbox', { name, exact: true })
  await modal.getByRole('slider', { name: '每排張數' }).press('ArrowRight')
  await expect(modal.getByRole('slider', { name: '每排張數' })).toHaveValue('3')
  await expect(image).toBeVisible()
  await page.evaluate(() => {
    const ctx = CanvasRenderingContext2D.prototype
    const rect = ctx.roundRect,
      text = ctx.fillText
    const labels: string[] = [],
      centers: number[][] = []
    Object.assign(window, { labels, centers })
    ctx.roundRect = function (...args) {
      if (args[2] === 220 && args[3] === 340) centers.push([args[0] + 110, args[1]])
      rect.apply(this, args)
    }
    ctx.fillText = function (...args) {
      labels.push(args[0])
      text.apply(this, args)
    }
  })
  async function drawn() {
    await expect(image).toBeVisible({ timeout: 12000 })
    return page.evaluate(() => {
      const { labels, centers } = window as unknown as { labels: string[]; centers: number[][] }
      return { labels: labels.splice(0), centers: centers.splice(0) }
    })
  }
  await modal.getByRole('button', { name: '顯示內容' }).click()
  await check('顯示卡類').uncheck()
  const first = await drawn()
  expect(first.labels).not.toContain('測試卡類')
  expect(first.labels).not.toContain('不公開')
  expect(first.labels).toContain('sa 2.0')
  const positions = first.centers.sort((a, b) => a[1] - b[1] || a[0] - b[0])
  expect(positions).toHaveLength(5)
  expect(positions[3][0] + positions[4][0]).toBe(positions[0][0] + positions[2][0])
  expect(positions[4][0] - positions[3][0]).toBe(positions[1][0] - positions[0][0])
  await page.screenshot({ path: 'test-results/sheet-fields.png' })
  await modal.getByRole('button', { name: '編輯卡名' }).click()
  await modal.getByLabel('輸出卡名').fill('sa\n2.0')
  await drawn()
  await modal.getByRole('button', { name: '顯示內容' }).click()
  await check('批次名稱').uncheck()
  const channel = await drawn()
  expect(channel.labels.filter((s) => s === 'sa')).toHaveLength(5)
  expect(channel.labels).not.toContain('2.0')
  await check('批次').uncheck()
  await check('批次名稱').check()
  const batch = await drawn()
  expect(batch.labels.filter((s) => s === '2.0')).toHaveLength(5)
  expect(batch.labels).not.toContain('sa')
  await check('批次').uncheck()
  await check('主要卡名').check()
  await modal.getByText('卡類自訂欄位').click()
  await check('版本').check()
  expect((await drawn()).labels).toContain('限定 花園')
  await check('版本').uncheck()
  expect((await drawn()).labels).toContain('花園')
  await modal.getByRole('button', { name: '版面設計' }).click()
  await modal.getByRole('slider', { name: '每排張數' }).press('ArrowRight')
  await drawn()
  await modal.getByRole('button', { name: '只留卡圖' }).click()
  const photos = await drawn()
  expect(photos.labels).toEqual([])
  const last = photos.centers.sort((a, b) => a[1] - b[1] || a[0] - b[0])
  expect(last[4][0] * 2).toBe(last[0][0] + last[3][0])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: 'test-results/sheet-only-photos.png' })
  expect(await modal.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await modal.getByRole('button', { name: '還原顯示設定' }).click()
  await expect(check('顯示標題')).toBeChecked()
  await modal.getByRole('button', { name: '顯示內容' }).click()
  await expect(check('主要卡名')).toBeChecked()
  await expect(check('顯示卡類')).not.toBeChecked()
})
test('90-card PNG fits ten columns and nine rows on one sheet', async ({ page }) => {
  const lib = fixture()
  lib.entities.find((e) => e.kind === 'channel')!.short = 'Tower Records (Shibuya)'
  lib.cards = Array.from({ length: 90 }, (_, i) => ({
    ...lib.cards[i % 4],
    id: 'sheet-' + i,
    order: i,
    created: 100 - i,
    front: { key: i % 2 ? 'front' : 'back' },
  }))
  lib.records = {}
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('製作圖鑑').click()
  const modal = page.getByRole('dialog')
  await expect(modal.getByRole('slider', { name: '每排張數' })).toHaveValue('10')
  await modal.getByLabel('圖鑑標題').fill('')
  await expect(modal.getByRole('link', { name: '下載 PNG' })).toBeVisible({ timeout: 20000 })
  const preview = modal.getByAltText('圖鑑預覽')
  await expect(preview).toBeVisible()
  const [width, height] = await preview.evaluate((el) => [
    (el as HTMLImageElement).naturalWidth,
    (el as HTMLImageElement).naturalHeight,
  ])
  expect(width).toBeGreaterThan(2400)
  expect(height).toBeGreaterThan(3700)
  await modal.getByLabel('放大圖鑑').click()
  await page.screenshot({ path: 'test-results/sheet-90.png', animations: 'disabled' })
})
test('PNG sheet paginates a large gallery and exports all pages', async ({ page }) => {
  const lib = fixture()
  const extra = { ...emptyEntity('type'), name: '排除卡類' }
  lib.entities.push(extra)
  lib.cards = Array.from({ length: 17 }, (_, i) => ({
    ...lib.cards[0],
    id: 'card-' + i,
    order: i,
    created: 100 - i,
  }))
  lib.cards.unshift({
    ...lib.cards[0],
    id: 'extra',
    created: 101,
    batch: '',
    type: extra.id,
    series: lib.entities.find((e) => e.kind === 'series')!.id,
  })
  lib.records = {}
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByText('製作圖鑑').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('slider', { name: '每排張數' }).press('Home')
  await dialog.getByRole('checkbox', { name: '顯示次標題' }).check()
  await dialog.getByLabel('圖鑑次標題').fill('跨頁次標題')
  await dialog.getByRole('slider', { name: '次標題字級' }).press('End')
  await dialog.getByLabel('下一頁').click()
  await expect(dialog.getByText('2 / 2')).toBeVisible()
  await dialog.getByRole('button', { name: '選擇卡類' }).click()
  await dialog.getByRole('checkbox', { name: '排除卡類' }).uncheck()
  await expect(dialog.getByText('已選 1 / 2 種，共 17 張')).toBeVisible()
  await expect(dialog.getByText('1 / 2', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: '編輯卡名' }).click()
  await dialog.getByLabel('輸出卡名').fill('自訂標題\n特別版')
  await expect(dialog.locator('.sheet-caption-sample strong')).toHaveText(['自訂標題', '特別版'])
  await dialog.getByLabel('下一頁').click()
  await expect(dialog.getByText('2 / 2')).toBeVisible()
  await expect(dialog.getByLabel('輸出卡名')).toHaveValue('sa 2.0')
  await expect(dialog.getByAltText('圖鑑預覽')).toBeVisible()
  await dialog.getByLabel('上一頁').click()
  await expect(dialog.locator('.sheet-caption-sample strong')).toHaveText(['自訂標題', '特別版'])
  await dialog.getByLabel('下一頁').click()
  await expect(dialog.getByAltText('圖鑑預覽')).toBeVisible()
  await page.evaluate(() => {
    const ctx = CanvasRenderingContext2D.prototype
    const draw = ctx.fillText
    const lines: string[] = []
    Object.assign(window, { lines })
    ctx.fillText = function (...args) {
      lines.push(args[0])
      draw.apply(this, args)
    }
  })
  const download = page.waitForEvent('download')
  await dialog.getByText('全部下載 ZIP').click()
  const bytes = await readFile(await (await download).path())
  expect(bytes.includes(Buffer.from('-01.png'))).toBeTruthy()
  expect(bytes.includes(Buffer.from('-02.png'))).toBeTruthy()
  const lines = await page.evaluate(() => (window as unknown as { lines: string[] }).lines)
  expect(lines.filter((s) => s === '自訂標題')).toHaveLength(1)
  expect(lines).toContain('跨頁次標題')
  expect(lines).toContain('特別版')
  expect(lines).not.toContain('排除卡類')
  expect(lines.filter((s) => s === 'sa 2.0')).toHaveLength(15)
})
test('series navigation is a deep link from every overview and survives reload and editing', async ({
  page,
}) => {
  const lib = fixture()
  const series = lib.entities.find((e) => e.kind === 'series')!
  series.notes = '測試系列說明'
  series.date = '2026-11-20'
  await openWithState(page, lib)
  const path = '/series/group_a/series_a'
  const heading = page.getByRole('heading', { name: 'Series A', exact: true })
  const openSeries = async () => {
    await page.locator('a[href="/series/group_a/series_a"]').first().click()
    await expect(page).toHaveURL(path)
    await expect(heading).toBeVisible()
    await expect(page.locator('dialog')).toHaveCount(0)
  }
  await openSeries()
  await expect(page.locator('article')).toHaveCount(2)
  await expect(page.locator('.series-progress')).toContainText('50%')
  await expect(page.locator('.series-overview')).toContainText(series.notes)
  await expect(page.locator('.series-overview')).toContainText(series.date)
  await expect(page.locator('.batch-tile')).toHaveCount(1)
  const images = page.locator('.series-detail img')
  await expect(images).toHaveCount(4)
  await images.evaluateAll(async (elements) => {
    await document.fonts.ready
    await Promise.all(elements.map((image) => (image as HTMLImageElement).decode()))
  })
  await page.screenshot({ path: 'test-results/series.png', animations: 'disabled' })
  await page.reload()
  await expect(heading).toBeVisible()
  await page.goBack()
  await expect(page.locator('.home')).toBeVisible()
  await page.goForward()
  await expect(heading).toBeVisible()
  await page.getByRole('link', { name: '返回系列圖鑑' }).click()
  await expect(page).toHaveURL('/series')
  await openSeries()
  await page.getByRole('link', { name: '團體與成員' }).click()
  await page.locator('.entity-open').first().click()
  await openSeries()
  await page.getByRole('link', { name: '資料管理' }).click()
  await page.locator('.tabs').getByText('系列', { exact: true }).click()
  await openSeries()
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByRole('link', { name: /^A1 Series A/ }).click()
  await openSeries()
  await page.getByLabel('編輯系列').click()
  await ui(page).input('系列名稱', '系列 甲')
  await ui(page).click('儲存')
  await expect(page).toHaveURL('/series/group_a/' + encodeURIComponent('系列_甲'))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await expect(page.getByRole('heading', { name: '系列 甲', exact: true })).toBeVisible()
  await expect(images).toHaveCount(4)
  await page.screenshot({ path: 'test-results/series-mobile.png', animations: 'disabled' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.getByRole('button', { name: '新增批次' }).click()
  await expect(ui(page).button('系列')).toHaveText('系列 甲')
  await ui(page).click('取消')
  await page.goto('/serIes/group_b/series_b')
  await expect(page.getByRole('heading', { name: 'Series B', exact: true })).toBeVisible()
  await page.goto('/series/missing/record')
  await expect(page.locator('.empty')).toContainText('找不到此系列')
  await page.getByRole('link', { name: '返回系列圖鑑' }).click()
  await expect(page).toHaveURL('/series')
})
test('large related batch lists stay one row, search all matches and keep series cards intact', async ({
  page,
}) => {
  const lib = fixture()
  const original = lib.entities.find((e) => e.kind === 'batch')!
  const store = lib.entities.find((e) => e.name === 'Store B')!
  store.aliases = ['線上通路']
  const extra = { ...emptyEntity('type'), name: '特典卡' }
  lib.entities.push(extra)
  for (let i = 1; i <= 120; i++) {
    lib.entities.push({
      ...original,
      id: 'batch-' + i,
      name: i === 1 ? '' : i + '.0',
      channel: i === 1 ? '' : i % 2 ? original.channel : store.id,
      type: i % 3 ? original.type : extra.id,
      image: { key: i % 2 ? 'front' : 'back' },
    })
  }
  await openWithState(page, lib)
  await page.goto('/series/group_a/series_a')
  const section = page.getByRole('region', { name: '相關批次' })
  const track = section.locator('.batch-track')
  const links = section.getByRole('link')
  const button = (name: string) => section.getByRole('button', { name, exact: true })
  const search = section.getByRole('searchbox')
  const cards = page.locator('.caption small')
  await expect(links).toHaveCount(121)
  await expect(cards).toHaveText(['A1', 'A2'])
  await expect(section.locator('a[href="/batches/' + original.id + '"]')).toContainText('1 / 2')
  await expect(track.locator('img').first()).toBeVisible()
  expect(await track.locator('img').count()).toBeLessThan(30)
  expect(await track.evaluate((el) => el.scrollWidth)).toBeGreaterThan(10000)
  expect(await track.evaluate((el) => el.clientHeight)).toBeLessThan(260)
  await page.screenshot({ path: 'test-results/series-batches.png' })
  await expect(button('上一排批次')).toBeDisabled()
  await button('下一排批次').click()
  await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBeGreaterThan(400)
  await expect(button('上一排批次')).toBeEnabled()
  await track.evaluate((el) => {
    el.scrollLeft = el.scrollWidth
  })
  await expect(button('下一排批次')).toBeDisabled()
  await button('展開全部').click()
  await expect(links.last()).toBeVisible()
  expect(await track.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  expect(await track.evaluate((el) => el.clientHeight)).toBeGreaterThan(1000)
  await links.nth(70).scrollIntoViewIfNeeded()
  await expect(button('收合批次')).toBeInViewport()
  await expect(search).toBeInViewport()
  await page.screenshot({ path: 'test-results/series-batches-expanded.png' })
  await button('收合批次').click()
  await expect(button('上一排批次')).toBeDisabled()
  await expect(links.first()).toBeInViewport()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(links.first()).toBeInViewport()
  await expect(links.nth(3)).not.toBeInViewport()
  await page.screenshot({ path: 'test-results/series-batches-mobile.png', animations: 'disabled' })
  await button('篩選通路').click()
  await ui(page).click('Store B')
  await button('篩選卡類').click()
  await ui(page).click('特典卡')
  await expect(links).toHaveCount(20)
  await expect(button('新增批次')).toBeInViewport()
  expect(await section.locator('.batch-toolbar').evaluate((el) => el.clientHeight)).toBeLessThan(100)
  await page.screenshot({ path: 'test-results/series-batches-filtered.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await search.fill('沒有這個批次')
  await expect(section.getByText('找不到符合的批次')).toBeVisible()
  await expect(cards).toHaveText(['A1', 'A2'])
  await button('清除批次篩選').click()
  await expect(links).toHaveCount(121)
  await button('篩選通路').click()
  await ui(page).click('無通路')
  await expect(links).toHaveCount(1)
  await expect(links.first().locator('h3')).toHaveText('測試卡類')
  await button('清除批次篩選').click()
  await search.fill('線上通路 120.0')
  await expect(links).toHaveCount(1)
  await expect(links.first().locator('h3')).toHaveText('sb 120.0')
  await expect(cards).toHaveText(['A1', 'A2'])
  await links.first().click()
  await expect(page).toHaveURL('/batches/batch-120')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Series A sb 120.0 特典卡')
})
test('reverse the entire result, drag, tap, jump and persist the custom order', async ({ page }) => {
  const lib = fixture()
  lib.cards.forEach((c, i) => {
    c.created = 10 - i
    c.order = i
  })
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  const names = page.locator('.caption small')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const faces = page.locator('.open-card')
  await click('一鍵翻轉')
  await expect(names).toHaveText(['B2', 'B1', 'A2', 'A1'])
  await click('一鍵翻轉')
  await click('自由排序')
  await faces.first().dragTo(faces.last())
  await expect(names).toHaveText(['A2', 'B1', 'B2', 'A1'])
  await page.setViewportSize({ width: 390, height: 800 })
  await faces.last().click()
  await faces.nth(1).click()
  await expect(names).toHaveText(['A2', 'A1', 'B1', 'B2'])
  await faces.first().click()
  await page.getByLabel('目標位置').fill('3')
  await click('移動')
  await expect(names).toHaveText(['A1', 'B1', 'A2', 'B2'])
  await click('儲存順序')
  await expect(page.getByLabel('排序方式')).toHaveText('自訂順序')
  await page.reload()
  await expect(names).toHaveText(['A1', 'B1', 'A2', 'B2'])
  await page.getByLabel('全站搜尋').fill('Series A A1')
  await expect(names).toHaveCount(1)
  await page.getByLabel('全站搜尋').fill('Group A aliasA')
  await expect(names).toHaveCount(2)
  await click('一鍵翻轉')
  await click('儲存順序')
  await expect(page.getByText('儲存順序')).toHaveCount(0)
  await page.getByLabel('全站搜尋').fill('')
  await expect(names).toHaveText(['A1', 'B1', 'A2', 'B2'])
  await page.goto('/series/group_a/series_a')
  await expect(names).toHaveText(['A2', 'A1'])
})
test('collection shares order with an identical batch but not the full gallery', async ({ page }) => {
  const lib = fixture()
  lib.cards.forEach((c, i) => {
    c.created = 10 - i
    c.order = i
    lib.records[c.id].status = i < 2 ? '已收藏' : '未收藏'
  })
  await openWithState(page, lib)
  const names = page.locator('.caption small')
  await page.getByRole('link', { name: '我的收藏', exact: true }).click()
  await expect(names).toHaveText(['A1', 'A2'])
  await page.getByText('一鍵翻轉').click()
  await page.getByText('儲存順序').click()
  await expect(page.getByText('儲存順序')).toHaveCount(0)
  await page.goto('/batches/' + lib.cards[0].batch)
  await expect(names).toHaveText(['A2', 'A1'])
  await page.getByRole('link', { name: '小卡圖鑑', exact: true }).click()
  await expect(names).toHaveText(['A1', 'A2', 'B1', 'B2'])
})
test('preview a possible old series order, cancel or save it, then add a card to its batch', async ({
  page,
}) => {
  const lib = fixture()
  const batch = lib.entities.find((e) => e.id === lib.cards[0].batch)!
  lib.cards.unshift({
    ...emptyCard(),
    series: batch.series,
    type: batch.type,
    all: true,
    order: -1,
    front: { key: 'front' },
  })
  await openWithState(page, lib)
  const names = page.locator('.caption small')
  const save = page.getByText('儲存順序', { exact: true })
  await page.goto('/batches/' + batch.id)
  await page.getByText('一鍵翻轉').click()
  await save.click()
  await expect(save).toHaveCount(0)
  await page.goto('/series/group_a/series_a')
  await expect(names).toHaveText(['全團', 'A1', 'A2'])
  const preview = page.getByRole('button', { name: '預覽舊排序（2 張）' })
  await preview.click()
  await expect(names).toHaveText(['A2', 'A1', '全團'])
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await expect(names).toHaveText(['全團', 'A1', 'A2'])
  await preview.click()
  await save.click()
  await expect(save).toHaveCount(0)
  await page.reload()
  await expect(names).toHaveText(['A2', 'A1', '全團'])
  await expect(preview).toHaveCount(0)
  const { top, click, option } = ui(page)
  await page.getByRole('button', { name: '新增小卡' }).click()
  await option('批次', 'Group A｜')
  await top().getByLabel('上傳正面圖片（可多選）').setInputFiles(card1)
  await expect(top().locator('.edit-img img')).toBeVisible()
  await click('A1')
  await click('A2')
  await click('儲存小卡')
  await expect(names).toHaveText(['A2', 'A1', '全團', 'A1、A2'])
  await page.goto('/batches/' + batch.id)
  await expect(names).toHaveText(['A2', 'A1', 'A1、A2'])
})
test('preview the final order across rows, cancel or drop at the shown rank', async ({ page }) => {
  const lib = fixture()
  lib.cards.forEach((c, i) => {
    c.created = 10 - i
    c.order = i
  })
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.setViewportSize({ width: 390, height: 940 })
  await page.getByRole('button', { name: '自由排序' }).click()
  const names = page.locator('.caption small')
  const target = page.locator('.drop-target .rank')
  const point = async (i: number) => {
    const rect = (await page.locator('.open-card').nth(i).boundingBox())!
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2, { steps: 5 })
  }
  await point(0)
  await page.mouse.down()
  await point(3)
  await expect(target).toHaveText('第 4 張')
  await expect(names).toHaveText(['A2', 'B1', 'B2', 'A1'])
  await page.screenshot({ path: 'test-results/drop-preview.png' })
  await page.mouse.up()
  await expect(target).toHaveCount(0)
  await expect(names).toHaveText(['A2', 'B1', 'B2', 'A1'])
  await point(3)
  await page.mouse.down()
  await point(0)
  await expect(target).toHaveText('第 1 張')
  await expect(names).toHaveText(['A1', 'A2', 'B1', 'B2'])
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(target).toHaveCount(0)
  await expect(names).toHaveText(['A2', 'B1', 'B2', 'A1'])
  await point(3)
  await page.mouse.down()
  await point(0)
  await page.mouse.up()
  await expect(names).toHaveText(['A1', 'A2', 'B1', 'B2'])
})
test('move selected cards as a block, preview, cancel and save on mobile', async ({ page }) => {
  const lib = fixture()
  lib.cards.forEach((c, i) => {
    c.created = 10 - i
    c.order = i
  })
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.setViewportSize({ width: 390, height: 970 })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const names = page.locator('.caption small')
  const faces = page.locator('.open-card')
  await click('自由排序')
  await click('批量移動')
  await faces.nth(2).click()
  await faces.first().click()
  await expect(page.locator('.tile.selected')).toHaveCount(2)
  const point = async (i: number) => {
    const box = (await faces.nth(i).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 })
  }
  await point(2)
  await page.mouse.down()
  await point(3)
  await expect(page.locator('.drop-target .rank')).toHaveText(['第 3 張', '第 4 張'])
  await expect(names).toHaveText(['A2', 'B2', 'A1', 'B1'])
  await page.screenshot({ path: 'test-results/block-preview.png' })
  await page.mouse.up()
  await expect(names).toHaveText(['A2', 'B2', 'A1', 'B1'])
  await click('取消')
  await expect(names).toHaveText(['A1', 'A2', 'B1', 'B2'])
  await click('批次操作')
  await faces.nth(3).click()
  await faces.nth(1).click()
  await click('批量移動')
  await expect(page.locator('.tile.selected')).toHaveCount(2)
  await click('置頂')
  await expect(names).toHaveText(['A2', 'B2', 'A1', 'B1'])
  await faces.nth(0).click()
  await faces.nth(1).click()
  await click('置底')
  await expect(names).toHaveText(['A1', 'B1', 'A2', 'B2'])
  await faces.nth(0).click()
  await faces.nth(3).click()
  await page.getByLabel('起始位置').fill('2')
  await click('移動')
  await expect(names).toHaveText(['B1', 'A1', 'B2', 'A2'])
  await click('儲存順序')
  await expect(page.getByLabel('排序方式')).toHaveText('自訂順序')
  await page.reload()
  await expect(names).toHaveText(['B1', 'A1', 'B2', 'A2'])
})
test('show all cards immediately and load thumbnails near the viewport', async ({ page }) => {
  const lib = fixture()
  lib.cards = Array.from({ length: 75 }, (_, i) => ({
    ...lib.cards[0],
    id: 'c' + i,
    main: 'No-' + i,
    created: 100 - i,
    order: i,
  }))
  lib.records = {}
  await page.setViewportSize({ width: 390, height: 750 })
  await openWithState(page, lib)
  await page.goto('/#cards')
  await page.reload()
  await expect(page.locator('.cards article')).toHaveCount(75)
  await expect(page.getByRole('button', { name: '顯示更多小卡' })).toHaveCount(0)
  await expect(page.locator('.caption').last()).toContainText('No-74')
  await expect(page.locator('.open-card').first().locator('img')).toBeVisible()
  await expect(page.locator('.open-card').last().locator('img')).toHaveCount(0)
  await page.getByText('一鍵翻轉').click()
  await expect(page.locator('.caption').first()).toContainText('No-74')
  await expect(page.locator('.caption').last()).toContainText('No-0')
  await page.locator('.open-card').last().scrollIntoViewIfNeeded()
  await expect(page.locator('.open-card').last().locator('img')).toBeVisible()
})
test('existing browsers automatically remove legacy cards, records, pins and unused data', async ({
  page,
}) => {
  const lib = blank()
  lib.entities = [
    { ...emptyEntity('group'), id: 'demo-1', name: 'old' },
    { ...emptyEntity('group'), id: 'own', name: 'my group' },
  ]
  lib.cards = [{ ...emptyCard(), id: 'example-1', front: { key: 'photo1' } }]
  lib.records = { 'example-1': emptyRecord() }
  lib.settings.pins = ['demo-1', 'own']
  await openWithState(page, lib)
  await expect(page.locator('.empty')).toBeVisible()
  await expect(page.locator('.pinned .nav-item')).toHaveCount(1)
  await expect(page.locator('.pinned')).toContainText('my group')
  await page.reload()
  await expect(page.locator('.counters strong')).toHaveText(['0', '0', '0', '0'])
  await page.getByRole('link', { name: '團體與成員' }).click()
  await expect(page.locator('.entity-row')).toHaveCount(1)
})
test('gallery emphasizes the card title and keeps long names within the tile', async ({ page }) => {
  const lib = fixture()
  lib.cards[0].main = '限定版特典 LongTitleWithoutSpacesForNarrowCards'
  lib.cards[0].names = [lib.cards[0].main]
  await openWithState(page, lib)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  const tile = page.locator('article').filter({ hasText: lib.cards[0].main })
  const caption = tile.locator('.caption')
  await expect(caption.locator('strong')).toHaveText('Series A sa 2.0 測試卡類 ' + lib.cards[0].main)
  await expect(caption.locator('small')).toHaveText('A1')
  await expect(caption).not.toContainText('Group A')
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.evaluate(() => document.fonts.ready)
    const sizes = await caption.evaluate((el) => {
      const title = el.querySelector('strong')!
      const member = el.querySelector('small')!
      return {
        title: parseFloat(getComputedStyle(title).fontSize),
        member: parseFloat(getComputedStyle(member).fontSize),
        lines: Math.round(title.clientHeight / parseFloat(getComputedStyle(title).lineHeight)),
        overflow: el.scrollWidth - el.clientWidth,
      }
    })
    expect(sizes.title).toBeGreaterThan(sizes.member)
    expect(sizes.lines).toBe(2)
    expect(sizes.overflow).toBe(0)
    await page
      .locator('.cards')
      .screenshot({ path: 'test-results/cards-' + width + '.png', animations: 'disabled' })
    const measure = () =>
      tile.evaluate((el) => ({
        columns: getComputedStyle(el.parentElement!).gridTemplateColumns.split(' ').length,
        title: parseFloat(getComputedStyle(el.querySelector('strong')!).fontSize),
        member: parseFloat(getComputedStyle(el.querySelector('small')!).fontSize),
        overflow: el.scrollWidth - el.clientWidth,
      }))
    const standard = await measure()
    expect(standard.columns).toBeGreaterThanOrEqual(width === 390 ? 3 : 8)
    let last = standard
    for (const mode of ['緊密排列', '大圖模式', '標準密度']) {
      const button = page.getByRole('button', { name: mode })
      await button.click()
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      const current = await measure()
      expect(current.overflow).toBe(0)
      expect(current.title).toBeGreaterThan(current.member)
      if (mode === '大圖模式') {
        expect(current.columns).toBeLessThan(standard.columns)
        expect(current.title).toBeGreaterThan(standard.title)
        expect(current.member).toBeGreaterThan(standard.member)
      } else {
        expect(current.columns).toBeGreaterThan(last.columns)
        expect(current.title).toBeLessThan(last.title)
        expect(current.member).toBeLessThan(last.member)
      }
      if (mode === '緊密排列')
        await page
          .locator('.cards')
          .screenshot({ path: 'test-results/compact-' + width + '.png', animations: 'disabled' })
      last = current
    }
  }
})

test('mobile flip, filtering, live rename and reassignment', async ({ page }) => {
  const { click, top, option, input } = ui(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await openWithState(page, fixture())
  await page.locator('article').first().locator('.open-card').click()
  const front = await page.locator('.lightbox img').getAttribute('src')
  await page.getByRole('button', { name: '查看背面' }).click()
  await expect(page.locator('.lightbox img')).not.toHaveAttribute('src', front!)
  await page.getByRole('button', { name: '查看正面' }).click()
  await page.locator('.batch-link').click()
  await page.getByRole('button', { name: /查看小卡/ }).click()
  await expect(page.locator('article')).toHaveCount(2)
  await page.getByRole('button', { name: '清除全部' }).click()
  await page.getByRole('button', { name: '篩選', exact: true }).click()
  await page.getByRole('button', { name: '團體', exact: true }).click()
  await click('Group A')
  await page.getByRole('button', { name: '系列', exact: true }).click()
  await expect(top().locator('.options button')).toHaveCount(2)
  await click('Series A')
  await expect(page.locator('article')).toHaveCount(2)
  await page.getByRole('button', { name: '純圖片模式' }).click()
  await expect(page.locator('.caption')).toHaveCount(0)
  await page.getByRole('button', { name: '純圖片模式' }).click()
  await page.getByRole('button', { name: '開啟選單' }).click()
  await page.getByRole('link', { name: '資料管理' }).click()
  await page.locator('.tabs').getByText('通路').click()
  await page.getByLabel('編輯通路').first().click()
  await input('主要簡寫', 'WiTH')
  await click('儲存')
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.getByLabel('全站搜尋').fill('WiTH2.0')
  await expect(page.locator('article')).toHaveCount(4)
  await page.getByRole('button', { name: '開啟選單' }).click()
  await page.getByRole('link', { name: '資料管理' }).click()
  await page.locator('.tabs').getByText('通路').click()
  await page.getByLabel('刪除通路').first().click()
  await expect(top()).toContainText('2 個批次、4 張小卡')
  await option('替代通路', 'Store B')
  await click('重新指定並刪除')
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('.entity-row')).toHaveCount(1)
  await expect(page.locator('.entity-row')).toContainText('4 張小卡')
  await page.getByLabel('全站搜尋').fill('sb2.0')
  await expect(page.locator('article')).toHaveCount(4)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})
function ui(page: Page) {
  const top = () => page.locator('dialog[open]').last()
  const button = (name: string) => top().getByRole('button', { name, exact: true })
  const click = (name: string) => button(name).click()
  const input = (name: string, text: string) => top().getByLabel(name, { exact: false }).fill(text)
  const option = async (name: string, choice: string) => {
    await click(name)
    await top().locator('.options button').filter({ hasText: choice }).first().click()
  }
  return { top, button, click, input, option }
}
test('no batch needed: create a series and type inline, then search and restore the card', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const { click, button, top, input, option } = ui(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: '新增第一張小卡' }).click()
  await expect(button('批次')).toHaveText('不指定批次')
  await expect(button('新增卡類')).toBeInViewport()
  await click('儲存小卡')
  await expect(top().getByRole('alert')).toHaveText('請選擇系列')
  await click('新增系列')
  await click('新增團體')
  await input('團體名稱', '測試團體')
  await click('儲存')
  await input('系列名稱', '台北場')
  await option('系列分類', '演唱會')
  await click('儲存')
  await expect(button('系列')).toContainText('測試團體｜台北場')
  await click('儲存小卡')
  await expect(top().getByRole('alert')).toHaveText('請選擇卡類')
  await click('新增卡類')
  await input('卡類名稱', '紀念卡')
  await click('新增自訂欄位')
  await input('欄位名稱', '區域')
  await top().getByText('必填', { exact: true }).click()
  await top().getByText('納入卡名', { exact: true }).click()
  await click('儲存')
  await expect(button('卡類')).toHaveText('紀念卡')
  await top().getByLabel('上傳正面圖片（可多選）').setInputFiles(card1)
  await expect(top().locator('.edit-img img')).toBeVisible()
  await click('全團')
  await click('儲存小卡')
  await expect(top().getByRole('alert')).toContainText('區域')
  await input('區域', '一樓')
  await expect(top().locator('.preview')).toContainText('台北場 紀念卡 一樓')
  await click('儲存小卡')
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.reload()
  await page.locator('.series-tile').click()
  await expect(page.locator('.series-detail article')).toHaveCount(1)
  await expect(page.locator('.batch-tile')).toHaveCount(0)
  await page.getByLabel('全站搜尋').fill('測試團體 紀念卡 一樓')
  await expect(page.locator('article')).toHaveCount(1)
  await page.locator('.open-card').click()
  await expect(page.locator('.batch-link')).toHaveCount(0)
  await page.getByRole('button', { name: '編輯小卡' }).click()
  await expect(button('卡類')).toHaveText('紀念卡')
  await expect(top().getByLabel('區域')).toHaveValue('一樓')
  await click('取消')
  await page.goBack()
  await page.getByLabel('開啟選單').click()
  await page.getByRole('link', { name: '資料管理' }).click()
  await expect(page.locator('.entity-row')).toHaveCount(0)
  await page.getByRole('button', { name: '新增卡類', exact: true }).click()
  await input('卡類名稱', '第二種')
  await click('儲存')
  await expect(page.locator('.entity-row')).toHaveCount(2)
  await expect(page.locator('.entity-row').first()).toContainText('1 張小卡')
  const download = page.waitForEvent('download')
  await page.getByText('匯出備份', { exact: true }).click()
  await page.getByLabel('匯入備份').setInputFiles(await (await download).path())
  await click('覆蓋並還原')
  await expect(page.locator('article')).toContainText('台北場 紀念卡 一樓')
  expect(errors).toEqual([])
})

test('switching between a batch and direct references preserves classification and handles mixed galleries', async ({
  page,
}) => {
  const { click, top, button, option } = ui(page)
  await openWithState(page, fixture())
  await page.getByRole('link', { name: /^A1 Series A/ }).click()
  await page.getByRole('button', { name: '編輯小卡' }).click()
  await click('移除批次，保留系列和卡類')
  await expect(button('系列')).toContainText('Series A')
  await expect(button('卡類')).toHaveText('測試卡類')
  await expect(top().locator('.preview')).toContainText('Series A 測試卡類')
  await click('儲存小卡')
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByRole('button', { name: '篩選', exact: true }).click()
  await page.getByRole('button', { name: '批次', exact: true }).click()
  await click('無批次')
  await expect(page.locator('article')).toHaveCount(1)
  await page.locator('.open-card').click()
  await page.getByRole('button', { name: '編輯小卡' }).click()
  await option('批次', 'Group A｜')
  await click('儲存小卡')
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('.batch-link')).toBeVisible()
  await page.goBack()
  await page.getByRole('button', { name: '篩選', exact: true }).click()
  await page.getByRole('button', { name: '批次', exact: true }).click()
  await click('無批次')
  await expect(page.locator('article')).toHaveCount(0)
})
test('photo adjustments update the preview, retain original pixels and save the corrected thumbnail', async ({
  page,
}) => {
  const { top, click } = ui(page)
  await page.goto('/')
  await page.getByRole('button', { name: '新增小卡', exact: true }).click()
  await top()
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'color.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="110" height="170"><rect width="110" height="170" fill="#aa7850"/></svg>',
      ),
    })
  const canvas = top().locator('canvas')
  const pixel = () =>
    canvas.evaluate((c: HTMLCanvasElement) =>
      Array.from(c.getContext('2d')!.getImageData(330, 510, 1, 1).data).slice(0, 3),
    )
  const slider = (name: string) => top().getByRole('slider', { name, exact: true })
  const number = (name: string) => top().getByLabel(name + '數值')
  await expect.poll(pixel).toEqual([170, 120, 80])
  for (const key of ['飽和度', '亮度', '亮部', '色溫']) {
    await expect(slider(key)).toHaveAttribute('min', '-100')
    await expect(slider(key)).toHaveAttribute('max', '100')
    await expect(slider(key)).toHaveValue('0')
  }
  await number('亮部').fill('130')
  await expect(number('亮部')).toHaveValue('100')
  await number('亮度').fill('-110')
  await expect(slider('亮度')).toHaveValue('-100')
  await slider('色溫').press('End')
  await expect(number('色溫')).toHaveValue('100')
  await click('重設調色')
  await expect.poll(pixel).toEqual([170, 120, 80])
  await number('飽和度').focus()
  await number('飽和度').pressSequentially('-100')
  await expect(slider('飽和度')).toHaveValue('-100')
  await expect.poll(pixel).toEqual([128, 128, 128])
  await click('原圖')
  await expect.poll(pixel).toEqual([170, 120, 80])
  await click('編輯預覽 11∶17')
  await expect.poll(pixel).toEqual([128, 128, 128])
  await click('套用編輯')
  const thumb = top().locator('.edit-img img')
  await expect(thumb).toBeVisible()
  const saved = await thumb.evaluate((img: HTMLImageElement) => {
    const c = document.createElement('canvas').getContext('2d')!
    c.drawImage(img, 0, 0, 1, 1)
    return Array.from(c.getImageData(0, 0, 1, 1).data).slice(0, 3)
  })
  for (const channel of saved) expect(Math.abs(channel - 128)).toBeLessThan(4)
  await click('編輯')
  await expect(slider('飽和度')).toHaveValue('-100')
  await click('重設調色')
  await expect.poll(pixel).toEqual([170, 120, 80])
})
test('nested creation, crop, naming, custom fields, search, persistence and backup', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const { top, click, input, option } = ui(page)
  await page.goto('/')
  await page.getByRole('button', { name: '新增小卡', exact: true }).click()
  await input('小卡備註', '先輸入這段')
  await top().locator('input[type=file]').first().setInputFiles(card1)
  await expect(top().locator('canvas')).toHaveJSProperty('width', 660)
  await click('向右旋轉')
  await click('水平翻轉')
  await top().getByLabel('飽和度數值').fill('23')
  await top().getByLabel('亮度數值').fill('11')
  await top().getByLabel('亮部數值').fill('-42')
  await top().getByLabel('色溫數值').fill('31')
  await page.screenshot({ path: 'test-results/photo-editor.png' })
  await click('套用編輯')
  await expect(top().locator('.edit-img img')).toBeVisible()
  await click('新增批次')
  await click('新增團體')
  await input('團體名稱', 'TEST GROUP')
  await click('儲存')
  await click('新增系列')
  await input('系列名稱', 'Test Album')
  await option('系列分類', '專輯')
  await click('儲存')
  await click('新增通路')
  await input('通路名稱', '通路測試')
  await input('主要簡寫', 'abcD')
  await input('別稱或簡寫', '通路暱稱,Store2')
  await click('儲存')
  await click('新增卡類')
  await input('卡類名稱', '彩排卡')
  await click('新增自訂欄位')
  await input('欄位名稱', '座位')
  await top().getByText('必填', { exact: true }).click()
  await top().getByText('納入卡名', { exact: true }).click()
  await click('儲存')
  await input('批次名稱', '2.0')
  await expect(top().getByText('卡類自訂欄位')).toBeVisible()
  await input('座位', '二樓')
  await click('儲存')
  await expect(top().getByLabel('小卡備註')).toHaveValue('先輸入這段')
  await click('新增成員')
  await input('成員名稱', 'Zoey')
  await click('儲存')
  await expect(top().getByLabel('座位')).toHaveValue('二樓')
  await input('座位', '')
  await click('儲存小卡')
  await expect(top().getByRole('alert')).toContainText('座位')
  await input('座位', '三樓')
  await click('新增卡名')
  await input('自訂卡名 1', '綠衣')
  await top().getByLabel('自訂卡名 1').press('Enter')
  await top().getByLabel('自訂卡名 1').pressSequentially('ABC')
  await expect(top().locator('.preview')).toContainText('Test Album abcD 2.0 彩排卡 三樓 綠衣 ABC')
  await click('儲存小卡')
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.reload()
  await page.getByLabel('全站搜尋').fill('通路暱稱 Zoey 綠衣ABC')
  await expect(page.locator('article')).toHaveCount(1)
  await page.locator('.open-card').first().click()
  await expect(page.getByText('先輸入這段')).toBeVisible()
  await expect(page.locator('dd').getByText('三樓', { exact: true })).toBeVisible()
  await page.locator('.batch-link').click()
  await expect(page.locator('dd').getByText('二樓', { exact: true })).toBeVisible()
  await page.getByText('編輯批次').click()
  await expect(top().getByLabel('座位')).toHaveValue('二樓')
  await input('座位', '一樓')
  await click('儲存')
  await page.getByText('新增此批次的小卡').click()
  await expect(top().getByLabel('座位')).toHaveValue('一樓')
  await click('取消')
  await page.locator('.open-card').click()
  await expect(page.locator('dd').getByText('三樓', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '編輯小卡' }).click()
  await expect(top().getByLabel('自訂卡名 1')).toHaveValue('綠衣\nABC')
  await click('編輯')
  await expect(top().getByLabel('旋轉角度')).toHaveValue('90')
  await expect(top().getByLabel('飽和度數值')).toHaveValue('23')
  await expect(top().getByLabel('亮度數值')).toHaveValue('11')
  await expect(top().getByLabel('亮部數值')).toHaveValue('-42')
  await expect(top().getByLabel('色溫數值')).toHaveValue('31')
  await click('重設調色')
  await expect(top().getByLabel('旋轉角度')).toHaveValue('90')
  await click('重設')
  await click('套用編輯')
  await click('儲存小卡')
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: '資料管理' }).click()
  const downloaded = page.waitForEvent('download')
  await page.getByText('匯出備份', { exact: true }).click()
  const file = await downloaded
  const backup = await file.path()
  await page.getByLabel('匯入備份').setInputFiles(backup)
  await click('覆蓋並還原')
  await expect(page.locator('article').first().locator('img')).toBeVisible()
  await expect(page.locator('article').first()).toContainText('Zoey')
  expect(errors).toEqual([])
})
test('add multiple cards from a series without selecting its batch and change their type together', async ({
  page,
}) => {
  const { top, click, option, button, input } = ui(page)
  await openWithState(page, fixture())
  await page.locator('a[href="/series/group_a/series_a"]').first().click()
  const names = page.locator('.caption small')
  await page.getByText('一鍵翻轉').click()
  await page.getByText('儲存順序').click()
  await expect(page.getByText('儲存順序')).toHaveCount(0)
  await expect(names).toHaveText(['A2', 'A1'])
  await page.getByRole('button', { name: '新增小卡' }).click()
  await expect(button('批次')).toHaveText('不指定批次')
  await expect(button('系列')).toContainText('Group A｜Series A')
  await option('卡類', '測試卡類')
  await top().getByLabel('上傳正面圖片（可多選）').setInputFiles([card1, card2])
  await expect(top().locator('.thumbnails button')).toHaveCount(2)
  await click('A1')
  await click('編輯第 2 張')
  await expect(button('卡類')).toHaveText('測試卡類')
  await click('A2')
  await click('儲存 2 張小卡')
  await expect(page.locator('.series-detail article')).toHaveCount(4)
  await expect(names).toHaveText(['A2', 'A1', 'A1', 'A2'])
  await page.reload()
  await expect(names).toHaveText(['A2', 'A1', 'A1', 'A2'])
  await page.getByText('在圖鑑中查看').click()
  await expect(page.getByLabel('排序方式')).toHaveText('自訂順序')
  await expect(names).toHaveText(['A2', 'A1', 'A1', 'A2'])
  await page.goBack()
  await expect(page.locator('.series-detail')).toBeVisible()
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByLabel('全站搜尋').fill('無批次')
  await expect(page.locator('article')).toHaveCount(2)
  await page.getByText('批次操作', { exact: true }).click()
  await page.locator('.open-card').nth(0).click()
  await page.locator('.open-card').nth(1).click()
  await page.getByText('修改或移動').click()
  await top().getByText('不指定批次，改用系列和卡類').click()
  await expect(button('系列')).toContainText('Group A｜Series A')
  await click('新增卡類')
  await input('卡類名稱', '新卡類')
  await click('儲存')
  await expect(button('卡類')).toHaveText('新卡類')
  await click('儲存')
  await click('套用變更')
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('article')).toHaveCount(2)
  await expect(page.locator('article').filter({ hasText: 'Series A 新卡類' })).toHaveCount(2)
})

test('upload and move multiple cards, adjust personal status and delete', async ({ page }) => {
  const { top, click, option } = ui(page)
  await openWithState(page, fixture())
  await page.getByRole('button', { name: '新增小卡' }).click()
  await option('批次', 'Group A｜')
  await top().getByLabel('上傳正面圖片（可多選）').setInputFiles([card1, card2])
  await expect(top().locator('.thumbnails button')).toHaveCount(2)
  await click('A1')
  await click('編輯第 2 張')
  await click('A2')
  await click('儲存 2 張小卡')
  await click('仍要儲存')
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await expect(page.locator('article')).toHaveCount(6)
  await page.getByText('批次操作', { exact: true }).click()
  await page.locator('.open-card').nth(0).click()
  await page.locator('.open-card').nth(1).click()
  await page.getByText('修改或移動').click()
  await option('批次', 'Group B｜')
  await click('儲存')
  await expect(top().getByRole('alert')).toContainText('成員')
  await top().getByText('重新指定成員').click()
  await click('全團')
  await option('收藏狀態', '心願清單')
  await click('儲存')
  await click('套用變更')
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: '心願清單' }).click()
  await expect(page.locator('article')).toHaveCount(2)
  await page.locator('.quick-status').first().click()
  await click('已收藏')
  await top().getByLabel('持有數量').fill('3')
  await click('儲存')
  await expect(page.locator('article')).toHaveCount(1)
  await page.getByText('批次操作').click()
  await page.locator('.open-card').first().click()
  await page.getByLabel('刪除所選').click()
  await click('確認刪除')
  await expect(page.locator('article')).toHaveCount(0)
})
test('mobile navigation, empty start, dark theme and persistence', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.getByRole('button', { name: '切換深色模式' }).click()
  await page.getByLabel('開啟選單').click()
  await page.getByRole('link', { name: '網站設定' }).click()
  await expect(page.getByText(/示範|範例/)).toHaveCount(0)
  await page.getByLabel('開啟選單').click()
  await page.getByRole('link', { name: '首頁' }).click()
  await expect(page.locator('.empty')).toContainText('第一張')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('.empty')).toBeVisible()
})
test('group, batch and card pages reload, add a back and detach an unnamed batch', async ({ page }) => {
  const lib = fixture()
  lib.cards[0].back = undefined
  const { click, input } = ui(page)
  await openWithState(page, lib)
  await page.getByRole('link', { name: '團體與成員' }).click()
  await page.locator('.entity-open').first().click()
  await expect(page).toHaveURL(/\/groups\//)
  await page.reload()
  await page.getByRole('link', { name: 'Series A', exact: true }).click()
  await page.locator('.batch-tile').click()
  await expect(page).toHaveURL(/\/batches\//)
  await page.getByText('編輯批次').click()
  await input('批次名稱', '')
  await click('儲存')
  await page.reload()
  await expect(page.locator('h1')).toHaveText('Group A｜Series A sa 測試卡類')
  await page.locator('.open-card').first().click()
  await expect(page).toHaveURL(/\/cards\//)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.reload()
  await expect(page.locator('.portrait .upload')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await page.locator('.portrait input').setInputFiles(card2)
  await click('調色')
  await page.getByLabel('色溫數值').fill('-65')
  await expect(page.getByRole('slider', { name: '色溫' })).toHaveValue('-65')
  await page.screenshot({ path: 'test-results/photo-editor-mobile.png' })
  await click('套用編輯')
  await expect(page.getByText('查看背面')).toBeVisible()
  await page.reload()
  await page.getByText('查看背面').click()
  await page.locator('.batch-link').click()
  await page.getByText('刪除批次').click()
  await click('刪除')
  await expect(page).toHaveURL('/series/group_a/series_a')
  await page.reload()
  await expect(page.locator('.batch-tile')).toHaveCount(0)
  await expect(page.locator('article')).toHaveCount(2)
  await expect(page.locator('.caption').first()).toContainText('Series A 測試卡類')
})
