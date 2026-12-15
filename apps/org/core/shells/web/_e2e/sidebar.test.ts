// The sidebar scenario, in every browser, light and dark, on a seeded
// Lanterne through the dev server: Camille signs in and lands in the
// assembly, the coop's own row first in the coop selector and checked,
// where the motions are the assembly's own and none of Web's,
// the circles she sits in below it, the coop's whole layout in the
// sidebar under its groups, above it only the Inbox and Activity. Each
// of Lanterne's circles, chosen, shows the menu items it shows of the
// layout, one entry an item whichever feat provides it, in
// the layout's order and under its groups. She chooses Brand from the
// selector and stays on the page she chose on; through Web, its one
// group, Work, and its rows; More… opens Web's features page. `SHOTS`
// names where its screenshots go. It
// writes nothing to the log. Run by `cella test e2e sidebar`.
//
// It leaves no page before that page has hydrated (`hydrated`), after a
// `goto` and after a choice in the selector alike, which posts its form
// and loads a page of its own. A page's script imports the root layout's
// and the root error page's code and only then mounts, and the mark is
// set on mounting, so once it is set no import the page started is still
// in flight. That holds in every browser; it matters in Firefox, which
// rejects an import a navigation cuts off, and the page throws it
// ("error loading dynamically imported module"), which `errors` holds:
// a page left before it hydrated failed the scenario under load.
// covers: all

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import type { Page } from 'playwright-core'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'

const su = new pg.Client()

const shots = process.env.SHOTS ?? '.data/shots/sidebar'
const camille = 'camille@lanterne.example'

// The menu items the sidebar keeps out, their collections Settings' or
// unlisted.
const unlisted = new Set(['file.files', 'import.imports'])

// A circle's menu items as the sidebar should draw them, from its
// listing: each run an accordion's name, or none, and one entry an item,
// that collection of its feat, whichever feat provides it.
function expected(listing: string): string[] {
  return listing
    .split(';')
    .filter((run) => run.trim())
    .flatMap((run) => {
      const colon = run.indexOf(':')
      const hrefs = (colon >= 0 ? run.slice(colon + 1) : run).split(',').flatMap((f) => {
        const [feature, collection] = f.trim().split('.')
        assert.ok(feature && collection, `${f.trim()} is a menu item`)
        return collection && !unlisted.has(f.trim()) ? [`/${collection}`] : []
      })
      return colon >= 0 && hrefs.length ? [`[${run.slice(0, colon).trim()}]`, ...hrefs] : hrefs
    })
}

// The sidebar's middle as drawn, every accordion opened: each accordion's
// name in brackets, then its collections; a collection under none as it
// stands; and More…'s address.
async function drawn(page: Page): Promise<{ middle: string[]; more: string | null }> {
  const middle = page.getByRole('navigation', { name: 'Main' }).locator('.middle')
  const shut = middle.locator('button.head[aria-expanded="false"]')
  for (let left = 20; left > 0 && (await shut.count()) > 0; left--) {
    await shut.first().click()
  }
  const items = await middle.locator('button.head, ul a').evaluateAll((els) =>
    els.map((e) => (e.tagName === 'BUTTON' ? `[${e.querySelector('.title')?.textContent?.trim()}]` : e.getAttribute('href')!)),
  )
  return { middle: items, more: await middle.getByRole('link', { name: 'More…' }).getAttribute('href') }
}

before(async () => {
  await su.connect()
})

after(async () => {
  await su.end()
})

