// Leaving a page loses no write, in every browser: signed in as Camille
// on the dev server, she drops a card from the task board's Next column
// into Active, and its post reaches the server, which starts its run and
// asks for her signature, but the answer never reaches the page. She
// reloads: the page asks first, by the browser's own prompt, and she
// leaves; what the page she left threw as it went is no fault, and the
// page she lands on throws nothing. As the board mounts again it posts
// the drop again under the key it first went with, the server answers
// with the run the first post started, her browser signs it, and the
// card stands in Active, the log holding the move once. Reloaded once
// nothing is under way, the page asks nothing. A drop a closed tab left
// in flight on a card the board does not show, hidden by a search, is
// left be, and posted again once she searches for the card by its title
// and the board shows it, standing once.
// Run by `cella test e2e left`.
// covers: task
// browsers: one at a time: each drops the first card in Next, which another browser's drop would take

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'

const camille = 'camille@lanterne.example'
const su = new pg.Client()

before(async () => {
  await su.connect()
})

after(async () => {
  await su.end()
})

// The moves of tasks Camille has made, as the log holds them: her
// browsers run one at a time, so a count that grows is this drop's.
const moves = async () =>
  (await su.query<{ n: number }>(`SELECT count(*)::int AS n FROM cella.log WHERE op = 'task:task:move' AND actor = $1`, [camille])).rows[0].n

eachBrowser((browserName, launch) => {
  test(`${browserName}: a drop left in flight by a reload is asked about, posted again once under its key, and stands`, { timeout: 240_000 }, async () => {
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, camille)
      const page = await context.newPage()
      // Every error a document throws, uncaught or a promise left
      // unhandled, told by the document that threw it: each names itself
      // before its first script runs.
      const thrown: { document: string; message: string }[] = []
      await page.exposeBinding('__thrown', (_source, document: string, message: string) => {
        thrown.push({ document, message })
      })
      await page.addInitScript(() => {
        const name = Math.random().toString(36).slice(2)
        // A report from a document already torn down is lost, and raises
        // nothing of its own.
        const report = (message: string) => void (window as any).__thrown(name, message).catch(() => {})
        Object.defineProperty(window, '__document', { value: name })
        addEventListener('error', (e) => report(e.message))
        addEventListener('unhandledrejection', (e) => report(String(e.reason?.message ?? e.reason)))
      })
      const named = () => page.evaluate(() => (window as any).__document as string)
      const errors = (but?: string) => thrown.filter((e) => e.document !== but).map((e) => e.message)
      // Every dialog the page raises, answered as a person choosing Leave.
      const asked: string[] = []
      page.on('dialog', (d) => {
        asked.push(d.type())
        void d.accept()
      })
      await page.goto(`${base}/tasks?across=1`)
      const lane = (name: string) => page.locator(`[data-drop-list="${name}"]`)
      await lane('next').locator('a[data-drag-item]').first().waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      await hydrated(page)

      const first = lane('next').locator('a[data-drag-item]').first()
      const id = await first.getAttribute('data-drag-id')
      assert.ok(id, 'Next holds a card')
      const before = await moves()
      const card = page.locator(`a[data-drag-id="${id}"]`)
      const into = page.locator('section.swimlane', { has: card }).locator('[data-drop-list="active"]')
      // Its swimlane in view, as a hand sees what it drags across.
      await page.locator('section.swimlane', { has: card }).scrollIntoViewIfNeeded()

      // Every post from the drop on reaches the server, which starts the
      // drop's run and asks for her signature; each answer is held from
      // the page until the reload has landed on the next document, then
      // dropped, as a reload drops what its page waited on. Dropped as
      // soon as she chose Leave, it would reach the page she leaves while
      // that page still runs, as it does until the reload's own answer
      // comes, and the page would post the drop once more (`retried` in
      // the kit's `post`), past the hold, and sign it itself; the board
      // she lands on, read before that signature, would draw the card in
      // Next with no draft left to replay.
      let reached!: () => void
      const posted = new Promise<void>((go) => (reached = go))
      let landed!: () => void
      const reloaded = new Promise<void>((go) => (landed = go))
      let holding = false
      await page.route('**/*', async (route) => {
        if (holding && route.request().method() === 'POST') {
          const sent = route.fetch().catch(() => {})
          reached()
          await Promise.all([sent, reloaded])
          await route.abort().catch(() => {})
          return
        }
        await route.continue().catch(() => {})
      })
      const from = (await card.boundingBox())!
      const to = (await into.boundingBox())!
      await page.mouse.move(from.x + 30, from.y + 10)
      await page.mouse.down()
      await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 20 })
      holding = true
      await page.mouse.up()
      await Promise.race([posted, page.waitForTimeout(10_000).then(() => assert.fail('the drop posted nothing within 10 s'))])
      await into.locator(`a[data-drag-id="${id}"]`).waitFor({ timeout: 2_000 })
      assert.equal(await moves(), before, 'nothing is written while the run waits on her signature')

      // She reloads while it is under way: the page asks first. What the
      // page she leaves throws as its waits are dropped, as WebKit reports
      // a write the leave cuts off, nobody sees; every error of the page
      // she lands on, from its first script on, is still a fault.
      const gone = await named()
      assert.deepEqual(errors(), [], 'the board threw nothing before she left it')
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await page.reload({ timeout: 30_000 }).finally(landed)
      assert.deepEqual(asked, ['beforeunload'], 'the page asked before it was left, while the drop was under way')
      assert.notEqual(await named(), gone, 'the reload landed on a new document')

      // The board mounts again, posts the drop again under its key, and
      // her browser signs the run the first post started.
      for (let i = 0; i < 100 && (await moves()) === before; i++) {
        await page.waitForTimeout(100)
      }
      const { rows } = await su.query(`SELECT status FROM task.task WHERE id = $1`, [id])
      assert.equal(rows[0]?.status, 'active', 'the drop left in flight was posted again and stands')
      await page.waitForTimeout(1_000)
      assert.equal(await moves(), before + 1, 'the log holds the move once')
      await page.locator(`[data-drop-list="active"] a[data-drag-id="${id}"]`).waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      // Dropped from the drafts once the replay stood and the page read again.
      await page.waitForFunction(() => !Object.keys(localStorage).some((k) => k.includes(':write:')), undefined, { timeout: 15_000 })

      // Nothing under way: a reload asks nothing.
      await page.reload({ timeout: 30_000 })
      await page.locator(`[data-drop-list="active"] a[data-drag-id="${id}"]`).waitFor()
      assert.deepEqual(asked, ['beforeunload'], 'nothing under way, nothing asked')
      assert.deepEqual(errors(gone), [], 'the pages she landed on threw nothing')
    } finally {
      await browser.close()
      await stop()
    }
  })
})

