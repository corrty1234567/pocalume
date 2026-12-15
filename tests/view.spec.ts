import { test, expect } from '@playwright/test'
test('responsive home and card form', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.locator('.empty')).toContainText('從第一張小卡開始收藏')
  await expect(page.locator('article, .fan, .pinned .nav-item')).toHaveCount(0)
  await expect(page.locator('.counters strong')).toHaveText(['0', '0', '0', '0'])
  for (const [width, height] of [
    [1440, 960],
    [1280, 800],
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(350)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.screenshot({ path: 'test-results/view' + width + '.jpg', quality: 90 })
  }
  await page.getByRole('button', { name: '新增小卡' }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'test-results/add.jpg' })
  await page.getByRole('button', { name: '取消' }).click()
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.getByLabel('切換深色模式').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('link', { name: '小卡圖鑑' }).click()
  await page.getByRole('button', { name: '篩選', exact: true }).click()
  await page.waitForTimeout(350)
  await page.screenshot({ path: 'test-results/dark.jpg' })
  expect(errors).toEqual([])
})
