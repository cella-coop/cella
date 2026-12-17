// A mandate's chain is withheld whole from a reader who is no member,
// end to end on a seeded Lanterne, through the built shell: Inès,
// employed and no member, holds Brand's print buyer role, and its
// approve-bill mandate's page is not found for her, nor any link above
// it, since the structure is the members', her own role's mandates among
// it; Camille, a member, reads the same page from the assembly's root,
// withholding nothing. Then, in every browser, light and dark, Inès opens
// it and finds it not found; `SHOTS` names where its screenshots go. Run by `cella test e2e withheld`.
// unfolded: it hands the print buyer role from Sofia to Inès around the notary, since no write of the scenario seats a role's holder
// covers: core

import { after, before, test } from 'node:test'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import pg from 'pg'
import { inBrowsers, serve, signIn } from './browser.ts'
import { Shell } from './serve.ts'

const su = new pg.Client()
const shell = new Shell(su)
const shots = process.env.SHOTS ?? '.data/shots/withheld'

const camille = 'camille@lanterne.example'
const ines = 'ines@lanterne.example'
const withheld = 'The links above are withheld from you.'
const root = 'the root, the assembly'
const id = async (grantee: string) =>
  (await su.query<{ id: string }>(`SELECT id::text FROM circle.mandate WHERE grantee = $1 AND power = 'approve-bill'`, [grantee])).rows[0].id

before(async () => {
  await su.connect()
  // The host hands Brand's print buyer role from Sofia to Inès, who is
  // no member, around the notary, as only a superuser may.
  await su.query('SET cella.unbound = on')
  await su.query(`UPDATE circle.tenure SET holder = $1 WHERE role = 'print-buyer' AND circle = 'brand'`, [ines])
  await shell.start('2026-10-24')
})

after(async () => {
  await shell.stop()
  await su.end()
})

test('Inès, who holds the print buyer role and is no member, opens neither its mandate nor a link above it, and Camille reads its chain from the root', async () => {
  const [top, mid, deep] = [await id('coordination'), await id('operations'), await id('print-buyer')]
  for (const link of [deep, mid, top]) {
    assert.equal((await shell.page(`/mandates/${link}`, ines)).status, 404, `mandate ${link} is not hers to open`)
  }

  const { status, text: theirs } = await shell.page(`/mandates/${deep}`, camille)
  assert.equal(status, 200)
  assert.ok(theirs.includes(root), 'a member reads the chain from the assembly\'s root')
  assert.ok(!theirs.includes(withheld))
})

test('in every browser, light and dark, Inès opens the print buyer\'s mandate and finds it not found', async () => {
  const deep = await id('print-buyer')
  await shell.stop()
  mkdirSync(shots, { recursive: true })
  await inBrowsers(async (engine, launch) => {
    const browser = await launch()
    const dev = await serve()
    try {
      for (const scheme of ['light', 'dark'] as const) {
        const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, colorScheme: scheme, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
        await signIn(context, dev.base, ines)
        const page = await context.newPage()
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        const opened = await page.goto(`${dev.base}/mandates/${deep}`)
        assert.equal(opened?.status(), 404, `${engine}, ${scheme}: the mandate is not hers to open`)
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        assert.ok(!((await page.textContent('body')) ?? '').includes('Chain'), `${engine}, ${scheme}: and draws no chain`)
        await page.screenshot({ path: `${shots}/withheld-${engine}-${scheme}.png`, fullPage: true })
        assert.deepEqual(errors, [], 'the page threw nothing')
        await context.close()
      }
    } finally {
      await browser.close()
      await dev.stop()
    }
  })
})
