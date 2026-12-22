// A card is dragged across a board by the pointer, in every browser:
// signed in as Camille on the dev server, she presses a card in the task
// board's Next column, carries it into Active with real pointer moves
// and lets go; the card is a link, yet the browser starts no drag of its
// own, the card is drawn in Active at once, pending while its write
// waits on the server, the drop is a move signed as her, and the card
// stays in Active once the page is drawn again. A plain click on a
// card still opens the task. On the expense board, a draft dragged
// toward Approved, a move its own lifecycle never allows, finds the
// column never aims to take it: the pointer lifts and carries, but
// lets go over a column that stays shut, so no write is attempted and
// the card falls back to Draft, with no page error. A task made with
// no project is not lost: it gathers under its own None swimlane on the
// board, as the list finds it too. Run by `cella test e2e board`.
// covers: task expense

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'

const camille = 'camille@lanterne.example'
const thomas = 'thomas@lanterne.example'
const su = new pg.Client()

before(async () => {
  await su.connect()
})

after(async () => {
  await su.end()
})

eachBrowser((browserName, launch) => {
  test(`${browserName}: a card dragged from Next into Active moves there, and a click still opens it`, async () => {
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, camille)
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      // Across circles, the board of every circle's tasks she reads.
      await page.goto(`${base}/tasks?across=1`)
      // Not `networkidle` alone: Firefox, on a cold profile's first
      // navigation, can stay busy past the test's window. A card in Next
      // is what the drag needs; the short, best-effort wait after it lets
      // what is still loading settle.
      const lane = (name: string) => page.locator(`[data-drop-list="${name}"]`)
      await lane('next').locator('a[data-drag-item]').first().waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      await hydrated(page)

      // The board splits into a swimlane per project, each with the whole
      // set of columns under the one header row; a card moves within its
      // own lane, so Active is its lane's.
      const first = lane('next').locator('a[data-drag-item]').first()
      const id = await first.getAttribute('data-drag-id')
      assert.ok(id, 'Next holds a card')
      const card = page.locator(`a[data-drag-id="${id}"]`)
      const swim = page.locator('section.swimlane', { has: card })
      const into = swim.locator('[data-drop-list="active"]')
      const held = () => page.locator(`[data-drop-list="active"] a[data-drag-id="${id}"]`)
      assert.equal(await card.getAttribute('draggable'), 'false', 'the link starts no drag of the browser\'s own')

      // Pressed, carried in small steps as a hand moves, and let go over
      // Active; a native drag would cancel the pointer and snap it back.
      let natives = 0
      await page.exposeFunction('__native', () => natives++)
      await page.evaluate(() => window.addEventListener('dragstart', () => (window as any).__native(), true))
      // Every post from the drop on held back until the card has been
      // seen in Active, so what is drawn before the server answers is
      // tested.
      let release!: () => void
      const answered = new Promise<void>((go) => (release = go))
      let holding = false
      let waiting = false
      await page.route('**/*', async (route) => {
        if (holding && route.request().method() === 'POST') {
          waiting = true
          await answered
        }
        await route.continue()
      })
      const from = (await card.boundingBox())!
      const to = (await into.boundingBox())!
      await page.mouse.move(from.x + 30, from.y + 10)
      await page.mouse.down()
      await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 20 })
      holding = true
      await page.mouse.up()
      assert.equal(natives, 0, 'the browser started no drag of its own')

      // Drawn at once in Active, and pending past 100 ms, while its write
      // waits on the server.
      await into.locator(`a[data-drag-id="${id}"]`).waitFor({ timeout: 2_000 })
      await into.locator(`[aria-busy="true"]:has(a[data-drag-id="${id}"])`).waitFor({ timeout: 2_000 })
      assert.ok(waiting, 'the write was still waiting on the server')
      holding = false
      release()
      await into.locator(`[aria-busy="true"]:has(a[data-drag-id="${id}"])`).waitFor({ state: 'detached', timeout: 10_000 })
      await page.unroute('**/*')
      for (let i = 0; i < 50; i++) {
        const { rows } = await su.query(`SELECT status FROM task.task WHERE id = $1`, [id])
        if (rows[0]?.status === 'active') {
          break
        }
        await page.waitForTimeout(100)
      }
      const { rows } = await su.query(`SELECT status FROM task.task WHERE id = $1`, [id])
      assert.equal(rows[0]?.status, 'active', 'the drop moved it, signed and settled')
      const { rows: entries } = await su.query(`SELECT count(*)::int AS n FROM cella.log WHERE op = 'task:task:move' AND actor = $1`, [camille])
      assert.ok(entries[0].n >= 1, 'the move is in the log, as hers')
      await page.reload()
      await held().waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      await hydrated(page)
      assert.equal(await held().count(), 1, 'drawn again, it is still in Active')

      // A click is not a drag: it opens the task.
      await held().click()
      await page.waitForURL(`${base}/tasks/${id}`)
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
      await stop()
    }
  })

  test(`${browserName}: a task made with no project gathers under the board's None swimlane, and the list finds it too`, async () => {
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, thomas)
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(`${base}/tasks?view=list`)
      await page.getByRole('button', { name: /^New/ }).waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      await hydrated(page)
      const title = `Unfiled, ${browserName} ${Date.now()}`
      await page.getByRole('button', { name: /^New/ }).click()
      const dialog = page.locator('dialog[open]')
      await dialog.waitFor()
      await dialog.getByLabel('Title').fill(title)
      await dialog.getByRole('button', { name: 'Create task' }).click()
      await dialog.waitFor({ state: 'detached' })

      // The list still groups by project (the graft's look), so the
      // unfiled row sorts last under none, past the fixture's hundreds
      // filed in projects; Search finds it by its title regardless.
      await page.keyboard.press('/')
      const search = page.getByRole('textbox', { name: 'Search' })
      await search.fill(title)
      await page.waitForURL((u) => u.searchParams.get('q') === title)
      const row = page.locator('main .rows a[href^="/tasks/"]', { hasText: title })
      await row.waitFor()
      const id = (await row.getAttribute('href'))?.split('/').pop()
      assert.ok(id, 'the unfiled task is found in the list, by Search')

      // The board, by status, swimlanes by project: the task holds none,
      // so it gathers under its own swimlane, labelled None, never
      // dropped for lacking one.
      await page.goto(`${base}/tasks`)
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      const card = page.locator(`a[data-drag-id="${id}"]`)
      await card.waitFor({ timeout: 10000 })
      const swim = page.locator('section.swimlane', { has: card })
      await swim.waitFor()
      assert.match(await swim.locator('.lanebar').innerText(), /None/, 'the card sits under the None swimlane')

      // The column header's total sums every swimlane's own lane, the
      // None one among them, so it no longer undercounts by the rows a
      // board's swimlanes once lost.
      const cardLane = swim.locator('section.lane', { has: card })
      const col = await cardLane.getAttribute('data-drop-list')
      const cols = await swim.locator('section.lane').evaluateAll((els) => els.map((e) => e.getAttribute('data-drop-list')))
      const idx = cols.indexOf(col)
      assert.ok(idx >= 0, 'the card\'s own column is among the swimlane\'s lanes')
      const headerCount = Number(await page.locator('.head .row > h3').nth(idx).locator('.count').innerText())
      const perSwimlane = await page.locator(`section.swimlane section.lane[data-drop-list="${col}"]`).evaluateAll((els) =>
        els.reduce((n, e) => n + Number((e.getAttribute('aria-label') ?? '').split(', ').pop()), 0),
      )
      assert.equal(headerCount, perSwimlane, 'the header counts the None swimlane\'s unfiled card too, not only the filed ones')
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
      await stop()
    }
  })
})

