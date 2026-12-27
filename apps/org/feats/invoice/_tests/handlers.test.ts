// Invoice's handlers on a database holding the app's core and this feat,
// each a write signed by a member who holds its power in the root: an
// issue, a send, a payment and a void write the invoice evolve leaves,
// which their entries replay to, row for row; a send of a voided invoice
// appends nothing, a write of no invoice, a second void and a payment of
// a voided invoice are refused before the append, a payment in another currency than its invoice's is
// refused, an append over an invoice another write sent since its load is
// refused, and a command on an invoice its actor cannot read is refused as
// one on an invoice not there. An issue of several is one entry, each
// invoice numbered in its place; a void of several stands or falls whole.
// An issue naming a destination, under data naming the `given` service,
// taxes the lines it names at the rate given there, keeps the rate read
// and replays to it; one under data naming no service, or naming a line
// the invoice lacks, or whose service read its rate for a day other than
// the verdict date, is refused before anything is written. A line typed
// at 8,875 % issues at it, and one sending only hundredths prices as
// before. A send naming a Peppol receiver, through the `given` test
// access point, delivers the invoice in UBL only once its write has
// committed, once however often it is sent, its entry keeping the
// delivery it asked and `deliver`'s, a write of its own naming it, the
// receipt, both replaying and folding delivering nothing; a dry run, a
// send refused by its power, one over an invoice moved since its load and
// one rolled back deliver nothing; an access point failing leaves the
// invoice sent and its delivery pending, and sending it again delivers
// it once, with its receipt, the first receipt of a key kept; a receipt
// is the access point's word, never a caller's, refused where it holds
// none, and no form records one; one naming
// no participant, one no build's access point serves, a receiver taking
// no such invoice and a voided invoice are refused, delivering nothing;
// and a Norwegian
// seller's invoice travels under EHF, judged by Norway's rule on its VAT
// number, and a UK seller's to an NHS trust under BIS Billing 3.0, from
// its VAT number to the trust's GLN, each checked. Run by `cella test
// slice invoice`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { atomic, base, country, DRY, holding, lending, lent, single, type Called, type Db, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { actions, message, participant, peppolDocument, peppolProcess, replay, standard, toUbl, Unsendable, type Issue, type Issued, type Paid, type Sent, type Standard, type Voided } from '../shared/models/index.ts'
import { issue } from '../server/handlers/issue.ts'
import { send } from '../server/handlers/send.ts'
import { deliver } from '../server/handlers/deliver.ts'
import { payment } from '../server/handlers/payment.ts'
import { annul } from '../server/handlers/void.ts'
import { saveBody } from '../server/handlers/body.ts'
import { postgres } from '../server/drivers/pg/invoices.ts'
import { logged } from '../server/drivers/pg/replay.ts'
import { given as rated } from '../server/drivers/given/rates.ts'
import { given } from '../server/drivers/given/delivery.ts'
import { printed } from '../server/drivers/pg/invoice.ts'
import type { AccessPoint, Open } from '../server/ports/index.ts'

const db = new pg.Client()
// Reads the log as another connection does, which sees only what has
// committed.
const watcher = new pg.Client()
const scope = 'handlers.example'
const clerk = 'clerk@handlers.example'
const stranger = 'stranger@handlers.example'
// A person with a device and no role, who holds no power to send.
const powerless = 'idle@handlers.example'
// A member's reads as the server lends them: each statement in a
// transaction of its own, as the app's role reading for the member, under
// every row-level policy; their write's transaction on the test's
// connection.
const lend = lending({ connect: async () => ({ query: ((text: string, values?: unknown[]) => db.query(text, values)) as Db['query'], release: () => {} }) }, 'cella_app')
const as = (actor: string): Deps => ({ db: lent((fn) => lend(actor, fn)).db, borrow: holding(db), actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const issuing: Issue = {
  series: 'H-2026', bill_to: 'Les Halles Paysannes', bill_address: '12 rue des Halles\nMontreuil', label: 'Posters',
  lines: [{ description: 'Posters', quantity: '2.5', unit_price: 1200, vat_rate: 2000 }],
}

// The pg driver, each append it makes counted, and `after` run after each
// load of an invoice, as another write landing between the two.
const counted = (after?: (invoice: string) => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (id) => {
        const loaded = await port.load(id)
        await after?.(id)
        return loaded
      },
      append: async (...args) => {
        seen.appends++
        return port.append(...args)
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

before(async () => {
  await db.connect()
  await watcher.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // The coop holds no particulars here, so `invoice.identified`, which
  // its own slice test holds, would refuse every issue.
  await db.query(`DELETE FROM cella.guard WHERE fn = 'invoice.identified(jsonb)'::regprocedure`)
  for (const [person, name] of [[clerk, 'Clerk'], [powerless, 'Idle']]) {
    await db.query(`INSERT INTO person.person (address, name) VALUES ($1, $2)`, [person, name])
    await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(person, 'laptop')).key, person])
  }
  const root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('handlers-clerk', $1, 'Clerk')`, [root])
  for (const power of ['issue-invoice', 'record-receipt']) {
    await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('handlers-clerk', $1, $2, $3, '2025-01-01')`, [root, power, `m-test/${power}`])
  }
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'handlers-clerk')`, [root, clerk])
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'invoice')`, [root])
  await db.query(`INSERT INTO invoice.series (name, next) VALUES ('H-2026', 1)`)
})

