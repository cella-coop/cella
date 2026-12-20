// The pinned scenario, in every browser, on a seeded Lanterne through
// the dev server: Léa, a member in Web, finds in Web the tasks Web's
// own. Inès, in Web, Care and Tools and no member, reads the tasks of
// those circles and of the assembly and of no other circle, and reads
// no circle of the structure, so she is in the assembly though her
// cookie names Web, and its tasks are the assembly's own; she chooses
// Every circle in the View panel and saves the view, which reads the
// rows of every circle she reads and none of the others', and counts
// them so on its tab. She pins it and the tasks' All under Pinned, each
// from its chip's menu, and finds both in the sidebar whatever her
// cookie names and after a reload, the view across circles opening on
// the rows of all of them; renamed on its chip, its pin follows, and
// deleted from its menu, it goes. `SHOTS` names where its screenshots
// go. It writes nothing to the log. Run by `cella test e2e pinned`.
// covers: task

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import type { Page } from 'playwright-core'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'

const su = new pg.Client()

const shots = process.env.SHOTS ?? '.data/shots/pinned'
const ines = 'ines@lanterne.example'
const lea = 'lea@lanterne.example'
const name = 'Tasks across circles'

// The circles of the tasks the page lists, by each task's owning circle,
// once its rows are drawn and no navigation dims them.
async function listed(page: Page, owner: Map<string, string>): Promise<string[]> {
  await page.locator('main a[href^="/tasks/"]').first().waitFor()
  await page.waitForFunction(() => !document.querySelector('main [aria-busy="true"]'))
  const ids = await page.locator('main a[href^="/tasks/"]').evaluateAll((as) => as.map((a) => decodeURIComponent(a.getAttribute('href')!.split('/')[2]!.split(/[?#]/)[0]!)))
  assert.ok(ids.length > 0, 'the page lists tasks')
  return [...new Set(ids.map((id) => owner.get(id) ?? `unknown ${id}`))].sort()
}

// A view's chip in the view bar, and an item of its menu chosen, opened
// by a right click on it.
const viewChip = (page: Page, view: string) => page.getByRole('navigation', { name: 'Views' }).getByRole('link', { name: view, exact: true })
async function chosen(page: Page, view: string, item: string) {
  await viewChip(page, view).click({ button: 'right' })
  await page.getByRole('menu', { name: `view ${view}` }).getByRole('menuitem', { name: item }).click()
}

// The views Pinned lists, each its name and address.
const pins = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Main' })
    .locator('.pinned a')
    .evaluateAll((as) => as.map((a) => ({ name: a.textContent?.trim() ?? '', href: a.getAttribute('href') ?? '' })))

before(async () => {
  await su.connect()
})

after(async () => {
  await su.end()
})

eachBrowser((engine, launch) => {
  test(`${engine}: in Web the tasks are Web's own, a view across circles reads every circle Inès reads, and Pinned holds it and All the same wherever she is`, async () => {
    mkdirSync(shots, { recursive: true })
    const owner = new Map((await su.query<{ id: string; circle: string }>(`SELECT id::text, circle FROM task.task`)).rows.map((r) => [r.id, r.circle]))
    const holding = [...new Set(owner.values())].sort()
    const assembly = (await su.query<{ id: string }>(`SELECT id FROM circle.circle WHERE assembly`)).rows[0]!.id
    const reads = [assembly, 'care', 'tools', 'web'].sort()
    assert.ok(holding.some((c) => !reads.includes(c)), 'some circle Inès does not read holds tasks')
    const browser = await launch()
    const dev = await serve()
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
    const member = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
    try {
      // Léa, a member, reads every circle and sits in Web: there, the
      // tasks are Web's own.
      await signIn(member, dev.base, lea)
      await member.addCookies([{ name: 'cella-lens', value: 'web', url: dev.base }])
      const inWeb = await member.newPage()
      await inWeb.goto(`${dev.base}/tasks`)
      // Not `networkidle` alone: no browser promises a quiet network
      // within the window a test can wait. A task row is what `listed`
      // reads next.
      await inWeb.locator('main a[href^="/tasks/"]').first().waitFor()
      await inWeb.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      assert.deepEqual(await listed(inWeb, owner), ['web'], `${engine}: in Web the tasks are Web's own`)
      await inWeb.screenshot({ path: `${shots}/lens-web-${engine}.png` })
      await member.close()

      // Inès reads no circle of the structure, so her cookie naming Web
      // leaves her in the assembly.
      await signIn(context, dev.base, ines)
      await context.addCookies([{ name: 'cella-lens', value: 'web', url: dev.base }])
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
      await page.goto(`${dev.base}/tasks`)
      // Not `networkidle` alone, as above.
      await page.locator('main a[href^="/tasks/"]').first().waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      const nav = page.getByRole('navigation', { name: 'Main' })
      assert.deepEqual(await listed(page, owner), [assembly], `${engine}: Inès, no member, is in the assembly, its tasks its own`)
      assert.deepEqual(await pins(page), [], `${engine}: nothing is pinned yet`)
      assert.equal(await nav.locator('.pinned .hint').count(), 1, `${engine}: Pinned says where a view is pinned from`)

      // Every circle, saved as her own view: the lens's circle is a
      // filter chip now, not a View panel row; its × reads every
      // circle instead.
      const chip = page.locator('.bar .chip', { hasText: 'Circle is' })
      await chip.waitFor()
      await hydrated(page)
      await chip.getByRole('button', { name: "Read every circle's rows" }).click()

      await page.waitForURL(/[?&]across=1/)
      // Not `networkidle` alone, as above; the chip's own detaching is
      // what this click needs. Nothing left to narrow it back to the
      // lens's circle but the Filter menu.
      await chip.waitFor({ state: 'detached' })
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      assert.deepEqual(await listed(page, owner), reads, `${engine}: across circles, the tasks of every circle she reads and none of another's`)
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await page.getByLabel('Rename view Untitled view').fill(name)
      await page.getByLabel('Rename view Untitled view').press('Enter')
      await page.waitForURL(/[?&]v=c-/)
      // Not `networkidle` alone, as above; the saved tab's own count is
      // what this save needs to have settled.
      const tab = page.getByRole('navigation', { name: 'Views' }).getByRole('link', { name })
      await page.waitForFunction((n) => [...document.querySelectorAll('nav[aria-label="Views"] a')].some((a) => a.textContent?.trim() === n && /\d/.test(a.getAttribute('title') ?? '')), name)
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      const across = [...owner.values()].filter((c) => reads.includes(c)).length
      assert.equal(await tab.getAttribute('title'), `View ${name} tasks ${across}`, `${engine}: its tab counts the tasks of every circle she reads`)
      assert.deepEqual(await listed(page, owner), reads, `${engine}: the saved view reads across circles`)

      // Pinned from each chip's menu, her view, then the tasks' All.
      await chosen(page, name, 'Pin to sidebar')
      await page.getByRole('navigation', { name: 'Views' }).getByRole('link', { name: 'All' }).click()
      await page.waitForURL((u) => !u.searchParams.has('v'))
      // Not `networkidle` alone, as above; a task row is what `listed`
      // reads next.
      await page.locator('main a[href^="/tasks/"]').first().waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      assert.deepEqual(await listed(page, owner), [assembly], `${engine}: All reads the assembly's tasks`)
      await chosen(page, 'All', 'Pin to sidebar')
      await page.waitForFunction(() => document.querySelectorAll('.pinned a').length === 2)
      const pinned = await pins(page)
      assert.deepEqual(pinned.map((f) => f.name), [name, 'Tasks'], `${engine}: both pinned, in the order she pinned them`)
      assert.match(pinned[0]!.href, /^\/tasks\?v=c-[\w-]+&.*across=1/, `${engine}: the view across circles opens at its own address`)
      await viewChip(page, 'All').click({ button: 'right' })
      assert.equal(await page.getByRole('menu', { name: 'view All' }).getByRole('menuitem', { name: 'Unpin from sidebar' }).count(), 1, `${engine}: All reads as pinned`)
      await page.keyboard.press('Escape')
      await page.screenshot({ path: `${shots}/pinned-${engine}.png` })

      // The same whatever her cookie names, and after a reload: in the
      // assembly, as she reads no other circle to be in.
      for (const lens of ['', 'web']) {
        await context.addCookies([{ name: 'cella-lens', value: lens, url: dev.base }])
        await page.goto(`${dev.base}/inbox`)
        // Not `networkidle` alone, as above; Pinned itself is what `pins`
        // reads next.
        await nav.locator('.pinned').first().waitFor()
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        assert.deepEqual(await pins(page), pinned, `${engine}: in ${lens || 'the assembly'}, the same Pinned`)
        await page.reload()
        await nav.locator('.pinned').first().waitFor()
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        assert.deepEqual(await pins(page), pinned, `${engine}: in ${lens || 'the assembly'}, after a reload, the same Pinned`)
        await hydrated(page)
        await nav.locator('.pinned').getByRole('link', { name, exact: true }).click()
        await page.waitForURL(/[?&]v=c-/)
        await page.locator('main a[href^="/tasks/"]').first().waitFor()
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        assert.deepEqual(await listed(page, owner), reads, `${engine}: from ${lens || 'the assembly'}, the view across circles reads the tasks of every circle she reads`)
        assert.equal(await nav.locator('.pinned a[aria-current="page"]').textContent().then((t) => t?.trim()), name, `${engine}: Pinned marks the view open`)
        await nav.locator('.pinned').getByRole('link', { name: 'Tasks', exact: true }).click()
        await page.waitForURL((u) => u.pathname === '/tasks' && !u.searchParams.has('v'))
        await page.locator('main a[href^="/tasks/"]').first().waitFor()
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        assert.deepEqual(await listed(page, owner), [assembly], `${engine}: from ${lens || 'the assembly'}, All reads the circle she is in, the assembly, its own tasks alone`)
      }
      await page.screenshot({ path: `${shots}/pinned-assembly-${engine}.png` })

      // Renamed, its pin follows; deleted, it goes.
      await nav.locator('.pinned').getByRole('link', { name, exact: true }).click()
      await page.waitForURL(/[?&]v=c-/)
      // Not `networkidle` alone, as above; the view's own chip is what
      // `chosen` needs to right-click.
      await viewChip(page, name).waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      await chosen(page, name, 'Rename')
      const naming = page.getByRole('textbox', { name: `Rename view ${name}` })
      await naming.fill('Our tasks')
      await naming.press('Enter')
      await page.waitForFunction(() => [...document.querySelectorAll('.pinned a')].some((a) => a.textContent?.trim() === 'Our tasks'))
      await chosen(page, 'Our tasks', 'Delete')
      await page.waitForFunction(() => document.querySelectorAll('.pinned a').length === 1)
      assert.deepEqual((await pins(page)).map((f) => f.name), ['Tasks'], `${engine}: the deleted view's pin goes with it`)
      assert.deepEqual(errors, [], `${engine}: the pages threw nothing`)
    } finally {
      await member.close()
      await context.close()
      await dev.stop()
      await browser.close()
    }
  })
})
