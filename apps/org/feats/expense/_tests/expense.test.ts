// The expenses alone, on a database holding only the app's core and this
// feat: an expense moves only along its lifecycle, its figures never change
// once submitted, and the guards refuse a write that did not do what it
// says; and its handlers write what evolve leaves, refusing before the
// append what its lifecycle or its rules refuse, and a levy its
// jurisdiction does not stack on its VAT, a Quebec claim keeping its QST
// apart, and a category its jurisdiction's data does not offer. Run by `cella test slice expense`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { atomic, holding, lending, lent, single, type Called, type Db, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { actions, replay, type Acted, type Captured, type Updated } from '../shared/models/index.ts'
import { approve, capture, refuse, reimburse, submit, update } from '../server/handlers/expense.ts'
import { saveBody } from '../server/handlers/body.ts'
import { postgres } from '../server/drivers/pg/expenses.ts'
import { categories, offered } from '../server/drivers/pg/expense.ts'
import { logged } from '../server/drivers/pg/replay.ts'
import type { Open } from '../server/ports/index.ts'
import canada from '../shared/models/jurisdictions/ca.ts'
import france from '../shared/models/jurisdictions/fr.ts'

const db = new pg.Client()
const sofia = 'sofia@lanterne.example'

const refused = async (run: () => Promise<unknown>, says: RegExp) => {
  await db.query('BEGIN')
  try {
    await assert.rejects(run(), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, says)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
}

const guard = async (fn: string, payload: object) =>
  (await db.query<{ r: string | null }>(`SELECT expense.${fn}($1) AS r`, [payload])).rows[0].r

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
})

after(async () => {
  await db.end()
})

test('only the app\'s core and this feat are migrated', async () => {
  const { rows } = await db.query(`SELECT nspname FROM pg_namespace WHERE nspname IN ('membership', 'transaction', 'expense_membership')`)
  assert.deepEqual(rows, [])
})

test('an expense is numbered, a draft, and comes to its amount and VAT', async () => {
  const { rows } = await db.query(
    `INSERT INTO expense.expense AS e (member, day, label, category, net, vat)
     VALUES ($1, '2026-10-20', 'Train to Clairval', '6251', cella.amount(15000), cella.amount(3000))
     RETURNING e.id, e.status, expense.total(e) AS total`,
    [sofia],
  )
  assert.deepEqual(rows[0], { id: 'ex-0001', status: 'draft', total: '18000' })
})

test('an expense is owned by the circle it was spent for, the root where it names none, never by one that does not exist', async () => {
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web')`)
  const { rows } = await db.query(
    `INSERT INTO expense.expense (member, day, label, category, net, circle) VALUES
       ($1, '2026-10-21', 'Train to Clairval', '6251', cella.amount(7855), 'web'),
       ($1, '2026-10-22', 'Font licence', '651', cella.amount(9000), DEFAULT)
     RETURNING label, circle`,
    [sofia],
  )
  assert.deepEqual(rows, [{ label: 'Train to Clairval', circle: 'web' }, { label: 'Font licence', circle: 'ag' }])
  await db.query('ROLLBACK')
  await assert.rejects(
    db.query(`INSERT INTO expense.expense (member, day, label, category, net, circle) VALUES ($1, '2026-10-21', 'x', '6251', cella.amount(1), 'wbe')`, [sofia]),
    /expense_circle_fkey/,
  )
})

test('an expense moves only along its lifecycle', async () => {
  await refused(
    () => db.query(`UPDATE expense.expense SET status = 'approved', decided = '2026-10-24', decider = 'hugo@lanterne.example' WHERE id = 'ex-0001'`),
    /ex-0001 is draft, and cannot become approved/,
  )
  await db.query(`UPDATE expense.expense SET status = 'submitted', submitted = '2026-10-24' WHERE id = 'ex-0001'`)
  await refused(() => db.query(`UPDATE expense.expense SET net = cella.amount(25000) WHERE id = 'ex-0001'`), /ex-0001 was submitted: its figures never change/)
  await refused(() => db.query(`UPDATE expense.expense SET status = 'draft' WHERE id = 'ex-0001'`), /ex-0001 is submitted, and cannot become draft/)
})