after(async () => {
  await db.end()
  await watcher.end()
})

test('each handler writes the invoice evolve leaves, which its entries replay to, row for row', async () => {
  const { open, seen } = counted()
  const first = settledOf<Issued>(await once(issue, issuing, as(clerk), open))
  // 2.5 × 12 €, and 20 % VAT on it.
  assert.deepEqual(first, { invoice: 'H-2026-0001', issued: '2026-10-24', currency: 'EUR', net: 3000, vat: 600, total: 3600, circle: 'ag' })
  const sent = settledOf<Sent>(await once(send, { invoice: first.invoice }, as(clerk), open))
  assert.deepEqual(sent, { invoice: first.invoice, sent: '2026-10-24', circle: 'ag' })
  seen.appends = 0
  assert.equal(settledOf<Sent>(await once(send, { invoice: first.invoice }, as(clerk), open)).sent, '2026-10-24', 'sending twice keeps the first day')
  const paid = settledOf<Paid>(await once(payment, { invoice: first.invoice, at: '2026-10-24', amount: 3600, reference: 'VIR-H1' }, as(clerk), open))
  assert.equal(paid.merged, false)
  const second = settledOf<Issued>(await once(issue, issuing, as(clerk), open))
  assert.equal(second.invoice, 'H-2026-0002')
  const voided = settledOf<Voided>(await once(annul, { invoice: second.invoice, reason: 'Wrong rate' }, as(clerk), open))
  assert.deepEqual(voided, { invoice: second.invoice, voided: '2026-10-24', circle: 'ag' })
  seen.appends = 0
  assert.equal(settledOf<Sent>(await once(send, { invoice: second.invoice }, as(clerk), open)).sent, null, 'a voided invoice is not sent')
  assert.equal(seen.appends, 0, 'a send that changes nothing appends nothing')

  const state = replay(await logged(db), base)
  const { rows } = await db.query(
    `SELECT i.id, i.series, i.number, to_char(i.issued, 'YYYY-MM-DD') AS issued, to_char(i.due, 'YYYY-MM-DD') AS due, i.seller, i.label,
       i.currency, cella.minor(i.net)::float8 AS net, cella.minor(i.vat)::float8 AS vat, cella.minor(i.total)::float8 AS total,
       to_char(i.sent, 'YYYY-MM-DD') AS sent, to_char(i.voided, 'YYYY-MM-DD') AS voided
     FROM invoice.invoice i ORDER BY i.id`,
  )
  assert.equal(rows.length, 2)
  for (const row of rows) {
    const { bill_to, bill_address, reason: why, ...evolved } = state.get(row.id)!
    assert.deepEqual(evolved, row)
    assert.ok(bill_to.commitment && bill_address?.commitment, 'the name and address billed stand as their commitments')
    assert.equal(why === null, row.voided === null)
  }
  assert.equal(rows[0].due, '2026-11-23', 'due thirty days after issue')
  const lines = await db.query(`SELECT n, quantity::text AS quantity, vat_rate::text AS vat_rate, cella.minor(amount)::float8 AS amount FROM invoice.line WHERE invoice = $1`, [first.invoice])
  assert.deepEqual(lines.rows, [{ n: 1, quantity: '2.500', vat_rate: '20.000', amount: 3000 }])
  const kept = await db.query<{ bill_to: string; reason: string | null }>('SELECT bill_to, reason FROM invoice.invoice ORDER BY id')
  assert.deepEqual(kept.rows, [{ bill_to: 'Les Halles Paysannes', reason: null }, { bill_to: 'Les Halles Paysannes', reason: 'Wrong rate' }])
})

test('a write of no invoice, a second void and a payment of a voided invoice are refused before the append', async () => {
  const { open, seen } = counted()
  const made = settledOf<Issued>(await once(issue, issuing, as(clerk), open))
  settledOf(await once(annul, { invoice: made.invoice, reason: 'Wrong client' }, as(clerk), open))
  seen.appends = 0
  assert.equal(reason(await once(annul, { invoice: made.invoice, reason: 'Again' }, as(clerk), open)), `${made.invoice} was voided on 2026-10-24`)
  assert.equal(
    reason(await once(payment, { invoice: made.invoice, at: '2026-10-24', amount: 100, reference: 'VIR-VOIDED' }, as(clerk), open)),
    `${made.invoice} was voided on 2026-10-24, so it takes no payment. Record it against the invoice reissued in its place, or refund it.`,
  )
  assert.equal(reason(await once(send, { invoice: 'H-2026-9999' }, as(clerk), open)), 'no invoice H-2026-9999. Name an invoice the coop holds.')
  assert.equal(reason(await once(annul, { invoice: 'H-2026-9999', reason: 'None' }, as(clerk), open)), 'no invoice H-2026-9999. Name an invoice the coop holds.')
  assert.equal(reason(await once(payment, { invoice: 'H-2026-9999', at: '2026-10-24', amount: 100, reference: 'VIR-NONE' }, as(clerk), open)), 'no invoice H-2026-9999. Name an invoice the coop holds.')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
})