eachBrowser((name, launch) => {
  test(`${name}: the sidebar shows the circle Camille is in, the assembly first and where she lands, light and dark`, async () => {
    mkdirSync(shots, { recursive: true })
    const circles = (await su.query<{ id: string; name: string; assembly: boolean; features: string }>(
      `SELECT id, name, assembly, circle.features(id) AS features FROM circle.circle ORDER BY NOT assembly, name`,
    )).rows
    const assembly = circles.find((c) => c.assembly)!
    const browser = await launch()
    try {
      for (const scheme of ['light', 'dark'] as const) {
        const at = `${name}, ${scheme}`
        const dev = await serve()
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
        try {
          // A lens left from before is cleared by the sign-in.
          await context.addCookies([{ name: 'cella-lens', value: 'web', url: dev.base }])
          await signIn(context, dev.base, camille)
          const page = await context.newPage()
          const errors: string[] = []
          page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
          await page.goto(`${dev.base}/inbox`)
          // Not `networkidle` alone: no browser promises a quiet network
          // within the window a test can wait. The coop trigger is what
          // `named` reads next.
          const nav = page.getByRole('navigation', { name: 'Main' })
          const trigger = nav.locator('.coop .trigger')
          await trigger.waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          // The trigger's name: the coop's alone, or through a circle the
          // coop as its eyebrow over the circle's, read as "coop / circle".
          const named = async () =>
            (await trigger.evaluate((t) => {
              const names = t.querySelector('.names')
              return names ? [...names.children].map((c) => c.textContent?.trim()).join(' / ') : (t.querySelector('.name')?.textContent ?? '')
            })).replace(/\s+/g, ' ').trim()

          // The assembly: where she lands, first in the selector and checked.
          assert.equal(await named(), 'Lanterne', `${at}: she lands in the assembly, the trigger naming the coop alone`)
          const top = await nav.locator('.top > ul a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
          assert.deepEqual(top, ['/inbox', '/log'], `${at}: the Inbox and Activity always stand above the features`)
          await hydrated(page)
          const { middle, more } = await drawn(page)
          assert.deepEqual(middle, expected(assembly.features), `${at}: the assembly's menu items, in its order, under its accordions`)
          assert.deepEqual(middle.slice(0, 4), ['[Organization]', '/circles', '/people', '/mandates'], `${at}: its first accordion is Organization, circle's two menu items apart, People between them`)
          assert.ok(middle.includes('/tasks') && middle.includes('/accounts'), `${at}: the assembly, the root, shows the coop's whole layout`)
          assert.equal(more, `/settings/features/${assembly.id}`, `${at}: More… opens the assembly's features page`)
          await page.screenshot({ path: `${shots}/sidebar-assembly-${name}-${scheme}.png` })

          // In the assembly the motions are the assembly's own, none of
          // Web's, and nothing counts what Web holds.
          const motions = new Map((await su.query<{ id: string; circle: string }>(`SELECT id, circle FROM motion.motion`)).rows.map((r) => [r.id, r.circle]))
          assert.ok([...motions.values()].includes('web'), `${at}: Web holds motions of its own`)
          await page.goto(`${dev.base}/motions?view=list&n=1000`)
          await page.locator('main a[href^="/motions/"]').first().waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          await hydrated(page)
          const seen = await page.locator('main a[href^="/motions/"]').evaluateAll((as) => as.map((a) => decodeURIComponent(a.getAttribute('href')!.split('/')[2]!.split(/[?#]/)[0]!)))
          assert.ok(seen.length > 0 && seen.every((id) => motions.get(id) === assembly.id), `${at}: in the assembly, the assembly's motions alone, ${seen.length} of them`)
          assert.equal(await page.locator('main', { hasText: /hidden|in other circles/i }).count(), 0, `${at}: no word of how many another circle holds`)
          await page.goto(`${dev.base}/inbox`)
          await trigger.waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          await hydrated(page)
          await trigger.click()
          const menu = page.getByRole('group', { name: 'Coop' })
          const rows = await menu.getByRole('menuitemradio').evaluateAll((bs) => bs.map((b) => `${b.textContent?.replace(/\s+/g, ' ').trim()}${b.getAttribute('aria-checked') === 'true' ? ' ✓' : ''}`))
          assert.match(rows[0] ?? '', /Lanterne.* ✓$/, `${at}: the coop's own row, the assembly's, is first in the selector, and checked`)
          assert.ok(!rows.some((r) => /All circles/.test(r)), `${at}: no row lists all circles`)
          assert.ok(rows.includes('Brand') && rows.includes('Coordination'), `${at}: the circles she sits in are offered`)
          assert.ok(!rows.includes('Web') && !rows.includes(assembly.name), `${at}: a circle she does not sit in is not, nor the assembly as a circle of its own`)
          await page.screenshot({ path: `${shots}/sidebar-selector-${name}-${scheme}.png` })
          await page.keyboard.press('Escape')

          // Each circle, chosen, shows its own enabled features.
          for (const c of circles.filter((c) => !c.assembly)) {
            await context.addCookies([{ name: 'cella-lens', value: c.id, url: dev.base }])
            await page.goto(`${dev.base}/inbox`)
            // Not `networkidle` alone, as above.
            await trigger.waitFor()
            await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
            assert.equal(await named(), `Lanterne / ${c.name}`, `${at}: the trigger names ${c.name}`)
            await hydrated(page)
            const shown = await drawn(page)
            assert.deepEqual(shown.middle, expected(c.features), `${at}: ${c.name}'s menu items, in its order, under its accordions`)
            assert.equal(shown.more, `/settings/features/${c.id}`, `${at}: More… opens ${c.name}'s features page`)
          }

          // Back to the assembly by the selector, then Web.
          await trigger.click()
          await page.getByRole('menuitemradio', { name: /^L?\s*Lanterne/ }).click()
          // Not `networkidle` alone: no browser promises a quiet network
          // within the window a test can wait, so each wait below is
          // bounded and best-effort, after the state each step needs.
          await page.waitForFunction(() => !document.querySelector('.coop .trigger .names'))
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          assert.equal(await named(), 'Lanterne', `${at}: the assembly's row puts her back in the assembly`)
          await hydrated(page)
          await page.goto(`${dev.base}/tasks`)
          await trigger.waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          await hydrated(page)
          await trigger.click()
          await page.getByRole('menuitemradio', { name: 'Brand' }).click()
          await page.waitForFunction(() => document.querySelector('.coop .name')?.textContent?.includes('Brand'))
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          assert.equal(new URL(page.url()).pathname, '/tasks', `${at}: the selector returns to the page she chose on`)
          await hydrated(page)
          await context.addCookies([{ name: 'cella-lens', value: 'web', url: dev.base }])
          await page.goto(`${dev.base}/tasks`)
          await trigger.waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          await hydrated(page)
          assert.equal(await named(), 'Lanterne / Web', `${at}: choosing Web puts her in Web`)
          const web = circles.find((c) => c.id === 'web')!
          assert.deepEqual((await drawn(page)).middle, expected(web.features), `${at}: Web's menu items, in its order, under Work`)
          assert.equal(await nav.locator('button.head').count(), 1, `${at}: Web shows one group of the layout`)
          assert.equal(await nav.locator('a[aria-current="page"]').getAttribute('href'), '/tasks', `${at}: the sidebar marks Tasks`)
          const owned = new Set((await su.query<{ id: string }>(`SELECT id::text FROM task.task WHERE circle = 'web'`)).rows.map((r) => r.id))
          const listed = await page.locator('main a[href^="/tasks/"]').evaluateAll((as) => as.map((a) => decodeURIComponent(a.getAttribute('href')!.split('/')[2]!.split(/[?#]/)[0]!)))
          assert.ok(listed.length > 0 && listed.every((id) => owned.has(id)), `${at}: the tasks are Web's own, ${listed.length} of them`)
          await page.screenshot({ path: `${shots}/sidebar-web-${name}-${scheme}.png` })

          await nav.getByRole('link', { name: 'More…' }).click()
          await page.waitForURL(`${dev.base}/settings/features/web`)
          // Not `networkidle` alone, as above; Back to app is what this
          // visit needs.
          const backToApp = page.getByRole('link', { name: 'Back to app' })
          await backToApp.waitFor()
          await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
          assert.equal(await backToApp.count(), 1, `${at}: More… opens Web's features page in Settings`)
          assert.deepEqual(errors, [], `${at}: the pages threw nothing`)
        } finally {
          await context.close()
          await dev.stop()
        }
      }
    } finally {
      await browser.close()
    }
  })
})