eachBrowser((browserName, launch) => {
  test(`${browserName}: a drop left in flight on a card the board does not show yet is posted again once it shows it, and stands`, { timeout: 240_000 }, async () => {
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, camille)
      const first = await context.newPage()
      await first.goto(`${base}/tasks?across=1`)
      const lane = (name: string) => first.locator(`[data-drop-list="${name}"]`)
      await lane('next').locator('a[data-drag-item]').first().waitFor()
      await first.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      await hydrated(first)

      const id = await lane('next').locator('a[data-drag-item]').first().getAttribute('data-drag-id')
      assert.ok(id, 'Next holds a card')
      const before = await moves()
      const card = first.locator(`a[data-drag-id="${id}"]`)
      const into = first.locator('section.swimlane', { has: card }).locator('[data-drop-list="active"]')
      await first.locator('section.swimlane', { has: card }).scrollIntoViewIfNeeded()

      // The drop's post reaches the server, which starts its run and asks
      // for her signature, but its answer never reaches the tab, which
      // she closes.
      let reached!: () => void
      const posted = new Promise<void>((go) => (reached = go))
      let closed!: () => void
      const closing = new Promise<void>((go) => (closed = go))
      let holding = false
      await first.route('**/*', async (route) => {
        if (holding && route.request().method() === 'POST') {
          await route.fetch().catch(() => {})
          reached()
          await closing
          await route.abort().catch(() => {})
          return
        }
        await route.continue().catch(() => {})
      })
      const from = (await card.boundingBox())!
      const to = (await into.boundingBox())!
      await first.mouse.move(from.x + 30, from.y + 10)
      await first.mouse.down()
      await first.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 20 })
      holding = true
      await first.mouse.up()
      await Promise.race([posted, first.waitForTimeout(10_000).then(() => assert.fail('the drop posted nothing within 10 s'))])
      await first.close({ runBeforeUnload: false })
      closed()
      assert.equal(await moves(), before, 'nothing is written while the run waits on her signature')

      // She opens the board again under a search no card matches: the
      // board does not show the card, so it leaves its drop be.
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      const hiding = 'no card is called this'
      await page.goto(`${base}/tasks?across=1&q=${encodeURIComponent(hiding)}`)
      const chip = page.locator('.bar .chip', { hasText: `Search contains "${hiding}"` })
      await chip.waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      await hydrated(page)
      await page.waitForTimeout(1_500)
      assert.equal(await page.locator(`a[data-drag-id="${id}"]`).count(), 0, 'the search hides the card')
      assert.equal(await moves(), before, 'a drop whose card the board does not show is not posted')

      // She searches for the card by its title instead: the board shows
      // it, posts the drop again under its key, and her browser signs the
      // run the first post started.
      const title = (await su.query<{ title: string }>(`SELECT title FROM task.task WHERE id = $1`, [id])).rows[0].title
      await chip.getByRole('button', { name: new RegExp(`^Search contains "${hiding}"`) }).click()
      const search = page.getByRole('textbox', { name: 'Search' })
      await search.waitFor()
      await search.fill(title)
      await page.waitForURL((u) => u.searchParams.get('q') === title)
      await page.locator(`a[data-drag-id="${id}"]`).waitFor()
      for (let i = 0; i < 100 && (await moves()) === before; i++) {
        await page.waitForTimeout(100)
      }
      const { rows } = await su.query(`SELECT status FROM task.task WHERE id = $1`, [id])
      assert.equal(rows[0]?.status, 'active', 'the drop was posted again once its card was shown, and stands')
      await page.waitForTimeout(1_000)
      assert.equal(await moves(), before + 1, 'the log holds the move once')
      await page.locator(`[data-drop-list="active"] a[data-drag-id="${id}"]`).waitFor()
      await page.waitForFunction(() => !Object.keys(localStorage).some((k) => k.includes(':write:')), undefined, { timeout: 15_000 })
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
      await stop()
    }
  })
})
