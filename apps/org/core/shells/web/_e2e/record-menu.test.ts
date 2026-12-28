// A record's context menu in a collection, in every browser, light and
// dark, on a seeded Lanterne through the dev server. Sofia claims a small
// expense for Brand and submits it. On the expenses' board Chloé, who
// holds no mandate for approve-expense, right-clicks its card: Open, Open
// in new tab, Copy link, ruled off from Approve and Refuse, both
// unavailable, each described by the reason circle-person's guard gives,
// judged with the rest of the board's rows in one read; pressing Approve
// writes nothing and Escape puts the focus back on the card. Listed, its
// row shows its ⋯ on hover and opens by Shift+F10 on the focused row, the
// focus back on the row; tabled, by a right click. Hugo, Brand's lead,
// approves it from the same menu, and the card moves to Approved. On the
// tasks' board Camille opens a card's menu from its ⋯: Move to opens its
// states in the board's order, the one the task is in ticked, and
// choosing Active moves it as a drag would; then, by the keyboard alone,
// Shift+F10 on the next card, a letter reaching Move to, the right arrow
// into its states, Escape out of them and out of the menu, the focus back
// on the card, and again to End, Review, chosen by Enter; listed, the
// first task moves on to Review from its row's menu. `SHOTS` names
// where its screenshots go. Run by `cella test e2e record-menu`.
// covers: expense task
// browsers: one at a time: each browser moves the first card of the tasks' Next, which the others would race for

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import type { Browser, Page } from 'playwright-core'
import * as expenseApi from '@cella/org-expense/api'
import { type Deps, single } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

// Expense's commands, each called with one item, answering its write's outcome.
const capture = single(expenseApi.capture)
const submit = single(expenseApi.submit)

const shots = process.env.SHOTS ?? '.data/shots/record-menu'
const camille = 'camille@lanterne.example'
const chloe = 'chloe@lanterne.example'
const hugo = 'hugo@lanterne.example'
const sofia = 'sofia@lanterne.example'

const su = new pg.Client()
let app: pg.Client
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R

