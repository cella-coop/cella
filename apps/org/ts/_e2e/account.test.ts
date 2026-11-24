// The account scenario, in every browser, light and dark, on a seeded
// Lanterne through the dev server: Camille opens Settings from the
// account menu and lands on her Account, `/settings/account`, first
// under Personal: her name, email and phone, her theme, and her devices,
// the one she signs with marked as this device. There is no Save: she
// changes her name and presses Enter, and it settles by `profile`,
// signed by her device, saying it saved; she picks another theme, and
// the page wears it at once; and after a reload both
// stand, the sidebar's account naming her by the new name. No field of
// hers opens a motion. `SHOTS` names where its screenshots go. Run by
// `cella test e2e account`.
// browsers: one at a time: each browser renames Camille, whose row the others read back and whose name their pages show
// covers: core

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { choose, chosen } from './controls.ts'

const shots = process.env.SHOTS ?? '/tmp/cella-account-shots'
const camille = 'camille@lanterne.example'

eachBrowser((name, launch) => {
  test(`${name}: Camille changes her name and theme from her Account settings, and both stand after a reload, light and dark`, async () => {
    mkdirSync(shots, { recursive: true })
    const su = new pg.Client()
    await su.connect()
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      for (const scheme of ['light', 'dark'] as const) {
        const at = `${name}, ${scheme}`
        const renamed = `Camille Martin (${name}, ${scheme})`
        const other = scheme === 'light' ? 'dark' : 'light'
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
        await signIn(context, base, camille)
        const page = await context.newPage()
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await page.goto(`${base}/inbox`)
        // Not `networkidle` alone: no browser promises a quiet network
        // within the window a test can wait. The Main navigation is what
        // every visit here leads to.
        const nav = page.getByRole('navigation', { name: 'Main' })
        await nav.waitFor()
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        await hydrated(page)

        const account = nav.locator('.account')
        await account.getByRole('button').first().click()
        await account.getByRole('menuitem', { name: 'Settings' }).click()
        await page.waitForURL(`${base}/settings/account`)
        const form = page.locator('form.settings')
        await form.getByLabel('Name').waitFor()
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        assert.deepEqual(
          (await nav.locator('ul').first().locator('a').allTextContents()).map((t) => t.trim()),
          ['Account', 'Devices'],
          `${at}: Account is Personal's first page`,
        )
        assert.equal(await nav.locator('a[aria-current="page"]').textContent().then((t) => t?.trim()), 'Account', `${at}: the sidebar marks it`)

        const was = await form.getByLabel('Name').inputValue()
        assert.match(was, /^Camille/, `${at}: her name in force`)
        assert.equal(await chosen(form.getByLabel('Theme')), 'system', `${at}: the system's theme, as no cookie says otherwise`)
        assert.doesNotMatch((await form.textContent()) ?? '', /by motion/, `${at}: no field of hers opens a motion`)
        const devices = page.locator('section', { has: page.getByRole('heading', { name: 'Devices' }) })
        assert.match((await devices.textContent()) ?? '', /, this device/, `${at}: the device she signs with is marked`)
        await page.screenshot({ path: `${shots}/account-${name}-${scheme}.png`, fullPage: true })

        assert.equal(await form.getByRole('button', { name: /save/i }).count(), 0, `${at}: the form has no Save`)
        await form.getByLabel('Name').fill(renamed)
        await form.getByLabel('Name').press('Enter')
        await page.locator('.outcome[data-state="settled"]').waitFor()
        await form.getByText('Saved', { exact: true }).waitFor()
        await choose(form.getByLabel('Theme'), other)

        await page.waitForFunction((t) => document.documentElement.dataset.theme === t, other)
        assert.equal(await form.getByLabel('Name').inputValue(), renamed, `${at}: the field shows the name saved`)
        assert.doesNotMatch((await form.textContent()) ?? '', /Not saved/, `${at}: every field saved`)
        const row = await su.query<{ name: string }>('SELECT name FROM person.person WHERE address = $1', [camille])
        assert.equal(row.rows[0]?.name, renamed, `${at}: the profile write settled`)
        await page.screenshot({ path: `${shots}/account-saved-${name}-${scheme}.png`, fullPage: true })

        await page.reload()
        // Not `networkidle` alone, as above; the name field carrying the
        // saved value is what the reload needs to have settled.
        await form.getByLabel('Name').waitFor()
        await page.waitForFunction((v) => (document.querySelector('form.settings input[name="name"]') as HTMLInputElement | null)?.value === v, renamed)
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        assert.equal(await page.locator('html').getAttribute('data-theme'), other, `${at}: the theme stands after a reload`)
        assert.equal(await chosen(form.getByLabel('Theme')), other)
        assert.equal(await form.getByLabel('Name').inputValue(), renamed, `${at}: the name stands after a reload`)
        assert.match((await account.textContent()) ?? '', new RegExp(renamed.replace(/[()]/g, '\\$&')), `${at}: the account menu names her by it`)
        assert.deepEqual(errors, [], `${at}: the page threw nothing`)
        await context.close()
      }
    } finally {
      await browser.close()
      await stop()
      await su.end()
    }
  })
})