test('a payment naming another currency than its invoice\'s is refused, and one naming its own records', async () => {
  const { open } = counted()
  const made = settledOf<Issued>(await once(issue, issuing, as(clerk), open))
  const other = 'CHF'
  assert.equal(
    reason(await once(payment, { invoice: made.invoice, at: '2026-10-24', amount: 100, currency: other, reference: 'VIR-OTHER' }, as(clerk), open)),
    `${made.invoice} is owed in ${base}, and this payment is in ${other}. record it in ${base}`,
  )
  const paid = settledOf<Paid>(await once(payment, { invoice: made.invoice, at: '2026-10-24', amount: 100, currency: base, reference: 'VIR-OWN' }, as(clerk), open))
  assert.equal(paid.merged, false)
})

test('an append over an invoice another write sent since its load is refused', async () => {
  const made = settledOf<Issued>(await once(issue, issuing, as(clerk), postgres))
  const other = settledOf<Issued>(await once(issue, issuing, as(clerk), postgres))
  const { open } = counted((id) => db.query(`UPDATE invoice.invoice SET sent = '2026-10-24' WHERE id = $1 AND sent IS NULL`, [id]))
  assert.equal(reason(await once(send, { invoice: made.invoice }, as(clerk), open)), `${made.invoice} moved on since it was read`)
  assert.equal(reason(await once(annul, { invoice: other.invoice, reason: 'Late' }, as(clerk), open)), `${other.invoice} moved on since it was read`)
  const { rows } = await db.query<{ sent: string | null; voided: string | null }>(`SELECT to_char(sent, 'YYYY-MM-DD') AS sent, voided FROM invoice.invoice WHERE id = ANY($1) ORDER BY id`, [[made.invoice, other.invoice]])
  assert.deepEqual(rows, [{ sent: '2026-10-24', voided: null }, { sent: '2026-10-24', voided: null }], 'the other write stands')
})

test('a command on an invoice its actor cannot read is refused as one on an invoice not there, in the same words, before it writes anything', async () => {
  const { open, seen } = counted()
  const made = settledOf<Issued>(await once(issue, issuing, as(clerk), open))
  seen.appends = 0
  const before = await entries()
  assert.equal(reason(await once(send, { invoice: made.invoice }, as(stranger), open)), `no invoice ${made.invoice}. Name an invoice the coop holds.`)
  assert.equal(reason(await once(send, { invoice: 'H-2026-9999' }, as(stranger), open)), 'no invoice H-2026-9999. Name an invoice the coop holds.', 'the same words as an invoice not there')
  assert.equal(reason(await once(annul, { invoice: made.invoice, reason: 'Hidden' }, as(stranger), open)), `no invoice ${made.invoice}. Name an invoice the coop holds.`)
  assert.equal(reason(await once(payment, { invoice: made.invoice, at: '2026-10-24', amount: 100, reference: 'VIR-HIDDEN' }, as(stranger), open)), `no invoice ${made.invoice}. Name an invoice the coop holds.`)
  const saved = await saveBody([{ invoice: made.invoice, snapshot: new Uint8Array(), base: '', contributors: [stranger] }], as(stranger), open)
  assert.deepEqual(saved.refused, [{ item: 0, reason: `no invoice ${made.invoice}`, fix: 'Name an invoice the coop holds.' }])
  assert.equal(seen.appends, 0, 'no refused write reached the append')
  assert.equal(await entries(), before, 'nothing is logged')
  settledOf(await once(send, { invoice: made.invoice }, as(clerk), open))
})

// A call of several items is one entry, signed once (architecture/record-changes.md,
// "Plural calls"): an issue of several stands item by item, a void of
// several whole, and its refusals are named by place with their reasons
// and fixes.
const entries = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM cella.log')).rows[0].n)
const nextOf = async () => (await db.query<{ next: number }>(`SELECT next FROM invoice.series WHERE name = 'H-2026'`)).rows[0].next

test('an issue of several is one entry, each invoice numbered in its place, a refused one spending no number', async () => {
  const before = await entries()
  const next = await nextOf()
  const out = await issue([issuing, { ...issuing, series: 'H-NONE' }, issuing], as(clerk), postgres)
  const number = (n: number) => `H-2026-${String(n).padStart(4, '0')}`
  assert.deepEqual(out.applied.map((a) => a.invoice), [number(next), number(next + 1)], 'the refused item spent no number, so the series keeps no gap')
  assert.deepEqual(out.refused, [{ item: 1, reason: 'no series H-NONE', fix: null }])
  assert.equal(await entries(), before + 1, 'the call is one entry')
  assert.equal(await nextOf(), next + 2)
  const { rows } = await db.query<{ form: { $call: unknown[] } }>('SELECT form FROM cella.log WHERE n = $1', [out.entry])
  assert.equal(rows[0].form.$call.length, 3, 'the entry holds every item in its place')
  const evolved = replay(await logged(db), base)
  for (const made of out.applied) {
    assert.equal(evolved.get(made.invoice)?.number, Number(made.invoice.slice(-4)), `${made.invoice} replays from the call's entry`)
  }
})