test('a motion names the expense\'s whole amount, made on the verdict date', async () => {
  await db.query(`UPDATE expense.expense SET status = 'approved', decided = '2026-10-24', decider = 'hugo@lanterne.example' WHERE id = 'ex-0001'`)
  // Outside a write there is no actor, so no motion is this write's.
  assert.equal(await guard('decides', { expense: 'ex-0001', amount: 18000 }), 'ex-0001 was not approved by this write. Decide a submitted expense.')
  assert.equal(await guard('decides', { expense: 'ex-0099', amount: 1 }), 'no expense ex-0099. Name an expense the coop holds.')
  assert.equal(await guard('reimburses', { expense: 'ex-0001', amount: 18000 }), 'ex-0001 was not reimbursed by this write. Reimburse an approved expense.')
  await db.query(`UPDATE expense.expense SET status = 'reimbursed', reimbursed = '2026-10-24' WHERE id = 'ex-0001'`)
  assert.equal(await guard('reimburses', { expense: 'ex-0001', amount: 18000 }), null)
  assert.equal(await guard('reimburses', { expense: 'ex-0001', amount: 15000 }), 'ex-0001 comes to 18000 in minor units of EUR, not 15000. Name its whole amount, VAT included.')
})

// The handlers, each a write signed by a member who holds its power in
// the root: a claim and each move write the expense evolve leaves, which
// its entries replay to, row for row; a move its lifecycle does not make
// and a write its rules refuse are refused before the append, an append
// over an expense another write moved since its load is refused, and a
// command on an expense its actor cannot read is refused as one on an
// expense not there.
const scope = 'handlers.example'
const claimant = 'claimant@handlers.example'
const approver = 'approver@handlers.example'
const stranger = 'stranger@handlers.example'
// A member's reads as the server lends them: each statement in a
// transaction of its own, as the app's role reading for the member, under
// every row-level policy; their write's transaction on the test's
// connection.
const lend = lending({ connect: async () => ({ query: ((text: string, values?: unknown[]) => db.query(text, values)) as Db['query'], release: () => {} }) }, 'cella_app')
const as = (actor: string): Deps => ({ db: lent((fn) => lend(actor, fn)).db, borrow: holding(db), actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two.
const counted = (after?: () => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (id) => {
        const loaded = await port.load(id)
        await after?.()
        return loaded
      },
      append: async (...args) => {
        seen.appends++
        return port.append(...args)
      },
      edit: async (...args) => {
        seen.appends++
        return port.edit(...args)
      },
    }
  }
  return { open, seen }
}

// A command called with one item, answering its write's outcome.
const once = <I, T>(command: (items: I[], deps: Deps, open: Open) => Promise<Called<T>>, input: I, deps: Deps, open: Open) => single(command, open)(input, deps)

const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

test('the handlers sign in as members holding their powers in the root, which enables expense', async () => {
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Claimant'), ($2, 'Approver')`, [claimant, approver])
  for (const who of [claimant, approver]) {
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(who, 'laptop')).key, who])
  }
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('handlers-staff', $1, 'Staff')`, [root])
  for (const power of ['claim-expense', 'approve-expense', 'reimburse-expense']) {
    await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('handlers-staff', $1, $2, $3, '2025-01-01')`, [root, power, `m-test/${power}`])
  }
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'handlers-staff'), ($1, $3, 'handlers-staff')`, [root, claimant, approver])
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'expense')`, [root])
})

