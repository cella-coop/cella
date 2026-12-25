// The founding, end to end on a fresh scope beside the seeded Lanterne: a
// database migrated and empty, as a new coop's is, founded as a SCOP SARL
// in France by three founders, as the log's first entry, from its terms,
// each slice writing its own part. A founding with no procedure for its
// root, one naming no founding motion, one whose action takes a default
// it does not read as and one whose motion a founder gave no stance on
// are refused first, on the database it then founds, each saying which
// and leaving the log empty; the founding settles, its founders seated in
// the assembly with a vote, one clause the founders edited adopted as
// they worded it and taking no default, and every other default of the
// form taken; a founder's next write passes the guards its policies set;
// a second founding is refused; and the assembly, which installed nothing
// at its founding, installs the finance category by motion, then retires
// returns by motion. The log, an install and a retire among its entries,
// folds into a fresh database holding the installs the live write left,
// row for row, though a refused founding's grant moved the rights'
// sequence before it. Run by `cella test e2e founding`.
// tier: smoke

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import * as personApi from '@cella/org-person/api'
import * as motionApi from '@cella/org-motion/api'
import { fixture, signer } from '@cella/org-sign'
import { close, foundScope, propose, type Founding } from '@cella/org-graft-membership-motion/api'
import { done, single, type Deps } from '@cella/org-db'
import { reacting } from '../src/lib/server/slices.ts'
import { cella } from './cluster.ts'
import { folded, tables, unfold } from './fold.ts'
import { reader } from './lanterne.ts'

// Person's commands, each called with one item, answering its write's outcome.
const profile = single(personApi.profile)

// Motion's commands, each called with one item, answering its write's outcome.
const vote = single(motionApi.vote)

const name = `${process.env.PGDATABASE ?? 'cella'}_founding`
const scope = { address: 'atelier.example', name: 'Atelier', legal_name: 'Atelier SCOP SARL', legal_form: 'scop-sarl-fr', timezone: 'Europe/Paris' }
const founders = [
  { address: 'ines@atelier.example', name: 'Inès Laurent', label: 'laptop' },
  { address: 'theo@atelier.example', name: 'Théo Garnier', label: 'laptop' },
  { address: 'mina@atelier.example', name: 'Mina Haddad', label: 'phone' },
]
const ines = founders[0]
const day = '2026-10-01'

// The founding, called with one item, answering its write's outcome.
const found = single(foundScope)

// The seed's founding of a fresh scope, from terms built from the form's
// defaults, which writes no row itself.
type Terms = Founding & {
  founders: { address: string }[]
  root: { circle: string }
  decides: { stances: { member: string }[] }
}
const tools = new URL('../../../../../../tools/seed/', import.meta.url).href
const seeded = (await import(`${tools}founding.mjs`)) as {
  founding: (db: pg.Client, of: Record<string, unknown>) => Promise<Terms>
  found: (db: pg.Client, terms: Terms, at: Record<string, unknown>) => Promise<{ outcome: { state: string; entry?: number; reason?: string } }>
}
const terms = (keep?: (d: { kind: string }) => boolean) => seeded.founding(su, { scope, founders, day, from: 'atelier', ...(keep ? { keep } : {}) })
const seed = (t: Terms, db = su) => seeded.found(db, t, { scope, founders, day })

// The terms with the founding motion's action taking `takes` worded as
// the founders edited it, a sentence of their own added: still naming the
// default, as `keeps`, or taking none, as a clause they edited does.
const edit = ' The founders review it each year.'
type Action = { kind: string; args: Record<string, string | number | null> }
const actions = (t: Terms) => (t.decides as unknown as { actions: Action[] }).actions
const reword = (t: Terms, takes: string, keeps: boolean): Terms =>
  ({
    ...t,
    decides: {
      ...t.decides,
      actions: actions(t).map((a) => {
        if (a.args.takes !== takes) {
          return a
        }
        const args = Object.fromEntries(Object.entries(a.args).filter(([k]) => keeps || k !== 'takes'))
        return { ...a, args: { ...args, wording: `${a.args.wording}${edit}` } }
      }),
    },
  }) as Terms

let su: pg.Client
let app: pg.Client
const one = async <R>(sql: string, values: unknown[] = [], db = su) => (await db.query(sql, values)).rows[0] as R
const head = async (db = su) => Number((await one<{ n: string }>('SELECT n FROM cella.head', [], db)).n)
const people = async (db = su) => Number((await one<{ n: string }>('SELECT count(*) AS n FROM person.person', [], db)).n)
const as = (db: pg.Client, f = ines): Deps => ({ db: reader(db, f.address), actor: f.address, sign: signer(scope.address, f.address, fixture(f.address, f.label)) })

before(async () => {
  cella(['db', 'reset', '--db', name])
  su = new pg.Client({ database: name })
  await su.connect()
})

after(async () => {
  await app?.end()
  await su.end()
  const drop = new pg.Client()
  await drop.connect()
  await drop.query(`DROP DATABASE IF EXISTS ${drop.escapeIdentifier(name)} WITH (FORCE)`)
  await drop.end()
})