test('a void of several with any item refused applies none, refuses every item by its place, and is no entry', async () => {
  const { applied: [made] } = await issue([issuing], as(clerk), postgres)
  const before = await entries()
  const whole = await annul([{ invoice: made.invoice, reason: 'Wrong client' }, { invoice: 'H-2026-9999', reason: 'None' }], as(clerk), postgres)
  assert.deepEqual(whole, {
    applied: [],
    refused: [
      { item: 0, reason: 'the call is atomic and item 1 was refused', fix: 'Fix item 1, or call without it.' },
      { item: 1, reason: 'no invoice H-2026-9999', fix: 'Name an invoice the coop holds.' },
    ],
    entry: null,
  }, 'the item rolled back with the call is refused by the call\'s reason, the one that rolled it back by its own')
  assert.equal(await entries(), before, 'nothing applied, so nothing is logged')
  const voided = async () => (await db.query<{ voided: string | null }>('SELECT voided FROM invoice.invoice WHERE id = $1', [made.invoice])).rows[0].voided
  assert.equal(await voided(), null, 'the item that could stand was rolled back with the call')
  assert.equal((await annul([{ invoice: made.invoice, reason: 'Wrong client' }], as(clerk), postgres)).applied.length, 1)
  assert.notEqual(await voided(), null)
})

