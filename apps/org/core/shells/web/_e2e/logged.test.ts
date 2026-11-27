// Every record shows when and by whom it was created and last updated, as
// the log has it, in every browser, light and dark. Camille adds a
// contact on 24 October, Julien another on the 25th and updates the
// first on the 26th, the day the dev server is at. Contacts hold no date
// and no person of their own, yet their View panel offers a calendar,
// which places the two by Created, and a list, once Display shows who
// created each and when; a table orders them by Updated either way;
// Filter keeps Julien's by Created by; the first's page
// ends its properties with its four. A meeting's calendar still places
// them by their start, and an invoice's by the day it is due, with
// Created and Updated among the dates it offers. `SHOTS` names where its
// screenshots go. Run by `cella test e2e logged`.
// covers: contact invoice meeting

import { after, before, test } from 'node:test'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Page } from 'playwright-core'
import * as contactApi from '@cella/org-contact/api'
import { single, type Deps } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { addFilter, choose, chosen, offered } from './controls.ts'
import { reader, sign } from './lanterne.ts'

// Contact's commands, each called with one item, answering that write's outcome.
const add = single(contactApi.add)
const update = single(contactApi.update)

const camille = 'camille@lanterne.example'
const julien = 'julien@lanterne.example'
const shots = process.env.SHOTS ?? '.data/shots/logged'
const su = new pg.Client()
let app: pg.Client

// The scope's day, for the writes after it and the server started then.
async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
}

const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const settled = (out: { state: string; reason?: string }) => assert.equal(out.state, 'settled', out.reason)

before(async () => {
  await su.connect()
  await on('2026-10-24')
  settled(await add({ id: 'logged-estampe', kind: 'company', name: 'Atelier Estampe' }, as(camille)))
  await on('2026-10-25')
  settled(await add({ id: 'logged-tampon', kind: 'company', name: 'Bureau Tampon' }, as(julien)))
  await on('2026-10-26')
  settled(await update({ id: 'logged-estampe', fields: { tags: ['met at the fair'] } }, as(julien)))
})

after(async () => {
  await app.end()
  await su.end()
})

const panel = (page: Page) => page.locator('section.card', { has: page.getByRole('heading', { name: 'View', exact: true }) })