test('a founding with no procedure for its root is refused, and leaves the log empty', async () => {
  assert.equal(await head(), 0)
  const { outcome } = await seed(await terms((d) => d.kind !== 'procedure'))
  assert.equal(outcome.state, 'refused')
  assert.match(outcome.reason ?? '', /the root, ag, decides by consent, which none of the founding's policies makes/)
  assert.equal(await head(), 0)
  assert.equal(await people(), 0)
})

const mina = founders[2]

// Each a founding's terms changed in one place. Its terms seat every
// founder in the root, so none founds a founder seated nowhere, which
// `founds` refuses of a founding carrying state, as membership-motion's
// conformance test holds. The last is refused by `founds` once every
// part has run, its policies' rights given and their sequence moved past
// them, which the founding after it folds past by the ids its entry
// carries.
for (const [what, change, reason] of [
  ['naming no founding motion', (t: Terms) => ({ ...t, motion: '' }), /the founding names no founding motion/],
  [
    'one of whose actions takes a default it does not read as',
    (t: Terms) => reword(t, 'scop-sarl-fr:majority', true),
    /action 2 of m-2026-001 takes scop-sarl-fr:majority, and does not read as it: a policy takes scop-sarl-fr:majority worded as it reads/,
  ],
  [
    'whose motion a founder gave no stance on',
    (t: Terms) => ({ ...t, decides: { ...t.decides, stances: t.decides.stances.filter((v) => v.member !== mina.address) } }),
    /1 of the 3 founders gave no stance on motion m-2026-001. Have each founder decide it before it closes./,
  ],
] as const) {
  test(`a founding ${what} is refused, saying so, and leaves the log empty`, async () => {
    const { outcome } = await seed(change(await terms()) as Terms)
    assert.equal(outcome.state, 'refused')
    assert.match(outcome.reason ?? '', reason)
    assert.doesNotMatch(outcome.reason ?? '', /@atelier\.example/)
    assert.equal(await head(), 0)
    assert.equal(await people(), 0)
  })
}

test('a fresh scope is founded as a SCOP SARL in France by three founders, as the log\'s first entry', async () => {
  const t = reword(await terms(), 'scop-sarl-fr:work-share', false)
  const { outcome } = await seed(t)
  assert.equal(outcome.state, 'settled', outcome.reason)
  assert.equal(outcome.entry, 1)
  const first = await one<{ op: string; actor: string; form: string; motion: string }>(
    `SELECT op, actor, cella.opened(1) ->> 'form' AS form, cella.opened(1) ->> 'motion' AS motion FROM cella.log WHERE n = 1`,
  )
  assert.deepEqual(first, { op: 'membership-motion:scope:found', actor: ines.address, form: 'scop-sarl-fr', motion: 'm-2026-001' })
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)

  // Each founder sits in the assembly with a vote, as an active member
  // with a device, and gave the founding motion a stance.
  for (const f of founders) {
    const sat = await one<{ sits: boolean; devices: string }>(
      `SELECT circle_person.sits_in($1, 'ag', cella.verdict_date()) AS sits,
              (SELECT count(*) FROM person.device d WHERE d.address = $1 AND d.revoked IS NULL) AS devices`,
      [f.address],
    )
    assert.deepEqual(sat, { sits: true, devices: '1' }, f.address)
  }
  const founded = await su.query<{ member: string; seated: boolean; decided: boolean }>(
    `SELECT member, seated, decided FROM membership_motion.founders('m-2026-001') ORDER BY member`,
  )
  assert.equal(founded.rows.length, 3)
  for (const f of founded.rows) {
    assert.deepEqual({ seated: f.seated, decided: f.decided }, { seated: true, decided: true }, f.member)
  }
  // The root decides by consent, a policy of its founding motion makes it;
  // the work share the founders edited reads as they worded it and takes
  // no default; and every other default of the form is taken.
  const root = await one<{ procedure: string; policy: string }>(
    `SELECT c.procedure, p.policy FROM circle.circle c JOIN motion.procedure p ON p.id = c.procedure WHERE c.assembly`,
  )
  assert.deepEqual(root, { procedure: 'consent', policy: 'm-2026-001/1' })
  const n = actions(t).findIndex((a) => String(a.args.wording).endsWith(edit)) + 1
  const share = await one<{ takes: string | null; legal: string; action: string }>(
    `SELECT p.takes, w.legal, a.args ->> 'wording' AS action FROM policy.policy p JOIN policy.wording w ON w.policy = p.id
     JOIN motion.action a ON a.motion = p.motion AND a.n = p.n WHERE p.id = $1`,
    [`m-2026-001/${n}`],
  )
  assert.equal(share.takes, null)
  assert.ok(share.legal.endsWith(edit), share.legal)
  assert.equal(share.legal, share.action)
  const standing = await su.query<{ standing: string; n: string }>(
    `SELECT standing, count(*) AS n FROM policy.standing('ag', cella.verdict_date()) GROUP BY standing ORDER BY standing`,
  )
  const defaults = Number((await one<{ n: string }>(`SELECT count(*) AS n FROM policy.default WHERE form = 'scop-sarl-fr'`)).n)
  assert.deepEqual(standing.rows, [{ standing: 'not taken', n: '1' }, { standing: 'taken', n: String(defaults - 1) }])
})