test('a command declares whether a call is atomic, and a caller asking otherwise is refused before it signs', async () => {
  assert.equal(atomic(actions['invoice:invoice:issue']), false)
  assert.equal(atomic(actions['invoice:invoice:send']), false)
  assert.equal(atomic(actions['invoice:invoice:payment']), false)
  assert.equal(atomic(actions['invoice:invoice:void']), true)
  assert.equal(atomic(actions['invoice:body:save']), true)
  await assert.rejects(annul([{ invoice: 'H-2026-9999', reason: 'None' }], as(clerk), postgres, { atomic: false }), /declares atomic true, not its caller's choice/)
  await assert.rejects(issue([issuing], as(clerk), postgres, { atomic: true }), /declares atomic false, not its caller's choice/)
})

test('an issue naming a destination taxes the lines it names at the rate given there, keeps it, and replays to it', async () => {
  const rates = { given: rated({ '94607': { rate: '9.375', jurisdiction: 'OAKLAND', code: '01060D100000' } }) }
  const sold: Issue = {
    ...issuing,
    lines: [
      { description: 'Posters', quantity: '2.5', unit_price: 1200, vat_rate: 0 },
      { description: 'Design', quantity: '1', unit_price: 1000, vat_rate: 0 },
    ],
    destination: { street: '1418 Linden Street', city: 'Oakland', zip: '94607', taxed: [1] },
  }
  const refusedOf = (out: Called<Issued>) => out.refused.map((r) => `${r.reason}. ${r.fix}`)
  const served = async (service: string | null) =>
    db.query(`UPDATE cella.jurisdiction_data SET data = jsonb_set(data, '{rates}', $1::jsonb) WHERE slice = 'invoice'`, [JSON.stringify(service)])
  const head = async () => (await db.query<{ n: string }>('SELECT count(*) AS n FROM invoice.invoice')).rows[0].n

  const held = await head()
  assert.deepEqual(refusedOf(await issue([sold], as(clerk), postgres, {}, rates)), [
    'the coop\'s jurisdiction reads no sale\'s tax at its destination. Leave the destination out and type each line\'s rate.',
  ])
  await served('given')
  try {
    assert.deepEqual(refusedOf(await issue([sold], as(clerk), postgres, {}, {})), [
      'this build serves no rate service given. Leave the destination out and type each line\'s rate.',
    ])
    assert.deepEqual(refusedOf(await issue([{ ...sold, destination: { ...sold.destination!, taxed: [3] } }], as(clerk), postgres, {}, rates)), [
      'no line 3 on this invoice, which has 2. Name the lines its sales tax falls on by their number, from 1.',
    ])
    assert.deepEqual(refusedOf(await issue([{ ...sold, destination: { ...sold.destination!, zip: '93721' } }], as(clerk), postgres, {}, rates)), [
      'given gives no rate at this address. Check the street, city and ZIP code.',
    ])
    // A service reading for its own day, as California's does, off the
    // scope's fixed clock.
    const behind = { given: { rate: async () => ({ service: 'given', rate: '9.375', jurisdiction: 'OAKLAND', code: '01060D100000', day: '2026-10-23' }) } }
    assert.deepEqual(refusedOf(await issue([sold], as(clerk), postgres, {}, behind)), [
      'the rate service read its rate for 2026-10-23, and the invoice issues on 2026-10-24. Issue it on the day the service reads, or leave the destination out and type each line\'s rate.',
    ])
    assert.equal(await head(), held, 'a refused issue writes nothing')

    const { applied: [made] } = await issue([sold], as(clerk), postgres, {}, rates)
    // 2.5 × 12 $ at 9.375 % is 2.8125, rounded to 2.81; the design untaxed.
    assert.deepEqual({ net: made.net, vat: made.vat, total: made.total }, { net: 4000, vat: 281, total: 4281 })
    const lines = await db.query(`SELECT n, invoice.percent(vat_rate)::text AS rate FROM invoice.line WHERE invoice = $1 ORDER BY n`, [made.invoice])
    assert.deepEqual(lines.rows, [{ n: 1, rate: '9.375' }, { n: 2, rate: '0.00' }])
    const rated = { service: 'given', jurisdiction: 'OAKLAND', code: '01060D100000', rate: '9.375', day: '2026-10-24' }
    const kept = await db.query(`SELECT service, jurisdiction, code, invoice.percent(rate)::text AS rate, to_char(day, 'YYYY-MM-DD') AS day FROM invoice.rated WHERE invoice = $1`, [made.invoice])
    assert.deepEqual(kept.rows, [rated])
    const entry = (await logged(db)).find((e) => e.op === 'invoice:invoice:issue' && e.payload.invoice === made.invoice)!
    assert.deepEqual(entry.payload.rated, rated, 'the entry carries the rate read, so its fold never asks the service')
    assert.ok(!JSON.stringify(entry.payload).includes('Linden'), 'the destination is not logged')
    const state = replay(await logged(db), base).get(made.invoice)!
    assert.deepEqual([state.net, state.vat, state.total], [4000, 281, 4281])
  } finally {
    await served(null)
  }
})

test('a line typed at 8,875 % issues at it, sent in thousandths, and a line sending only hundredths prices as before', async () => {
  const { applied: [made], refused } = await issue([{
    ...issuing,
    lines: [
      { description: 'Signs', quantity: '1', unit_price: 8000, vat_thousandths: 8875 },
      { description: 'Posters', quantity: '2.5', unit_price: 1200, vat_rate: 2000 },
    ],
  }], as(clerk), postgres)
  assert.deepEqual(refused, [])
  // 80 $ at 8.875 % is 7.10; 30 $ at 20 % is 6.
  assert.deepEqual({ net: made.net, vat: made.vat, total: made.total }, { net: 11000, vat: 1310, total: 12310 })
  const lines = await db.query(`SELECT n, invoice.percent(vat_rate)::text AS rate FROM invoice.line WHERE invoice = $1 ORDER BY n`, [made.invoice])
  assert.deepEqual(lines.rows, [{ n: 1, rate: '8.875' }, { n: 2, rate: '20.00' }])
  const entry = (await logged(db)).find((e) => e.op === 'invoice:invoice:issue' && e.payload.invoice === made.invoice)!
  assert.deepEqual((entry.payload.priced as { vat_rate: string }[]).map((l) => l.vat_rate), ['8.875', '20.00'])
  const state = replay(await logged(db), base).get(made.invoice)!
  assert.deepEqual([state.net, state.vat, state.total], [11000, 1310, 12310])
})

// The suites' test access point and the receiver it is handed, which
// takes BIS Billing 3.0 invoices.
const to = '0009:98765432100012'
const receipt = '2026-10-24T09:30:00Z'
const network = () => given({ sender: '0009:12345678900015', receivers: { [to]: [{ document: peppolDocument, process: peppolProcess }] }, at: receipt })
const refusedOf = (out: Called<Sent>) => out.refused.map((r) => `${r.reason}. ${r.fix}`)
const deliveries = async (invoice: string) =>
  (await db.query<{ key: string; access: string; receiver: string; profile: string; at: string | null }>(
    `SELECT key, access, receiver, profile, to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS at FROM invoice.delivery WHERE invoice = $1`,
    [invoice],
  )).rows
const sentOn = async (invoice: string) => (await db.query<{ sent: string | null }>(`SELECT to_char(sent, 'YYYY-MM-DD') AS sent FROM invoice.invoice WHERE id = $1`, [invoice])).rows[0].sent

// The access point `point`, each message it is asked to deliver read
// against the log as another connection reads it, which sees only what
// has committed: the last entry then, its number and op.
const watched = (point: ReturnType<typeof given>) => {
  const seen: { n: number; op: string }[] = []
  const access: AccessPoint = {
    ...point,
    deliver: async (m) => {
      const { rows } = await watcher.query<{ n: string; op: string }>('SELECT n, op FROM cella.log ORDER BY n DESC LIMIT 1')
      seen.push({ n: Number(rows[0].n), op: rows[0].op })
      return point.deliver(m)
    },
  }
  return { access, seen }
}

// The delivery rows of `invoice` folded again from the log's entries
// naming it, in a transaction rolled back after: each entry of a send and
// of a receipt applied by its fold to no row of its delivery, then the
// rows the folds left.
const refolded = async (invoice: string) => {
  await db.query('BEGIN')
  try {
    await db.query('ALTER TABLE invoice.delivery DISABLE TRIGGER delivered_once')
    await db.query('DELETE FROM invoice.delivery WHERE invoice = $1', [invoice])
    for (const e of (await logged(db)).filter((e) => e.payload.invoice === invoice)) {
      const fn = { 'invoice:invoice:send': 'fold_send', 'invoice:invoice:deliver': 'fold_deliver' }[e.op as string]
      if (fn) {
        await db.query(`SELECT invoice.${fn}($1)`, [{ ...e, cause: null }])
      }
    }
    return await deliveries(invoice)
  } finally {
    await db.query('ROLLBACK')
  }
}

test('a send naming a Peppol receiver is refused where it cannot deliver, delivering nothing and marking nothing sent', async () => {
  const point = network()
  const made = settledOf<Issued>(await once(issue, issuing, as(clerk), postgres))

  assert.deepEqual(refusedOf(await send([{ invoice: made.invoice, peppol: to }], as(clerk), postgres)), [
    'this build delivers over no Peppol access point. Send it without a Peppol address, and deliver its UBL another way.',
  ])
  assert.deepEqual(refusedOf(await send([{ invoice: made.invoice, peppol: 'Les Halles' }], as(clerk), postgres, {}, point)), [
    'Les Halles is no Peppol participant, which is a four-digit scheme, a colon and an id, as 0192:987654321. Correct it, or send it without a Peppol address.',
  ])
  assert.deepEqual(refusedOf(await send([{ invoice: made.invoice, peppol: '0192:12345' }], as(clerk), postgres, {}, point)), [
    '0192:12345 names no Norwegian organisation number, which is nine digits. Correct it, or send it without a Peppol address.',
  ])
  assert.deepEqual(refusedOf(await send([{ invoice: made.invoice, peppol: '0192:987654321' }], as(clerk), postgres, {}, point)), [
    '0192:987654321 receives no Peppol BIS Billing 3.0 invoice. Check the receiver\'s Peppol address, or send it another way.',
  ])
  const voided = settledOf<Issued>(await once(issue, issuing, as(clerk), postgres))
  settledOf(await once(annul, { invoice: voided.invoice, reason: 'Wrong client' }, as(clerk), postgres))
  assert.deepEqual(refusedOf(await send([{ invoice: voided.invoice, peppol: to }], as(clerk), postgres, {}, point)), [
    `${voided.invoice} was voided on 2026-10-24, and is not delivered. Deliver the invoice reissued in its place.`,
  ])
  assert.deepEqual(point.tried, [], 'a refused send asks the access point nothing')
  assert.equal(await sentOn(made.invoice), null, 'and marks nothing sent')
  assert.deepEqual(await deliveries(made.invoice), [], 'and asks no delivery')
})

test('a send naming a Peppol receiver is delivered in UBL only once its write committed, once however often it is sent, its receipt a write of its own, and its entries replay delivering nothing', async () => {
  const point = network()
  const { access, seen } = watched(point)
  const made = settledOf<Issued>(await once(issue, issuing, as(clerk), postgres))
  const key = `${made.invoice} to ${to}`
  const delivering = { access: 'given', to, profile: 'bis', key }

  const first = await send([{ invoice: made.invoice, peppol: to }], as(clerk), postgres, {}, access)
  assert.deepEqual(first.applied, [{ invoice: made.invoice, sent: '2026-10-24', circle: 'ag', delivering, delivered: receipt }])
  assert.deepEqual(seen, [{ n: first.entry, op: 'invoice:invoice:send' }], 'delivered once the send\'s entry had committed, and before its receipt was written')
  const [m] = point.delivered
  assert.equal(m.payload, toUbl(standard((await printed(db, [made.invoice]))[0]), country, { seller: participant('0009:12345678900015'), buyer: participant(to) }), 'the invoice in UBL, both parties\' endpoints in it')

  const log = await logged(db)
  const sent = log.find((e) => e.n === first.entry)!
  assert.deepEqual(sent.payload, { invoice: made.invoice, sent: '2026-10-24', circle: 'ag', delivering }, 'the send\'s entry keeps the delivery it asked, and no receipt')
  const receipts = log.filter((e) => e.op === 'invoice:invoice:deliver' && e.payload.key === key)
  assert.deepEqual(receipts.map((e) => e.payload), [{ invoice: made.invoice, key, at: receipt, circle: 'ag', $cause: first.entry }], 'the receipt is a write of its own, naming the send\'s entry it follows')
  assert.deepEqual(await deliveries(made.invoice), [{ key, access: 'given', receiver: to, profile: 'bis', at: receipt }])

  const again = await send([{ invoice: made.invoice, peppol: to }], as(clerk), postgres, {}, access)
  assert.deepEqual(again.applied, [{ invoice: made.invoice, sent: '2026-10-24', circle: 'ag', delivered: receipt }], 'sent again, it answers its receipt')
  assert.deepEqual(point.tried, [key], 'and one that has its receipt is not delivered again')
  assert.equal(point.delivered.length, 1)
  assert.equal((await logged(db)).filter((e) => e.op === 'invoice:invoice:deliver' && e.payload.key === key).length, 1, 'and records no receipt again')

  assert.equal(replay(await logged(db), base).get(made.invoice)!.sent, '2026-10-24', 'its entries replay to the invoice sent')
  assert.deepEqual(await refolded(made.invoice), await deliveries(made.invoice), 'and fold to its delivery, row for row')
  assert.deepEqual(point.tried, [key], 'delivering nothing')
})

test('a dry run, a send refused by its power, one over an invoice moved since its load and one whose transaction rolls back each deliver nothing', async () => {
  const point = network()
  const made = settledOf<Issued>(await once(issue, issuing, as(clerk), postgres))

  const dry: Deps = { ...as(clerk), sign: () => Promise.reject(new Error('a dry run signs nothing')), dry: { device: (await fixture(clerk, 'laptop')).key } }
  const rehearsed = await send([{ invoice: made.invoice, peppol: to }], dry, postgres, {}, point)
  assert.equal(rehearsed.entry, DRY)
  assert.equal(rehearsed.applied[0].delivering?.key, `${made.invoice} to ${to}`, 'a dry run judges the delivery it would ask')

  // One who reads every invoice, as the test's connection does, and holds
  // no power to send it.
  const idle: Deps = { db, borrow: holding(db), actor: powerless, sign: signer(scope, powerless, fixture(powerless, 'laptop')) }
  const refused = await send([{ invoice: made.invoice, peppol: to }], idle, postgres, {}, point)
  assert.equal(refused.entry, null)
  assert.match(refused.refused[0].reason, /issue-invoice/)

  const { open } = counted((id) => db.query(`UPDATE invoice.invoice SET sent = '2026-10-23' WHERE id = $1 AND sent IS NULL`, [id]))
  const other = settledOf<Issued>(await once(issue, issuing, as(clerk), postgres))
  assert.deepEqual((await send([{ invoice: other.invoice, peppol: to }], as(clerk), open, {}, point)).refused.map((r) => r.reason), [`${other.invoice} moved on since it was read`])

  const dropped: Deps = {
    ...as(clerk),
    borrow: async (fn) => {
      await db.query('BEGIN')
      try {
        await fn(db)
      } finally {
        await db.query('ROLLBACK')
      }
      throw new Error('the connection dropped before its commit')
    },
  }
  await assert.rejects(send([{ invoice: made.invoice, peppol: to }], dropped, postgres, {}, point), /dropped before its commit/)

  assert.deepEqual(point.tried, [], 'the access point was asked nothing')
  assert.equal(await sentOn(made.invoice), null, 'and the invoice is not sent')
  assert.deepEqual(await deliveries(made.invoice), [], 'nor its delivery asked')
  assert.deepEqual(await deliveries(other.invoice), [])
})

test('an access point failing leaves the invoice sent and its delivery pending, and sending it again delivers it once, with its receipt', async () => {
  const point = network()
  const made = settledOf<Issued>(await once(issue, issuing, as(clerk), postgres))
  const key = `${made.invoice} to ${to}`
  const delivering = { access: 'given', to, profile: 'bis', key }

  point.down = 'the receiver\'s access point did not answer'
  const failed = await send([{ invoice: made.invoice, peppol: to }], as(clerk), postgres, {}, point)
  assert.deepEqual(failed.applied, [{ invoice: made.invoice, sent: '2026-10-24', circle: 'ag', delivering, pending: 'the receiver\'s access point did not answer' }], 'the send stands, answering the failure\'s words')
  assert.notEqual(failed.entry, null)
  assert.equal(await sentOn(made.invoice), '2026-10-24')
  assert.deepEqual(await deliveries(made.invoice), [{ key, access: 'given', receiver: to, profile: 'bis', at: null }], 'its delivery pending')
  assert.equal(point.delivered.length, 0)

  point.down = null
  const again = await send([{ invoice: made.invoice, peppol: to }], as(clerk), postgres, {}, point)
  assert.deepEqual(again.applied, [{ invoice: made.invoice, sent: '2026-10-24', circle: 'ag', delivering, delivered: receipt }])
  assert.equal(point.delivered.length, 1, 'delivered once, by its key')
  assert.deepEqual(await deliveries(made.invoice), [{ key, access: 'given', receiver: to, profile: 'bis', at: receipt }], 'with its receipt')
  const receipts = (await logged(db)).filter((e) => e.op === 'invoice:invoice:deliver' && e.payload.key === key)
  assert.deepEqual(receipts.map((e) => e.payload.$cause), [again.entry], 'recorded after the send that delivered it')

  await send([{ invoice: made.invoice, peppol: to }], as(clerk), postgres, {}, point)
  assert.deepEqual(point.tried, [key, key], 'and not asked again once it has its receipt')
  assert.deepEqual(await refolded(made.invoice), await deliveries(made.invoice), 'its entries fold to its delivery, row for row')
})

test('a receipt is the access point\'s word, recorded once and the first kept, and one no access point holds, of a delivery no send asked or asked of another is refused', async () => {
  const point = network()
  const made = settledOf<Issued>(await once(issue, issuing, as(clerk), postgres))
  const key = `${made.invoice} to ${to}`
  point.down = 'unreachable'
  assert.equal((await send([{ invoice: made.invoice, peppol: to }], as(clerk), postgres, {}, point)).applied[0].pending, 'unreachable')
  point.down = null
  const refusals = async (access: AccessPoint | null, k = key) => (await deliver([{ invoice: made.invoice, key: k }], as(clerk), postgres, {}, access)).refused.map((r) => `${r.reason}. ${r.fix}`)
  assert.deepEqual(await refusals(point), [`the access point given holds no receipt of ${key}. Send the invoice again, which delivers it.`], 'no receipt without the access point\'s word')
  assert.deepEqual(await refusals(null), ['this build delivers over no Peppol access point. Send the invoice without a Peppol address, and deliver its UBL another way.'])
  assert.deepEqual(await refusals(given({ sender: '0009:1', receivers: {}, at: receipt }, 'other')), [`${key} was asked of the access point given, and this build delivers over other. Record its receipt where the access point it was asked of is bound.`])
  assert.deepEqual(await refusals(point, `${made.invoice} to 0009:1`), [`no delivery ${made.invoice} to 0009:1 of ${made.invoice}. Name a delivery a send of the invoice asked.`])
  assert.deepEqual(await refusals({ ...point, receipt: async () => ({ at: 'soon' }) }), ['the access point given answers soon, no instant. Check the access point, then send the invoice again.'])
  assert.deepEqual(await deliveries(made.invoice), [{ key, access: 'given', receiver: to, profile: 'bis', at: null }], 'still pending')
  assert.equal((await send([{ invoice: made.invoice, peppol: to }], as(clerk), postgres, {}, point)).applied[0].delivered, receipt, 'sending again delivers it, with the access point\'s receipt')
  const later = { ...point, receipt: async () => ({ at: '2026-10-25T10:00:00Z' }) }
  const again = await deliver([{ invoice: made.invoice, key }], as(clerk), postgres, {}, later)
  assert.deepEqual(again.applied, [{ invoice: made.invoice, key, at: receipt, circle: 'ag' }], 'the first receipt is kept')
  assert.deepEqual(await refolded(made.invoice), await deliveries(made.invoice), 'its entries fold to its delivery, row for row')
})

test('no form records a receipt: the slice mounts no deliver action', async () => {
  const { slice } = await import('../server/api/slice.ts')
  assert.equal(slice.collections?.invoices?.actions?.deliver, undefined)
})

test('a Norwegian seller\'s invoice travels under EHF, and one whose VAT number breaks Norway\'s rules is refused', () => {
  const sold: Standard = {
    id: 'F-2026-0001', series: 'F-2026', issued: '2026-10-24', due: '2026-11-23', currency: 'NOK', bill_to: 'Fjord Bakeri', bill_address: 'Storgata 1\n0155 Oslo', label: 'Bread',
    lines: [{ description: 'Bread', quantity: '1', unit_price: 10000, amount: 10000, vat_rate: '15' }],
    taxed: [{ rate: '15', base: 10000, tax: 1500 }], net: 10000, vat: 1500, total: 11500,
    seller: { name: 'Bakeri SA', vat: 'NO987654321MVA', siren: null, seat: 'Storgata 2, Oslo' },
  }
  const from = participant('0192:987654321')
  const to = participant('0192:912345678')
  assert.equal(message(sold, from, to, 'FR').profile, 'ehf')
  assert.equal(message({ ...sold, seller: { ...sold.seller, vat: null } }, from, to, 'NO').profile, 'ehf', 'by the coop\'s country where it carries no VAT number')
  assert.equal(message({ ...sold, seller: { ...sold.seller, vat: 'FR00123456789' } }, from, to, 'NO').profile, 'bis')
  assert.throws(() => message({ ...sold, seller: { ...sold.seller, vat: 'NO987654321' } }, from, to, 'FR'), (e) => e instanceof Unsendable && /NO987654321 is not NO, nine digits and MVA/.test(e.message))
})

test('a UK seller\'s invoice to an NHS trust travels under BIS Billing 3.0, from its VAT number to the trust\'s GLN; a GLN or a UK VAT number that is no such number is refused', () => {
  const sold: Standard = {
    id: 'K-2026-0001', series: 'K-2026', issued: '2026-11-02', due: '2026-12-02', currency: 'GBP', bill_to: 'Avon Valley NHS Trust', bill_address: '1 Hospital Road\nBristol BS1 1AA', label: 'Tableware for the staff canteen',
    lines: [{ description: 'Mugs', quantity: '100', unit_price: 800, amount: 80000, vat_rate: '20' }],
    taxed: [{ rate: '20', base: 80000, tax: 16000 }], net: 80000, vat: 16000, total: 96000,
    seller: { name: 'Kiln Co-operative Limited', vat: 'GB100000089', siren: null, seat: '2 Clay Lane, Bristol' },
  }
  const from = participant('9932:GB100000089')
  const to = participant('0088:5012345000015')
  const m = message(sold, from, to, 'GB')
  assert.deepEqual([m.profile, m.key, m.document], ['bis', 'K-2026-0001 to 0088:5012345000015', peppolDocument])
  assert.ok(m.payload.includes('<cbc:EndpointID schemeID="9932">GB100000089</cbc:EndpointID>'), m.payload)
  assert.ok(m.payload.includes('<cbc:EndpointID schemeID="0088">5012345000015</cbc:EndpointID>'), m.payload)
  assert.deepEqual(participant('9932:GB123456789012'), { scheme: '9932', id: 'GB123456789012' }, 'a branch trader\'s twelve digits')
  assert.deepEqual(participant('9932:GBHA599'), { scheme: '9932', id: 'GBHA599' }, 'a health authority\'s')
  assert.throws(() => participant('0088:5012345000017'), (e) => e instanceof Unsendable && /0088:5012345000017 names no Global Location Number, which is thirteen digits, the last its GS1 check digit/.test(e.message))
  assert.throws(() => participant('0088:501234500001'), /names no Global Location Number/)
  assert.throws(() => participant('9932:123456789'), (e) => e instanceof Unsendable && /9932:123456789 names no UK VAT number, which is GB and nine or twelve digits/.test(e.message))
  assert.throws(() => participant('9932:GB1234567890'), /names no UK VAT number/)
})