// The contacts a table draws, by id, in its order.
const listed = (page: Page) =>
  page.locator('table tbody tr a.stretched').evaluateAll((as) => as.map((a) => decodeURIComponent((a.getAttribute('href') ?? '').replace(/^\/contacts\//, ''))))

// Polls what the page draws until it holds, then asserts it.
async function until<T>(read: () => Promise<T>, holds: (x: T) => boolean, message: string) {
  let last = await read()
  for (let tries = 0; tries < 60 && !holds(last); tries++) {
    await new Promise((r) => setTimeout(r, 250))
    last = await read()
  }
  assert.ok(holds(last), `${message}: ${JSON.stringify(last)}`)
}

eachBrowser((browserName, launch) => {
  test(`${browserName}: a collection with no date of its own offers a calendar by Created, a table orders by Updated and filters by Created by, and a record's page ends with its four, light and dark`, async () => {
    mkdirSync(shots, { recursive: true })
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      for (const scheme of ['light', 'dark'] as const) {
        const at = `${browserName}, ${scheme}`
        const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, colorScheme: scheme, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
        await signIn(context, base, camille)
        const page = await context.newPage()
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
        // Not `networkidle` alone: no browser promises a quiet network
        // within the window a test can wait. A collection's own View
        // panel is what most callers read next; a record's page, which
        // has no View panel, waits for its own `ready` locator instead.
        const visit = async (path: string, ready = panel(page)) => {
          await page.goto(`${base}${path}`)
          await ready.waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          await hydrated(page)
        }
        const layout = async (name: string) => {
          await panel(page).getByRole('button', { name, exact: true }).click()
          await page.waitForURL((u) => u.searchParams.get('view') === name.toLowerCase())
          // Not `networkidle` alone, as above; the panel says the layout
          // once the page has drawn it, so what is changed next is
          // changed from it.
          await until(() => panel(page).getByRole('button', { name, exact: true }).getAttribute('aria-pressed'), (p) => p === 'true', `${name} is drawn`)
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        }
        const date = () => panel(page).getByRole('combobox', { name: 'Date' })

        // A calendar of contacts, by Created: each on the day it was added;
        // grouped by nothing, so the table later reads as one.
        await visit('/contacts?by=')
        await layout('Calendar')
        await until(() => chosen(date()), (v) => v === 'created', `${at}: the calendar places contacts by Created`)
        const day = (d: string) => page.locator(`.calendar li.day[aria-label^="${d},"] li.entry`)
        await until(() => day('2026-10-24').allInnerTexts(), (t) => t.some((x) => x.includes('Atelier Estampe')), `${at}: Camille's contact sits on the 24th`)
        await until(() => day('2026-10-25').allInnerTexts(), (t) => t.some((x) => x.includes('Bureau Tampon')), `${at}: Julien's sits on the 25th`)
        assert.equal(await page.locator('.calendar li.entry').count(), 2, `${at}: a contact the founding carried in sits on no day of October, created the day the template was founded`)
        await page.screenshot({ path: `${shots}/contacts-calendar-${browserName}-${scheme}.png`, fullPage: true })

        // A list of them, who created each and when, once Display shows
        // them: contacts hold neither by default. List is already the
        // collection's own layout, so choosing it leaves `view` out of
        // the address; `layout`'s wait for it would never resolve.
        await panel(page).getByRole('button', { name: 'List', exact: true }).click()
        // Not `networkidle` alone, as above.
        await until(() => panel(page).getByRole('button', { name: 'List', exact: true }).getAttribute('aria-pressed'), (p) => p === 'true', `${at}: List is drawn`)
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        // the fields drawn are Fields' chips, each with its ×; the + lists
        // the rest
        const drawn = () => panel(page).getByRole('button', { name: /^Hide / }).count()
        const own = await drawn()
        const add = async () => {
          await panel(page).getByRole('button', { name: 'Add', exact: true }).click()
          const display = page.getByRole('dialog', { name: 'Add a field' })
          await display.waitFor()
          return display
        }
        const display = await add()
        const cards = (u: URL) => (u.searchParams.get('cards') ?? '').split(',')
        await display.getByRole('checkbox', { name: 'Created', exact: true }).check()
        // Each field drawn, not just in the address, before the next is
        // chosen: `showing`, which the checkbox reads, is the collection's
        // own, a tick behind the address it comes from.
        await page.waitForURL((u) => cards(u).includes('created'))
        await panel(page).getByRole('button', { name: 'Hide Created', exact: true }).waitFor()
        assert.equal(await drawn(), own + 1, `${at}: one more chip`)
        await display.getByRole('checkbox', { name: 'Created by', exact: true }).check()
        await page.waitForURL((u) => cards(u).includes('created_by'))
        await panel(page).getByRole('button', { name: 'Hide Created by', exact: true }).waitFor()
        assert.equal(await drawn(), own + 2, `${at}: and another`)
        await page.keyboard.press('Escape')
        const line = (name: string) => page.locator('ul.list > li', { hasText: name })
        await until(() => line('Atelier Estampe').locator('.meta .person .text').innerText(), (t) => t === 'Camille Martin', `${at}: the list names who created the first`)
        await until(() => line('Bureau Tampon').locator('.meta .person .text').innerText(), (t) => t === 'Julien Petit', `${at}: and the second`)
        assert.notEqual((await line('Atelier Estampe').locator('.meta .dated').innerText()).trim(), '—', `${at}: and when`)
        await page.screenshot({ path: `${shots}/contacts-list-${browserName}-${scheme}.png`, fullPage: true })

        // A table ordered by Updated, either way.
        await layout('Table')
        await choose(panel(page).getByRole('combobox', { name: 'Order by' }), { label: 'Updated' })
        await page.waitForURL((u) => u.searchParams.get('sort') === 'updated')
        await until(() => listed(page), (ids) => ids[0] === 'logged-tampon' && ids[1] === 'logged-estampe', `${at}: by Updated, the 25th's first`)
        await panel(page).getByRole('button', { name: 'Ascending' }).click()
        await page.waitForURL((u) => u.searchParams.get('sort') === '-updated')
        // The founding dates the contacts it carried in on the day the
        // scenario's template was made, after the dev server's clock.
        const ours = (ids: string[]) => ids.filter((i) => i.startsWith('logged-'))
        await until(() => listed(page), (ids) => ours(ids)[0] === 'logged-estampe' && ours(ids)[1] === 'logged-tampon', `${at}: descending, the 26th's before the 25th's`)

        // Filtered by Created by: Julien's alone, through the filter
        // bar's + Filter, never the View panel's, which carries no Filter.
        await addFilter(page, 'Created by')

        const his = page.locator(`[role="menuitemcheckbox"][data-value="${julien}"]`)
        await his.waitFor()
        await his.click()
        await page.waitForURL((u) => u.searchParams.has('where'))
        assert.deepEqual(JSON.parse(new URL(page.url()).searchParams.get('where') ?? '[]'), [{ field: 'created_by', is: [julien] }])
        await page.keyboard.press('Escape')
        await page.locator('h1').first().hover()
        await until(() => listed(page), (ids) => ids.length === 1 && ids[0] === 'logged-tampon', `${at}: Created by Julien keeps his contact alone`)

        // The first's page: its Dates section ends with Created and
        // Updated, each its day and who, as Properties now draws them.
        const dates = page.locator('section.sect', { has: page.getByRole('heading', { name: 'Dates', exact: true }) })
        await visit('/contacts/logged-estampe', dates)
        const stamp = (label: string) => dates.locator(`[title="${label}"]`)
        const createdWhen = (await stamp('Created').locator('.text').innerText()).trim()
        const updatedWhen = (await stamp('Updated').locator('.text').innerText()).trim()
        const createdWho = (await stamp('Created').locator('.who').innerText()).trim()
        const updatedWho = (await stamp('Updated').locator('.who').innerText()).trim()
        assert.ok(createdWho.includes('Camille Martin') && updatedWho.includes('Julien Petit'), `${at}: the drawer names who created and who updated it: ${createdWho} / ${updatedWho}`)
        assert.notEqual(createdWhen, updatedWhen, `${at}: created and updated on two days`)
        await page.screenshot({ path: `${shots}/contact-${browserName}-${scheme}.png`, fullPage: true })

        // A meeting's calendar by its start, an invoice's by its due day,
        // each offering Created and Updated beside.
        for (const [path, want] of [
          ['/meetings', 'at'],
          ['/invoices?view=calendar', 'due'],
        ]) {
          await visit(path)
          assert.equal(await chosen(date()), want, `${at}: ${path} places its rows by ${want}`)
          const values = (await offered(date())).map((o) => o.value)
          assert.ok(values.includes('created') && values.includes('updated'), `${at}: ${path} offers Created and Updated: ${values}`)
        }

        assert.deepEqual(errors, [], `${at}: no page error`)
        await context.close()
      }
    } finally {
      await browser.close()
      await stop()
    }
  })
})
