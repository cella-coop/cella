// The circle-views scenario, in every browser, on a seeded Lanterne
// through the dev server: Yusuf, Web's lead, in Web, saves a board of
// Web's tasks by priority as his own view and saves it to Web from its
// chip's menu,
// and publishes a list of Web's timesheets to the org, each by Web's
// write, signed as him. Léa, a member of Web, finds the board as a tab of
// the tasks in Web, reading Web's tasks alone. Sofia, a member outside
// Web, finds the timesheets among the assembly's published views, a tab
// in the assembly, pins it, and reads through it only the timesheets she
// may read of Web's, as the collection's own query reads them for her,
// with nothing said of the rest; Web's unpublished board is a row she
// does not read at all, and a reader outside the scope reads neither.
// Run by `cella test e2e circle-views`.
// covers: core task timesheet

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import type { BrowserContext, Page } from 'playwright-core'
import { page as paged, type Source } from '@cella/org-db'
import { source } from '#lib/server/slices.ts'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'

const su = new pg.Client()
const shots = process.env.SHOTS ?? '.data/shots/circle-views'
const yusuf = 'yusuf@lanterne.example'
const lea = 'lea@lanterne.example'
const sofia = 'sofia@lanterne.example'

before(async () => {
  await su.connect()
})

after(async () => {
  await su.end()
})