test('each handler writes the expense evolve leaves, which its entries replay to, row for row', async () => {
  const { open } = counted()
  const made = settledOf<Captured>(await once(capture, { member: claimant, day: '2026-10-20', label: 'Train to Clairval', category: '6251', net: 150_00, vat: 30_00, receipt: null }, as(claimant), open))
  assert.equal(made.amount, 180_00)
  settledOf(await once(submit, { expense: made.expense }, as(claimant), open))
  const approved = settledOf<Acted>(await once(approve, { expense: made.expense }, as(approver), open))
  assert.deepEqual(approved, { expense: made.expense, circle: made.circle, currency: made.currency, amount: 180_00, day: '2026-10-24' })
  settledOf(await once(reimburse, { expense: made.expense }, as(approver), open))
  const base = (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base
  const evolved = replay(await logged(db), base).get(made.expense)
  const { rows } = await db.query(
    `SELECT e.circle, e.id, e.member, to_char(e.day, 'YYYY-MM-DD') AS day, e.label, e.category, e.currency,
       cella.minor(e.net)::float8 AS net, cella.minor(e.vat)::float8 AS vat, e.levies, e.receipt, e.status,
       to_char(e.submitted, 'YYYY-MM-DD') AS submitted, to_char(e.decided, 'YYYY-MM-DD') AS decided, e.decider,
       to_char(e.reimbursed, 'YYYY-MM-DD') AS reimbursed
     FROM expense.expense e WHERE e.id = $1`,
    [made.expense],
  )
  assert.ok(evolved?.label.commitment, 'the entry commits to the label')
  assert.deepEqual({ ...evolved, label: 'Train to Clairval', receipt: null }, rows[0])
})

test('a draft is edited in place by its claimant, every field as the edit sets it, which its entries replay to, row for row', async () => {
  const { open } = counted()
  const made = settledOf<Captured>(await once(capture, { member: claimant, day: '2026-10-20', label: 'Taxi', category: '6251', net: 20_00, vat: null, receipt: null }, as(claimant), open))
  const edited = settledOf<Updated>(await once(update, { expense: made.expense, day: '2026-10-21', label: 'Taxi to the Nuvola workshop', category: '6256', net: 32_50, vat: 6_50, receipt: 'scan-12' }, as(claimant), open))
  assert.deepEqual(edited, { ...made, day: '2026-10-21', category: '6256', net: 32_50, vat: 6_50, amount: 39_00 })
  // Sent again, the same state: an edit is no delta, so a retry stands.
  settledOf(await once(update, { expense: made.expense, day: '2026-10-21', label: 'Taxi to the Nuvola workshop', category: '6256', net: 32_50, vat: 6_50, receipt: 'scan-12' }, as(claimant), open))
  const base = (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base
  const evolved = replay(await logged(db), base).get(made.expense)
  const { rows } = await db.query(
    `SELECT e.circle, e.id, e.member, to_char(e.day, 'YYYY-MM-DD') AS day, e.label, e.category, e.currency,
       cella.minor(e.net)::float8 AS net, cella.minor(e.vat)::float8 AS vat, e.levies, e.receipt, e.status,
       to_char(e.submitted, 'YYYY-MM-DD') AS submitted, to_char(e.decided, 'YYYY-MM-DD') AS decided, e.decider,
       to_char(e.reimbursed, 'YYYY-MM-DD') AS reimbursed
     FROM expense.expense e WHERE e.id = $1`,
    [made.expense],
  )
  assert.equal(rows[0].status, 'draft', 'an edit is no move')
  assert.ok(evolved?.label.commitment && evolved.receipt?.commitment, 'the entry commits to the label and the receipt')
  const { replaced, ...stands } = evolved
  assert.deepEqual(replaced?.map((r) => r.field), ['label', 'label', 'receipt'], 'each edit keeps the commitments it replaced, as the log does: the claim\'s label, then the first edit\'s label and receipt')
  assert.deepEqual({ ...stands, label: 'Taxi to the Nuvola workshop', receipt: 'scan-12' }, rows[0])
})

test('an edit of another member\'s draft, of a submitted claim, in another currency or of one submitted since its load is refused before the append', async () => {
  const made = settledOf<Captured>(await once(capture, { member: claimant, day: '2026-10-20', label: 'Lunch', category: '6257', net: 15_00, vat: null, receipt: null }, as(claimant), postgres))
  const edit = { expense: made.expense, day: '2026-10-20', label: 'Lunch with Nuvola', category: '6257', net: 18_00, vat: null, receipt: null }
  const { open, seen } = counted()
  assert.equal(reason(await once(update, edit, as(approver), open)), `${made.expense} is another member's expense, and a member claims, edits and submits only their own. Sign in as the member who spent it.`)
  assert.match(reason(await once(update, { ...edit, day: '2026-10-30' }, as(claimant), open)), /^an expense on 2026-10-30 is in the future\. Date it 2026-10-2[0-9] or earlier\.$/)
  assert.equal(reason(await once(update, { ...edit, currency: 'ISK' }, as(claimant), open)), `${made.expense} is in EUR, not ISK. Name the expense's own currency.`)
  assert.equal(reason(await once(update, { ...edit, expense: 'ex-9999' }, as(claimant), open)), 'no expense ex-9999. Name an expense the coop holds.')
  assert.equal(seen.appends, 0, 'no refused edit reached the append')
  const moved = counted(() => db.query(`UPDATE expense.expense SET status = 'submitted', submitted = '2026-10-24' WHERE id = $1`, [made.expense]))
  assert.equal(reason(await once(update, edit, as(claimant), moved.open)), `${made.expense} moved on since it was read`)
  assert.equal(reason(await once(update, edit, as(claimant), open)), `${made.expense} is submitted, and only a draft is edited. Edit a draft: a submitted claim's figures never change.`)
  const { rows } = await db.query<{ label: string; net: string }>('SELECT label, cella.minor(net)::text AS net FROM expense.expense WHERE id = $1', [made.expense])
  assert.deepEqual(rows[0], { label: 'Lunch', net: '1500' }, 'the submitted claim keeps what it was submitted with')
  assert.equal(seen.appends, 0)
})

test('a move its lifecycle does not make, and a write its rules refuse, are refused before the append', async () => {
  const { open, seen } = counted()
  const made = settledOf<Captured>(await once(capture, { member: claimant, day: '2026-10-21', label: 'Font licence', category: '626', net: 90_00, vat: null, receipt: null }, as(claimant), open))
  seen.appends = 0
  assert.equal(reason(await once(reimburse, { expense: made.expense }, as(approver), open)), `${made.expense} is draft, and cannot become reimbursed`)
  assert.match(reason(await once(submit, { expense: made.expense }, as(approver), open)), /^[^ ]+ is another member's expense, and a member claims, edits and submits only their own\. Sign in as the member who spent it\.$/)
  assert.match(reason(await once(capture, { member: claimant, day: '2026-10-21', label: 'x', category: '626', net: 1, vat: null, receipt: null }, as(approver), open)), /^[^ ]+ is another member's expense, and a member claims, edits and submits only their own\. Sign in as the member who spent it\.$/)
  assert.match(reason(await once(capture, { member: claimant, day: '2026-10-30', label: 'x', category: '626', net: 1, vat: null, receipt: null }, as(claimant), open)), /^an expense on 2026-10-30 is in the future\. Date it 2026-10-2[0-9] or earlier\.$/)
  settledOf(await once(submit, { expense: made.expense }, as(claimant), open))
  seen.appends = 0
  assert.equal(reason(await once(submit, { expense: made.expense }, as(claimant), open)), `${made.expense} is submitted already`)
  assert.equal(reason(await once(approve, { expense: made.expense }, as(claimant), open)), `the claimant may not decide their own expense, ${made.expense}. Ask another approver.`)
  assert.equal(reason(await once(approve, { expense: 'ex-9999' }, as(approver), open)), 'no expense ex-9999. Name an expense the coop holds.')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
})

test('a claim in Quebec keeps its QST apart from its GST, comes to both, and replays to its row; a levy its jurisdiction does not stack is refused before the append', async () => {
  const { open: base, seen } = counted()
  const quebec: Open = (tx) => ({ ...base(tx), levying: async () => 'CA-QC', categories: async () => canada.CA.categories })
  const made = settledOf<Captured>(await once(capture, { member: claimant, day: '2026-10-22', label: 'Taxi to the printer', category: '6200', net: 100_00, vat: 5_00, levies: [{ levy: 'qst', cents: 9_98 }], receipt: null }, as(claimant), quebec))
  assert.deepEqual(made.levies, [{ levy: 'qst', cents: 9_98 }])
  assert.equal(made.amount, 114_98, 'it comes to the net, the GST and the QST')
  const { rows } = await db.query(`SELECT e.levies, expense.total(e) AS total FROM expense.expense e WHERE e.id = $1`, [made.expense])
  assert.deepEqual(rows[0], { levies: [{ levy: 'qst', cents: 998 }], total: '11498' })
  const levied = await db.query(`SELECT levy, cents FROM expense.levied WHERE id = $1 ORDER BY levy`, [made.expense])
  assert.deepEqual(levied.rows, [{ levy: 'qst', cents: '998' }, { levy: 'vat', cents: '500' }])
  const evolved = replay(await logged(db), 'EUR').get(made.expense)
  assert.deepEqual(evolved?.levies, [{ levy: 'qst', cents: 998 }], 'its entry replays to its levies')
  const plain = settledOf<Captured>(await once(capture, { member: claimant, day: '2026-10-22', label: 'Pens', category: '6300', net: 4_00, vat: null, levies: [], receipt: null }, as(claimant), quebec))
  assert.equal('levies' in plain, false, 'a claim naming no levy keeps no levies member, so its entry is what it was')
  seen.appends = 0
  const wrong = await once(capture, { member: claimant, day: '2026-10-22', label: 'x', category: '6300', net: 1_00, vat: null, levies: [{ levy: 'pst', cents: 7 }], receipt: null }, as(claimant), quebec)
  assert.equal(reason(wrong), 'the jurisdiction stacks no levy pst on its VAT. Name only qst, and carry the VAT as its own amount.')
  const abroad = await once(capture, { member: claimant, day: '2026-10-22', label: 'x', category: '606', net: 1_00, vat: null, levies: [{ levy: 'qst', cents: 7 }], receipt: null }, as(claimant), base)
  assert.equal(reason(abroad), 'the jurisdiction stacks no levy qst on its VAT. Carry the tax as the VAT\'s amount.', 'a jurisdiction that stacks nothing refuses every levy')
  assert.equal(seen.appends, 0, 'no refused claim reached the append')
})

test('a claim is charged only to a category its jurisdiction\'s data offers, refused otherwise before the append, naming them; the build\'s are France\'s, which its form offers', async () => {
  const { open: base, seen } = counted()
  const quebec: Open = (tx) => ({ ...base(tx), categories: async () => canada.CA.categories })
  assert.equal(
    reason(await once(capture, { member: claimant, day: '2026-10-22', label: 'Train', category: '6251', net: 1_00, vat: null, receipt: null }, as(claimant), quebec)),
    'the jurisdiction charges no expense to 6251. Name one of its categories: 6200 Travel, 6210 Meals and entertainment, 6300 Office supplies, 6400 Telephone, internet and postage, 6410 Software and subscriptions.',
  )
  assert.match(
    reason(await once(capture, { member: claimant, day: '2026-10-22', label: 'Taxi', category: '6200', net: 1_00, vat: null, receipt: null }, as(claimant), base)),
    /^the jurisdiction charges no expense to 6200\. Name one of its categories: 6251 Travel, 6256 Missions, /,
  )
  assert.equal(seen.appends, 0, 'no refused claim reached the append')
  assert.deepEqual(await categories(db), france.FR.categories, 'the build\'s data, read from its SQL')
  assert.deepEqual((await offered(db)).categories, france.FR.categories)
})

test('an append over an expense another write moved since its load is refused', async () => {
  const made = settledOf<Captured>(await once(capture, { member: claimant, day: '2026-10-22', label: 'Stamps', category: '626', net: 12_00, vat: null, receipt: null }, as(claimant), postgres))
  const { open } = counted(() => db.query(`UPDATE expense.expense SET status = 'submitted', submitted = '2026-10-24' WHERE id = $1`, [made.expense]))
  assert.equal(reason(await once(submit, { expense: made.expense }, as(claimant), open)), `${made.expense} moved on since it was read`)
  assert.equal(await statusOf(made.expense), 'submitted', 'the other write stands')
})

test('a command on an expense its actor cannot read is refused as one on an expense not there, in the same words, before it writes anything', async () => {
  const { open, seen } = counted()
  const made = settledOf<Captured>(await once(capture, { member: claimant, day: '2026-10-22', label: 'Bus fare', category: '6251', net: 3_00, vat: null, receipt: null }, as(claimant), open))
  settledOf(await once(submit, { expense: made.expense }, as(claimant), open))
  seen.appends = 0
  const before = await entries()
  assert.equal(reason(await once(approve, { expense: made.expense }, as(stranger), open)), `no expense ${made.expense}. Name an expense the coop holds.`)
  assert.equal(reason(await once(approve, { expense: 'ex-9999' }, as(stranger), open)), 'no expense ex-9999. Name an expense the coop holds.', 'the same words as an expense not there')
  assert.equal(reason(await once(refuse, { expense: made.expense }, as(stranger), open)), `no expense ${made.expense}. Name an expense the coop holds.`)
  assert.equal(reason(await once(reimburse, { expense: made.expense }, as(stranger), open)), `no expense ${made.expense}. Name an expense the coop holds.`)
  const saved = await saveBody([{ expense: made.expense, snapshot: new Uint8Array(), base: '', contributors: [stranger] }], as(stranger), open)
  assert.deepEqual(saved.refused, [{ item: 0, reason: `no expense ${made.expense}`, fix: 'Name an expense the coop holds.' }])
  assert.equal(seen.appends, 0, 'no refused write reached the append')
  assert.equal(await entries(), before, 'nothing is logged')
  assert.equal(await statusOf(made.expense), 'submitted')
  settledOf(await once(approve, { expense: made.expense }, as(approver), open))
})

// A call of several items is one entry, signed once (architecture/record-changes.md,
// "Plural calls"): each item its rules let stand applies where the call is
// not atomic, none where it is, and its refusals are named by place with
// their reasons and fixes.
const entries = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n)
const statusOf = async (id: string) => (await db.query<{ status: string }>('SELECT status FROM expense.expense WHERE id = $1', [id])).rows[0]?.status
const claim = (label: string, day = '2026-10-23') => ({ member: claimant, day, label, category: '626', net: 5_00, vat: null, receipt: null })

test('a capture of several is one entry, applying each claim its rules let stand and naming each refused by place, with its reason and fix', async () => {
  const before = await entries()
  const out = await capture([claim('Envelopes'), claim('Tomorrow', '2026-10-30'), claim('Tape')], as(claimant), postgres)
  assert.equal(out.applied.length, 2, JSON.stringify(out.refused))
  assert.deepEqual(out.refused, [{ item: 1, reason: 'an expense on 2026-10-30 is in the future', fix: out.refused[0]?.fix }])
  assert.ok(out.refused[0].fix, 'a rule\'s refusal says what would fix it')
  assert.equal(await entries(), before + 1, 'the call is one entry')
  const { rows } = await db.query<{ form: { $call: unknown[] } }>('SELECT form FROM cella.log WHERE n = $1', [out.entry])
  assert.equal(rows[0].form.$call.length, 3, 'the entry holds every item in its place')
  assert.deepEqual(rows[0].form.$call[1], { $refused: { reason: 'an expense on 2026-10-30 is in the future', fix: out.refused[0].fix } })
  const evolved = replay(await logged(db), (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base)
  for (const made of out.applied) {
    assert.equal(evolved.get(made.expense)?.status, 'draft', `${made.expense} replays from the call's entry`)
    assert.equal(await statusOf(made.expense), 'draft')
  }
})

test('a second move of one expense in a call, loaded before the first moved it, is refused as an append over a moved expense, and the first stands', async () => {
  const { applied: [made] } = await capture([claim('Paper')], as(claimant), postgres)
  const out = await submit([{ expense: made.expense }, { expense: made.expense }], as(claimant), postgres)
  assert.equal(out.applied.length, 1)
  assert.deepEqual(out.refused, [{ item: 1, reason: `${made.expense} moved on since it was read`, fix: null }])
  assert.equal(await statusOf(made.expense), 'submitted')
})

test('an atomic call with any item refused applies none, refuses every item by its place, and is no entry; a refusal the caller asks item by item applies the rest', async () => {
  const { applied } = await capture([claim('Pens'), claim('Ink')], as(claimant), postgres)
  const ids = applied.map((a) => a.expense)
  assert.equal((await submit(ids.map((expense) => ({ expense })), as(claimant), postgres)).applied.length, 2)
  const before = await entries()
  const whole = await approve([{ expense: ids[0] }, { expense: 'ex-9999' }], as(approver), postgres)
  assert.deepEqual(whole, {
    applied: [],
    refused: [
      { item: 0, reason: 'the call is atomic and item 1 was refused', fix: 'Fix item 1, or call without it.' },
      { item: 1, reason: 'no expense ex-9999', fix: 'Name an expense the coop holds.' },
    ],
    entry: null,
  }, 'the item rolled back with the call is refused by the call\'s reason, the one that rolled it back by its own')
  assert.equal(await entries(), before, 'nothing applied, so nothing is logged')
  assert.equal(await statusOf(ids[0]), 'submitted', 'the item its rules let stand was rolled back with the call')
  const none = await refuse([{ expense: ids[0] }, { expense: 'ex-9999' }], as(approver), postgres)
  assert.equal(none.entry, null, 'a refusal is whole where its caller does not ask')
  assert.deepEqual(none.refused.map((r) => r.item), [0, 1], 'every item refused, by its place')
  const alone = await refuse([{ expense: ids[0] }, { expense: 'ex-9999' }], as(approver), postgres, { atomic: false })
  assert.deepEqual(alone.applied.map((a) => a.expense), [ids[0]])
  assert.deepEqual(alone.refused, [{ item: 1, reason: 'no expense ex-9999', fix: 'Name an expense the coop holds.' }])
  assert.equal(await entries(), before + 1)
  assert.equal(await statusOf(ids[0]), 'refused')
  assert.equal(await statusOf(ids[1]), 'submitted')
})

test('a command declares whether a call is atomic, and only one leaving it to its caller takes the caller\'s word', () => {
  assert.equal(atomic(actions['expense:expense:capture']), false)
  assert.equal(atomic(actions['expense:expense:update']), false)
  assert.equal(atomic(actions['expense:expense:approve']), true)
  assert.equal(atomic(actions['expense:expense:refuse']), true)
  assert.equal(atomic(actions['expense:expense:refuse'], false), false)
  assert.throws(() => atomic(actions['expense:expense:approve'], false), /declares atomic true, not its caller's choice/)
})