test('a founder\'s next write passes the guards the founding\'s policies set', async () => {
  app = new pg.Client({ user: 'cella_app', database: name })
  await app.connect()
  const kept = await profile({ person: ines.address, email: 'ines@laurent.example' }, as(app))
  assert.equal(kept.state, 'settled', (kept as { reason?: string }).reason)
  assert.equal(await head(), 2)
  // Keeping another's profile is no one's right.
  const other = await profile({ person: founders[1].address, email: 'theo@forged.example' }, as(app))
  assert.equal(other.state, 'refused')
})

test('a second founding is refused', async () => {
  const again = await found({ form: 'scop-sarl-fr', motion: 'm-2026-001', from: 'again', load: async () => ({}) }, as(su))
  assert.equal(again.state, 'refused')
  assert.match((again as { reason: string }).reason, /an org is founded once, as its log's first entry; the log holds 2 already/)
  assert.equal(await head(), 2)
})

// The app's connection with the clock on `date`, as the host's would be
// that day.
async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(name)} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app', database: name })
  await app.connect()
}
const reading = (f = ines): Deps => ({ ...as(app, f), db: reader(app, f.address) })
const installed = async () => (await su.query<{ feat: string }>('SELECT feat FROM circle.installed_feat ORDER BY feat')).rows.map((r) => r.feat)

test('the assembly, which installed nothing at its founding, installs the finance category by motion', async () => {
  assert.deepEqual(await installed(), [])
  await on('2026-10-02')
  const proposed = await propose(
    { circle: 'ag', title: 'Install the books', deadline: '2026-10-16', body: '', actions: [{ kind: 'install-feat', args: { feats: 'finance' } }] },
    reading(),
  )
  assert.equal(proposed.state, 'settled', (proposed as { reason?: string }).reason)
  const { motion } = (proposed as { value: { motion: string } }).value
  for (const f of founders) {
    const voted = await vote({ motion, member: f.address, stance: 'consent' }, reading(f))
    assert.equal(voted.state, 'settled', (voted as { reason?: string }).reason)
  }
  await on('2026-10-16')
  // The close carries its install, `install` citing the motion, which the
  // founders read by the form's default `read`, every seat its own circle's.
  const closed = await close({ motion }, reacting(reading()))
  assert.equal(closed.state, 'settled', (closed as { reason?: string }).reason)
  const then = done('motion:motion:close', closed).then
  assert.deepEqual(then.map((d) => `${d.op} ${d.state}`), ['circle:circle:install settled'])
  assert.deepEqual(await installed(), ['account', 'bill', 'returns', 'transaction'])
  const entry = await one<{ p: { names: string; feats: string[]; was: string[] } }>(
    `SELECT cella.opened(n) AS p FROM cella.log WHERE op = 'circle:circle:install'`,
  )
  assert.deepEqual([entry.p.names, entry.p.feats, entry.p.was], ['finance', ['account', 'bill', 'returns', 'transaction'], []])
})

test('the assembly retires returns by motion, kept with the day it retired', async () => {
  const proposed = await propose(
    { circle: 'ag', title: 'Retire the returns', deadline: '2026-10-30', body: '', actions: [{ kind: 'retire-feat', args: { feats: 'returns' } }] },
    reading(),
  )
  assert.equal(proposed.state, 'settled', (proposed as { reason?: string }).reason)
  const { motion } = (proposed as { value: { motion: string } }).value
  for (const f of founders) {
    const voted = await vote({ motion, member: f.address, stance: 'consent' }, reading(f))
    assert.equal(voted.state, 'settled', (voted as { reason?: string }).reason)
  }
  await on('2026-10-30')
  const closed = await close({ motion }, reacting(reading()))
  assert.equal(closed.state, 'settled', (closed as { reason?: string }).reason)
  assert.deepEqual(done('motion:motion:close', closed).then.map((d) => `${d.op} ${d.state}`), ['circle:circle:retire settled'])
  assert.deepEqual(
    (await su.query<{ feat: string; retired: string }>(`SELECT feat, retired::text FROM circle.installed_feat WHERE retired IS NOT NULL`)).rows,
    [{ feat: 'returns', retired: '2026-10-30' }],
  )
})

test('the founding, the profile, the install and the retire after it fold into a fresh database that matches it, every table of every slice', async () => {
  try {
    assert.match(folded(name), /matches .* row for row/)
    const [source, fold] = [await tables(name), await tables(`${name}_fold`)]
    for (const t of ['circle.circle', 'circle.installed_feat', 'motion.vote', 'person.device', 'person.person', 'policy.policy']) {
      assert.ok(source[t], `${t} holds the founding's rows`)
    }
    assert.deepEqual(fold, source)
  } finally {
    await unfold(name)
  }
})