// The rows a collection's page lists, by their ids, once drawn.
async function listed(page: Page, collection: string): Promise<string[]> {
  await page.waitForFunction(() => !document.querySelector('main [aria-busy="true"]'))
  return page.locator(`main a[href^="/${collection}/"]`).evaluateAll((as, c) => [...new Set(as.map((a) => decodeURIComponent(a.getAttribute('href')!.slice(c.length + 2).split(/[/?#]/)[0]!)))], collection)
}

const views = (page: Page) => page.getByRole('navigation', { name: 'Views' })

// A chip's menu item chosen, opened by a right click on the chip.
async function chosen(page: Page, view: string, item: string) {
  await views(page).getByRole('link', { name: view, exact: true }).click({ button: 'right' })
  await page.getByRole('menu', { name: `view ${view}` }).getByRole('menuitem', { name: item }).click()
}

// The page's view saved as the viewer's own, named.
async function saving(page: Page, name: string) {
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByLabel('Rename view Untitled view').fill(name)
  await page.getByLabel('Rename view Untitled view').press('Enter')
  await page.waitForURL(/[?&]v=c-/)
  await views(page).getByRole('link', { name, exact: true }).first().waitFor()
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
}

// A member, signed in in `circle`, on `path`.
async function opened(context: BrowserContext, base: string, actor: string, circle: string, path: string): Promise<Page> {
  await signIn(context, base, actor)
  await context.addCookies([{ name: 'cella-lens', value: circle, url: base }])
  const page = await context.newPage()
  await page.goto(`${base}${path}`)
  // Not `networkidle` alone: no browser promises a quiet network within
  // the window a test can wait. The view bar is what every caller reads,
  // and hydrated, so its Save reaches its listener: a click on the
  // server-rendered bar saves nothing, and draws no rename field to fill.
  await views(page).waitFor()
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
  await hydrated(page)
  return page
}

// The collections it reads, each named by a literal, so a run's reach
// takes their slices alone rather than every one.
const sources: Record<string, Source> = {
  timesheets: source('timesheets') as Source,
}

// The rows `actor` reads of a collection through the circle's condition,
// as the collection's one query reads them for them.
async function reads(actor: string, collection: string, circle: string): Promise<string[]> {
  const app = new pg.Client({ user: 'cella_app' })
  await app.connect()
  try {
    await app.query(`SELECT set_config('cella.actor', $1, false)`, [actor])
    return (await paged(app, sources[collection], { where: [{ field: 'circle', is: [circle] }] }, 100_000)).map((r) => String(r.id))
  } finally {
    await app.end()
  }
}

// The views of Web's `actor` reads by name, as row-level security lets
// the app read them.
async function visible(actor: string): Promise<string[]> {
  const app = new pg.Client({ user: 'cella_app' })
  await app.connect()
  try {
    await app.query(`SELECT set_config('cella.actor', $1, false)`, [actor])
    return (await app.query<{ name: string }>(`SELECT name FROM circle.view WHERE circle = 'web' ORDER BY name`)).rows.map((r) => r.name)
  } finally {
    await app.end()
  }
}

eachBrowser((engine, launch) => {
  test(`${engine}: Web's lead saves a board to Web and publishes its timesheets, a member of Web sees the tab, a member outside it reads only what she may`, async () => {
    mkdirSync(shots, { recursive: true })
    const board = `Web board ${engine}`
    const dashboard = `Web hours ${engine}`
    const webs = new Set((await su.query<{ id: string }>(`SELECT id::text FROM task.task WHERE circle = 'web'`)).rows.map((r) => r.id))
    const browser = await launch()
    const dev = await serve()
    try {
      // Yusuf, Web's lead, in Web.
      const lead = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      try {
        const page = await opened(lead, dev.base, yusuf, 'web', '/tasks?view=board&by=priority')
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
        await saving(page, board)
        await chosen(page, board, 'Save to Web')
        const tab = views(page).getByRole('link', { name: board, exact: true })
        await page.waitForFunction((n) => [...document.querySelectorAll('nav[aria-label="Views"] a')].filter((a) => a.textContent?.trim() === n).length === 2, board)
        assert.equal(await tab.count(), 2, `${engine}: the board is his own view and Web's tab`)
        const kept = await su.query<{ circle: string; collection: string; published: boolean; layout: string }>(`SELECT circle, collection, published, spec ->> 'layout' AS layout FROM circle.view WHERE name = $1`, [board])
        assert.deepEqual(kept.rows, [{ circle: 'web', collection: 'tasks', published: false, layout: 'board' }], `${engine}: Web keeps the board, unpublished`)

        await page.goto(`${dev.base}/timesheets?view=list`)
        await page.getByRole('button', { name: 'Save', exact: true }).waitFor()
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        await hydrated(page)
        await saving(page, dashboard)
        await chosen(page, dashboard, 'Publish to the org')
        await page.waitForFunction((n) => [...document.querySelectorAll('nav[aria-label="Views"] a')].filter((a) => a.textContent?.trim() === n).length === 2, dashboard)
        const published = await su.query<{ circle: string; published: boolean }>(`SELECT circle, published FROM circle.view WHERE name = $1`, [dashboard])
        assert.deepEqual(published.rows, [{ circle: 'web', published: true }], `${engine}: Web publishes its timesheets to the org`)
        await page.screenshot({ path: `${shots}/circle-views-lead-${engine}.png` })
        assert.deepEqual(errors, [], `${engine}: the lead's pages threw nothing`)
      } finally {
        await lead.close()
      }
      const id = (await su.query<{ id: string }>(`SELECT id FROM circle.view WHERE name = $1`, [board])).rows[0]!.id
      const hours = (await su.query<{ id: string }>(`SELECT id FROM circle.view WHERE name = $1`, [dashboard])).rows[0]!.id

      // The board unpublished is Web's: Léa, who sits in Web, reads it; Sofia,
      // outside Web, reads the published timesheets alone.
      assert.deepEqual((await visible(lea)).filter((n) => n.endsWith(engine)), [board, dashboard].sort(), `${engine}: Léa reads both of Web's views`)
      assert.deepEqual((await visible(sofia)).filter((n) => n.endsWith(engine)), [dashboard], `${engine}: Sofia reads Web's published view alone, not its unpublished board`)
      // A signed-in reader outside the scope reads no view of Web's, its
      // published one neither, even where the org publishes its circles
      // to such readers; the publication goes again, so the log folds.
      await su.query('SET cella.unbound = on')
      const { rows: [publication] } = await su.query<{ id: string }>(`INSERT INTO circle.publication (policy, parts, "from") VALUES ($1, '{circles}', '2020-01-01') RETURNING id`, [`circle-views-probe-${engine}`])
      try {
        assert.deepEqual((await visible('outside@circle-views.example')).filter((n) => n.endsWith(engine)), [], `${engine}: a reader outside the scope reads none of Web's views`)
      } finally {
        await su.query('DELETE FROM circle.publication WHERE id = $1', [publication!.id])
      }

      // Léa, a member of Web, in Web: the board is a tab, Web's tasks alone.
      const member = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      try {
        const page = await opened(member, dev.base, lea, 'web', '/tasks')
        const tab = views(page).getByRole('link', { name: board, exact: true })
        assert.equal(await tab.count(), 1, `${engine}: Léa finds Web's board as a tab of the tasks`)
        await tab.click()
        await page.waitForURL(new RegExp(`[?&]v=w-${id}`))
        await page.locator('main a[href^="/tasks/"]').first().waitFor()
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        const ids = await listed(page, 'tasks')
        assert.ok(ids.length > 0 && ids.every((t) => webs.has(t)), `${engine}: the board reads Web's tasks alone, ${ids.length} of them`)
        await page.screenshot({ path: `${shots}/circle-views-member-${engine}.png` })
      } finally {
        await member.close()
      }

      // Sofia, outside Web, in the assembly: the published timesheets are
      // a tab there, which she pins, reading only what she may.
      const outside = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      try {
        const seats = await su.query(`SELECT FROM circle.seat WHERE circle = 'web' AND member = $1`, [sofia])
        assert.equal(seats.rowCount, 0, 'Sofia sits outside Web')
        const ag = (await su.query<{ id: string }>(`SELECT circle.assembly() AS id`)).rows[0]!.id
        const page = await opened(outside, dev.base, sofia, ag, '/timesheets')
        assert.equal(await views(page).getByRole('link', { name: board, exact: true }).count(), 0, `${engine}: Web's unpublished board is no tab of hers`)
        const tab = views(page).getByRole('link', { name: dashboard, exact: true })
        assert.equal(await tab.count(), 1, `${engine}: Sofia finds Web's published timesheets in the assembly`)
        await chosen(page, dashboard, 'Pin to sidebar')
        await page.waitForFunction((n) => [...document.querySelectorAll('.pinned a')].some((a) => a.textContent?.includes(n)), dashboard)
        await tab.click()
        await page.waitForURL(new RegExp(`[?&]v=w-${hours}`))
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        const may = new Set(await reads(sofia, 'timesheets', 'web'))
        if (may.size) {
          await page.locator('main a[href^="/timesheets/"]').first().waitFor()
        }
        const ids = await listed(page, 'timesheets')
        assert.equal(ids.length, Math.min(may.size, 100), `${engine}: she reads through it as many of Web's timesheets as she may read, ${may.size}`)
        assert.ok(ids.every((t) => may.has(t)), `${engine}: and only those`)
        assert.match((await tab.getAttribute('title')) ?? '', new RegExp(` ${may.size}$`), `${engine}: its tab counts what she reads`)
        assert.equal(await page.locator('main', { hasText: /hidden|you may not|withheld/i }).count(), 0, `${engine}: nothing says how many it leaves out`)
        await page.screenshot({ path: `${shots}/circle-views-outside-${engine}.png` })
      } finally {
        await outside.close()
      }
    } finally {
      await dev.stop()
      await browser.close()
    }
  })
})
