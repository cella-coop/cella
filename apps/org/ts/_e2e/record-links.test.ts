// A record's context menu in each of a collection's five layouts, in
// every browser, on a seeded Lanterne through the dev server. Signed in
// as Camille: the tasks listed, tabled, as a gallery and as a board, and
// the meetings as a calendar at a day one is held. In each, a right click
// on a record opens its menu, Open, Open in new tab and Copy link first,
// the record's own writes after them (record-menu's), and Escape shuts it; Shift+F10 on the focused record opens it on Open, the
// arrows reach Copy link, Enter copies the record's own link, the menu
// says so, and the focus is back on the record. The clipboard is stubbed,
// as only Chromium grants a page its permission. It writes nothing. Run
// by `cella test e2e record-links`.
// covers: task meeting

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Page } from 'playwright-core'
import { eachBrowser, serve, signIn } from './browser.ts'

const su = new pg.Client()
let meetingDay = ''

before(async () => {
  await su.connect()
  const r = await su.query<{ day: string }>(`SELECT to_char(at, 'YYYY-MM-DD') AS day FROM meeting.meeting ORDER BY at LIMIT 1`)
  meetingDay = r.rows[0]?.day ?? ''
  assert.ok(meetingDay, 'Lanterne holds a meeting')
})

after(async () => {
  await su.end()
})

// A menu's items, by their label.
const items = (page: Page) => page.getByRole('menu').locator('[role=menuitem]').evaluateAll((els) => els.map((el) => el.querySelector('.label')?.textContent?.trim() ?? ''))

// The link each layout's records are drawn with, by the collection's own
// path, so a view chip, which wears a menu too, is never taken for one.
const layouts = [
  { layout: 'list', path: '/tasks?view=list', records: '/tasks/' },
  { layout: 'table', path: '/tasks?view=table', records: '/tasks/' },
  { layout: 'gallery', path: '/tasks?view=gallery', records: '/tasks/' },
  { layout: 'board', path: '/tasks?view=board', records: '/tasks/' },
  { layout: 'calendar', path: () => `/meetings?view=calendar&at=${meetingDay}`, records: '/meetings/' },
]

eachBrowser((engine, launch) => {
  test(`${engine}: every layout's record opens its menu by the pointer and the keyboard, and copies its link`, async () => {
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, 'camille@lanterne.example')
      await context.addInitScript(() => {
        const w = window as unknown as { copied?: string }
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: async (t: string) => void (w.copied = t), readText: async () => w.copied ?? '' },
        })
      })
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
      for (const l of layouts) {
        const at = `${engine}, ${l.layout}`
        await page.goto(`${base}${typeof l.path === 'string' ? l.path : l.path()}`)
        const record = page.locator(`[data-menu]:has(a[href^="${l.records}"])`).first()
        await record.waitFor({ timeout: 15_000 })
        const link = record.locator(`a[href^="${l.records}"]`).first()
        const href = new URL((await link.getAttribute('href')) ?? '', base).href

        // By the pointer.
        await link.click({ button: 'right' })
        const menu = page.getByRole('menu')
        await menu.waitFor()
        assert.deepEqual((await items(page)).slice(0, 3), ['Open', 'Open in new tab', 'Copy link'], `${at}: a right click opens the record's links first`)
        await page.keyboard.press('Escape')
        await menu.waitFor({ state: 'detached' })

        // By the keyboard: Shift+F10 on the focused record, on Open; the
        // record itself where the keyboard roves its rows, else its link.
        await ((await record.getAttribute('tabindex')) === null ? link : record).focus()
        const focus = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))
        await page.keyboard.press('Shift+F10')
        await menu.waitFor()
        assert.equal(await page.evaluate(() => document.activeElement?.querySelector('.label')?.textContent?.trim()), 'Open', `${at}: the keyboard opens it on Open`)
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Enter')
        await menu.waitFor({ state: 'detached' })
        assert.equal(await page.evaluate(() => (window as unknown as { copied?: string }).copied), href, `${at}: Copy link copies the record's own link`)
        await page.getByText(/^Link to .+ copied$/).waitFor({ state: 'attached' })
        assert.equal(await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120)), focus, `${at}: the focus is back on the record`)
        await page.evaluate(() => void ((window as unknown as { copied?: string }).copied = undefined))
      }
      assert.deepEqual(errors, [], 'no page errors')
      await context.close()
    } finally {
      await browser.close()
      await stop()
    }
  })
})
