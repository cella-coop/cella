// The jump scenario, on a seeded Lanterne through the dev server: Camille
// opens Jump to (Ctrl K) the moment a page is up and types a name. The
// people the shell already knows are found at once, by name, before every
// collection's index is read, which is held back here: "sofia" finds Sofia
// Rossi, and Enter goes to her page. Something only the index holds, a
// project, says it is searching rather than that nothing matches while
// the index is read, and is found once it is. It presses Jump to only
// once the page has hydrated (`hydrated`, as every scenario does after its
// `goto`): before, the button is server-rendered markup with no listener,
// and a click opens nothing in whichever browser reaches it first. The
// mark waits on nothing the held index answers, since the shell reads the
// index lazily, so it holds in every browser. `SHOTS` names where its
// screenshots go. Run by `cella test e2e jump`.
// covers: project

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import type { Route } from 'playwright-core'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'

const shots = process.env.SHOTS ?? '.data/shots/jump'
const camille = 'camille@lanterne.example'

eachBrowser((name, launch) => {
  test(`${name}: Jump to finds a person by name at once, and an item of the index once it is read`, async () => {
    mkdirSync(shots, { recursive: true })
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, camille)
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))

      // Every collection's index held back until the scenario lets it go.
      const held: Route[] = []
      await page.route(/\/_app\/remote\/[^/]+\/index(\?|$)/, (route) => {
        held.push(route)
      })

      await page.goto(`${base}/inbox`)
      await hydrated(page)
      const menu = page.getByRole('dialog', { name: 'Jump to' })
      const field = menu.getByRole('combobox', { name: 'Jump to' })
      const results = menu.getByRole('listbox', { name: 'Results' })
      await page.getByRole('button', { name: /Jump to/ }).click()
      await field.waitFor()
      await field.fill('sofia')
      await results.getByRole('option', { name: /Sofia Rossi/ }).waitFor({ timeout: 5000 })
      await page.screenshot({ path: `${shots}/person-${name}.png` })

      await field.fill('Nuvola Énergie')
      await results.getByText('Searching…').waitFor()
      assert.equal(await results.getByRole('option').count(), 0, `${name}: nothing found before the index is read`)

      // The index read, the project is found.
      for (const route of held.splice(0)) {
        await route.continue()
      }
      await page.unroute(/\/_app\/remote\/[^/]+\/index(\?|$)/)
      await results.getByRole('option', { name: /Nuvola Énergie/ }).first().waitFor()
      await page.screenshot({ path: `${shots}/project-${name}.png` })

      await field.fill('sofia')
      await results.getByRole('option', { name: /Sofia Rossi/ }).first().waitFor()
      await field.press('Enter')
      await page.waitForURL(`${base}/people/${encodeURIComponent(camille.replace('camille', 'sofia'))}`)
      assert.deepEqual(errors, [], `${name}: the page threw nothing`)
      await context.close()
    } finally {
      await browser.close()
      await stop()
    }
  })
})