before(async () => {
  await su.connect()
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '2026-10-24'`)
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
})

after(async () => {
  await app.end()
  await su.end()
})

// Sofia's claim for Brand, submitted, by its id.
async function claimed(label: string): Promise<string> {
  const c = await capture({ member: sofia, day: '2026-10-23', label, category: '606', net: 10_00, vat: 2_00, receipt: null, circle: 'brand' }, as(sofia))
  assert.equal(c.state, 'settled', `${label} is claimed`)
  const id = c.state === 'settled' ? c.value.expense : ''
  assert.equal((await submit({ expense: id }, as(sofia))).state, 'settled', `${label} is submitted`)
  return id
}

// Waits for a row's column to hold `value`, as a write settles.
async function becomes(table: string, column: string, id: string, value: string) {
  for (let i = 0; i < 60; i++) {
    const r = await one<Record<string, string> | undefined>(`SELECT ${column} FROM ${table} WHERE id = $1`, [id])
    if (r?.[column] === value) {
      return
    }
    await new Promise((done) => setTimeout(done, 100))
  }
  assert.fail(`${table} ${id} never became ${value}`)
}

// The element holding the focus, by its role and name.
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    const role = el?.getAttribute('role') ?? (el?.tagName === 'A' ? 'link' : el?.tagName.toLowerCase())
    const name = el?.querySelector(':scope > .label')?.textContent ?? el?.getAttribute('aria-label') ?? el?.textContent ?? ''
    return el ? `${role}: ${name.trim()}` : ''
  })

// A menu's items, each by its label, with why it is unavailable.
const items = (menu: ReturnType<Page['getByRole']>) =>
  menu.locator('[role=menuitem], [role=menuitemradio]').evaluateAll((els) =>
    els.map((el) => {
      const label = el.querySelector('.label')?.textContent?.trim() ?? ''
      const why = el.getAttribute('aria-disabled') === 'true' ? document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent?.trim() : undefined
      const checked = el.getAttribute('aria-checked')
      return { label, ...(why ? { why } : {}), ...(checked === 'true' ? { checked: true } : {}) }
    }),
  )

// Once the menus have faded in, for a screenshot.
const settled = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))

async function opened(browser: Browser, base: string, actor: string, scheme: 'light' | 'dark', path: string) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: scheme, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
  await signIn(context, base, actor)
  await context.addCookies([{ name: 'cella-theme', value: scheme, url: base }])
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
  await page.goto(`${base}${path}`)
  await hydrated(page)
  // Each path is a board; its first card is what the test needs next.
  await page.locator('a[data-drag-id]').first().waitFor()
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
  return { context, page, errors }
}

eachBrowser((engine, launch) => {
  test(`${engine}: a record's menu offers its writes, unavailable with the guard's reason where the reader may not make them, and moves a card as a drag would`, async () => {
    mkdirSync(shots, { recursive: true })
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      for (const scheme of ['light', 'dark'] as const) {
        const at = `${engine}, ${scheme}`
        const label = `Proof paper, ${engine} ${scheme}`
        const id = await claimed(label)
        const why = (
          await one<{ why: string | null }>(`SELECT circle_person.refused($1, $2, NULL, 'brand', cella.verdict_date()) AS why`, [chloe, 'approve-expense'])
        ).why
        assert.ok(why, 'Chloé holds no mandate for approve-expense, which approving and refusing both need')

        // Chloé, on the board: the card's menu, its writes unavailable.
        {
          const { context, page, errors } = await opened(browser, base, chloe, scheme, '/expenses?across=1')
          const card = page.locator(`a[data-drag-id="${id}"]`)
          await card.click({ button: 'right' })
          const menu = page.getByRole('menu', { name: label, exact: true })
          await menu.waitFor()
          assert.deepEqual(
            await items(menu),
            [{ label: 'Open' }, { label: 'Open in new tab' }, { label: 'Copy link' }, { label: 'Approve', why }, { label: 'Refuse', why }],
            `${at}: her menu opens, links and, ruled off, offers the writes a submitted claim takes, unavailable with the guard's reason`,
          )
          assert.equal(await menu.getByRole('separator').count(), 1, `${at}: the writes are ruled off from the links`)
          const approve = menu.getByRole('menuitem', { name: 'Approve', exact: true })
          await approve.hover()
          await settled(page)
          await page.screenshot({ path: `${shots}/record-menu-refused-${engine}-${scheme}.png` })
          // Pressed though it reads unavailable, as a person may.
          await approve.click({ force: true })
          assert.ok(await menu.isVisible(), `${at}: pressing Approve does nothing, the menu stays`)
          await page.keyboard.press('Escape')
          await menu.waitFor({ state: 'detached' })
          assert.equal(await focused(page), `link: ${await card.textContent().then((t) => t?.trim())}`, `${at}: Escape puts the focus back on the card`)
          assert.equal((await one<{ status: string }>('SELECT status FROM expense.expense WHERE id = $1', [id])).status, 'submitted', `${at}: nothing was written`)

          // Listed: the row's ⋯ on hover, and Shift+F10 on the focused row.
          await page.goto(`${base}/expenses?across=1&view=list`)
          await hydrated(page)
          const row = page.locator('ul.list > li', { hasText: label })
          await row.waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          await row.hover()
          const more = row.getByRole('button', { name: `Actions for ${label}`, exact: true })
          await more.waitFor()
          // Once it has faded in.
          await more.evaluate((el) => new Promise((done) => {
            const seen = () => (getComputedStyle(el).opacity === '1' ? done(null) : requestAnimationFrame(seen))
            seen()
          }))
          await more.click()
          await menu.waitFor()
          await page.keyboard.press('Escape')
          await menu.waitFor({ state: 'detached' })
          await row.focus()
          await page.keyboard.press('Shift+F10')
          await menu.waitFor()
          assert.equal(await focused(page), 'menuitem: Open', `${at}: by the keyboard, on its first item`)
          await page.keyboard.press('End')
          assert.equal(await focused(page), 'menuitem: Refuse', `${at}: End is the last, unavailable yet reached`)
          await page.keyboard.press('Escape')
          await menu.waitFor({ state: 'detached' })
          assert.ok(await row.evaluate((el) => el === document.activeElement), `${at}: Escape puts the focus back on the row`)

          // Tabled: a right click on the row.
          await page.goto(`${base}/expenses?across=1&view=table`)
          await hydrated(page)
          const tabled = page.locator('tbody tr', { hasText: label })
          await tabled.waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          await tabled.click({ button: 'right' })
          await menu.waitFor()
          assert.equal((await items(menu)).length, 5, `${at}: a table's row opens the same menu`)
          await page.keyboard.press('Escape')
          assert.deepEqual(errors, [], `${at}: her pages threw nothing`)
          await context.close()
        }

        // Hugo, Brand's lead, approves it from the card's menu.
        {
          const { context, page, errors } = await opened(browser, base, hugo, scheme, '/expenses?across=1')
          await page.locator(`a[data-drag-id="${id}"]`).click({ button: 'right' })
          const menu = page.getByRole('menu', { name: label, exact: true })
          await menu.waitFor()
          const approve = menu.getByRole('menuitem', { name: 'Approve', exact: true })
          assert.equal(await approve.getAttribute('aria-disabled'), null, `${at}: Hugo may approve it`)
          await approve.click()
          await becomes('expense.expense', 'status', id, 'approved')
          await page.locator(`[data-drop-list="approved"] a[data-drag-id="${id}"]`).waitFor()
          const { n } = await one<{ n: number }>(`SELECT count(*)::int AS n FROM cella.log WHERE op = 'expense:expense:approve' AND actor = $1`, [hugo])
          assert.ok(n >= 1, `${at}: the approval is in the log, as his`)
          assert.deepEqual(errors, [], `${at}: his pages threw nothing`)
          await context.close()
        }

        // Camille, on the tasks' board: Move to from a card's ⋯.
        {
          const { context, page, errors } = await opened(browser, base, camille, scheme, '/tasks?across=1')
          const next = page.locator('[data-drop-list="next"] a[data-drag-item]')
          const task = await next.first().getAttribute('data-drag-id')
          assert.ok(task, `${at}: Next holds a card`)
          const card = page.locator(`a[data-drag-id="${task}"]`)
          const title = (await card.locator('.text').first().textContent())?.trim() ?? ''
          await card.hover()
          await page.getByRole('button', { name: `Actions for ${title}`, exact: true }).click()
          const menu = page.getByRole('menu', { name: title, exact: true })
          await menu.waitFor()
          assert.deepEqual(
            (await items(menu)).map((i) => i.label),
            ['Open', 'Open in new tab', 'Copy link', 'Move to', 'Complete'],
            `${at}: a task moves among its open states and completes`,
          )
          const moveTo = menu.getByRole('menuitem', { name: 'Move to', exact: true })
          assert.equal(await moveTo.getAttribute('aria-haspopup'), 'menu', `${at}: Move to opens a submenu`)
          await moveTo.hover()
          const states = page.getByRole('menu', { name: 'Move to', exact: true })
          await states.waitFor()
          assert.deepEqual(
            await items(states),
            [{ label: 'backlog' }, { label: 'next', checked: true }, { label: 'active' }, { label: 'review' }],
            `${at}: its states in the board's order, the one it is in ticked`,
          )
          await settled(page)
          await page.screenshot({ path: `${shots}/record-menu-move-${engine}-${scheme}.png` })
          await states.getByRole('menuitemradio', { name: 'active', exact: true }).click()
          await becomes('task.task', 'status', task, 'active')
          await page.locator(`[data-drop-list="active"] a[data-drag-id="${task}"]`).waitFor()
          // Once the menu has shut, handing the focus back, and the rows are
          // read again.
          await menu.waitFor({ state: 'detached' })
          await next.first().waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})

          // By the keyboard alone, on the next card in Next.
          const other = await next.first().getAttribute('data-drag-id')
          assert.ok(other && other !== task, `${at}: Next holds another card`)
          const second = page.locator(`a[data-drag-id="${other}"]`)
          const named = (await second.locator('.text').first().textContent())?.trim() ?? ''
          const its = page.getByRole('menu', { name: named, exact: true })
          await second.focus()
          await page.keyboard.press('Shift+F10')
          await its.waitFor()
          assert.equal(await focused(page), 'menuitem: Open', `${at}: Shift+F10 opens it on its first item`)
          await page.keyboard.press('m')
          assert.equal(await focused(page), 'menuitem: Move to', `${at}: a letter reaches Move to`)
          await page.keyboard.press('ArrowRight')
          await states.waitFor()
          assert.equal(await focused(page), 'menuitemradio: backlog', `${at}: the right arrow opens its states on the first`)
          await page.keyboard.press('Escape')
          await states.waitFor({ state: 'detached' })
          assert.equal(await focused(page), 'menuitem: Move to', `${at}: Escape leaves the states, back on Move to`)
          await page.keyboard.press('Escape')
          await its.waitFor({ state: 'detached' })
          assert.ok(await second.evaluate((el) => el === document.activeElement), `${at}: and shuts the menu, the focus back on the card`)
          await page.keyboard.press('Shift+F10')
          await its.waitFor()
          await page.keyboard.press('m')
          await page.keyboard.press('Enter')
          await states.waitFor()
          await page.keyboard.press('End')
          assert.equal(await focused(page), 'menuitemradio: review', `${at}: End is the last state`)
          await page.keyboard.press('Enter')
          await becomes('task.task', 'status', other, 'review')
          await page.locator(`[data-drop-list="review"] a[data-drag-id="${other}"]`).waitFor()

          // Listed, searched for: the first task, now Active, moves to Review from its
          // row's menu as from its card's.
          await page.goto(`${base}/tasks?across=1&view=list&q=${encodeURIComponent(title)}`)
          await hydrated(page)
          const listedRow = page.locator('ul.list > li', { hasText: title }).first()
          await listedRow.waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          await listedRow.click({ button: 'right' })
          const listed = page.getByRole('menu', { name: title, exact: true })
          await listed.waitFor()
          await listed.getByRole('menuitem', { name: 'Move to', exact: true }).hover()
          await states.waitFor()
          assert.equal((await items(states)).find((s) => s.checked)?.label, 'active', `${at}: a listed task's Move to ticks where it stands`)
          await states.getByRole('menuitemradio', { name: 'review', exact: true }).click()
          await becomes('task.task', 'status', task, 'review')
          assert.deepEqual(errors, [], `${at}: her pages threw nothing`)
          await context.close()
        }
      }
    } finally {
      await browser.close()
      await stop()
    }
  })
})
