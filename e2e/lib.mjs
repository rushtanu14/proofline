import { chromium } from '@playwright/test'
export const URL_ = process.env.URL || 'http://localhost:5199/'
export const launch = opts => chromium.launch({ executablePath: process.env.CHROME || `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`, ...opts })
export async function draw(page, sel, strokes, { pace = 0 } = {}) {
  await page.locator(sel).scrollIntoViewIfNeeded(); const b = await page.locator(sel).boundingBox()
  for (const s of strokes) { await page.mouse.move(b.x + s[0].x, b.y + s[0].y); await page.mouse.down(); for (const p of s.slice(1)) { await page.mouse.move(b.x + p.x, b.y + p.y); if (pace) await page.waitForTimeout(pace) } await page.mouse.up(); if (pace) await page.waitForTimeout(pace * 6) }
}