eachBrowser((browserName, launch) => {
  test(`${browserName}: a draft expense dragged toward Approved finds the column shut, and settles back in Draft`, async () => {
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, camille)
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      // Across circles: ex-0008 is Clients', not the assembly's.
      await page.goto(`${base}/expenses?across=1`)
      await page.locator('a[data-drag-item]').first().waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      await hydrated(page)

      // ex-0008 is a draft, never submitted; `expense.moves` leaves a
      // draft only for `submitted`, so the board's Approved column takes
      // no drop of it.
      const id = 'ex-0008'
      const card = page.locator(`a[data-drag-id="${id}"]`)
      await card.waitFor()
      const approved = page.locator('[data-drop-list="approved"]')
      const submitted = page.locator('[data-drop-list="submitted"]')
      const draft = page.locator('[data-drop-list="draft"]')

      const from = (await card.boundingBox())!
      const toSubmitted = (await submitted.boundingBox())!
      const to = (await approved.boundingBox())!
      await page.mouse.move(from.x + 30, from.y + 10)
      await page.mouse.down()
      // A positive control: the lifecycle does allow draft to submitted,
      // so hovering Submitted mid-drag proves the carry is live before
      // Approved's refusal is asked to mean anything.
      // A column runs as tall as its cards, past the viewport in Firefox:
      // aim near its top, which is on screen.
      await page.mouse.move(toSubmitted.x + toSubmitted.width / 2, toSubmitted.y + 40, { steps: 20 })
      const aimed = await page.locator('[data-drop-list="submitted"].aimed').waitFor({ timeout: 3_000 }).then(() => true, () => false)
      assert.equal(aimed, true, 'hovering Submitted aims it: the lifecycle allows draft to submitted, so the drag is live')
      await page.mouse.move(to.x + to.width / 2, to.y + 40, { steps: 20 })
      assert.equal(await approved.evaluate((el) => el.classList.contains('aimed')), false, 'hovering Approved never aims it: the lifecycle leaves no draft there')
      await page.mouse.up()

      await draft.locator(`a[data-drag-id="${id}"]`).waitFor()
      assert.equal(await page.locator(`[data-drop-list="approved"] a[data-drag-id="${id}"]`).count(), 0, 'the drop never reached Approved')
      assert.equal(await draft.locator(`a[data-drag-id="${id}"]`).count(), 1, 'the card settles back in Draft')
      const { rows } = await su.query(`SELECT status FROM expense.expense WHERE id = $1`, [id])
      assert.equal(rows[0]?.status, 'draft', 'the database never saw a write')
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
      await stop()
    }
  })
})
