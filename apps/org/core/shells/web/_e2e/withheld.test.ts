// A mandate's chain is withheld whole from a reader who is no member,
// end to end on a seeded Lanterne, through the built shell: coordination
// hands Brand's print buyer role from Sofia to Inès, employed and no
// member, by a motion it carries, and the role's approve-bill mandate's
// page is not found for her, nor any link above it, since the structure
// is the members', her own role's mandates among it; Camille, a member,
// reads the same page from the assembly's root, withholding nothing.
// Then, in every browser, light and dark, Inès opens it and finds it not
// found; `SHOTS` names where its screenshots go. Run by `cella test e2e withheld`.
// covers: core

import { after, before, test } from 'node:test'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import pg from 'pg'
import * as motionApi from '@cella/org-motion/api'
import { carried, close, propose } from '@cella/org-graft-membership-motion/api'
import { type Deps, single } from '@cella/org-db'
import { inBrowsers, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'
import { Shell } from './serve.ts'

// Motion's commands, each called with one item, answering its write's outcome.
const vote = single(motionApi.vote)

const su = new pg.Client()
const shell = new Shell(su)
const shots = process.env.SHOTS ?? '.data/shots/withheld'

const camille = 'camille@lanterne.example'
const ines = 'ines@lanterne.example'
const sofia = 'sofia@lanterne.example'
const withheld = 'The links above are withheld from you.'
const root = 'the root, the assembly'
const id = async (grantee: string) =>
  (await su.query<{ id: string }>(`SELECT id::text FROM circle.mandate WHERE grantee = $1 AND power = 'approve-bill'`, [grantee])).rows[0].id

const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', out.state === 'refused' ? (out.reason ?? '') : '')
  return out.value as T
}

// A connection as the app, its notary's date set to `date`.
async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  const app = new pg.Client({ user: 'cella_app' })
  await app.connect()
  return app
}

// Coordination, above Brand, hands its print buyer role from Sofia to
// Inès: everyone on the motion's roll consents, and it is closed and
// carried on its deadline.
async function handed(deadline: string) {
  let app = await on('2026-10-24')
  const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
  try {
    const actions = [
      { kind: 'unseat', args: { circle: 'brand', member: sofia, role: 'print-buyer' } },
      { kind: 'seat', args: { circle: 'brand', member: ines, role: 'print-buyer' } },
    ]
    const { motion } = settled(await propose({ circle: 'coordination', title: 'Inès buys Brand\'s print', procedure: 'consent', deadline, body: '', actions }, as(camille)))
    for (const { member } of (await su.query<{ member: string }>('SELECT member FROM motion.roll WHERE motion = $1', [motion])).rows) {
      settled(await vote({ motion, member, stance: 'consent' }, as(member)))
    }
    await app.end()
    app = await on(deadline)
    settled(await close({ motion }, as(camille)))
    assert.deepEqual(
      (await carried(motion, as(camille))).map((d) => [d.op, d.state]),
      [
        ['circle:seat:remove', 'settled'],
        ['circle:seat:add', 'settled'],
      ],
    )
  } finally {
    await app.end()
  }
}

before(async () => {
  await su.connect()
  await handed('2026-10-31')
  assert.deepEqual(
    (await su.query(`SELECT holder FROM circle.tenure WHERE role = 'print-buyer' AND circle = 'brand' AND until IS NULL`)).rows,
    [{ holder: ines }],
    'Inès alone holds the print buyer role',
  )
  await shell.start('2026-10-31')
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
