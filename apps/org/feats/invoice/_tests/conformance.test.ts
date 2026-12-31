// Invoice's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its
// rules, compiled, token for token and in order, and each THEN its rule's
// words; and over generated states, the compiled SQL, run by Postgres,
// refuses and allows as `decide` does in TypeScript, by the same rule and
// in the same words (core db's suite); and a
// fixture log holding each of its domain events at every version replays
// through its upcaster chain into its evolve (core models' `replays`).
// Run by `cella test conformance invoice`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { disagreeing, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Evolved, type Invoiced, type Seller } from '../shared/models/index.ts'
import { guards } from '../server/drivers/pg/rules.ts'

const dir = new URL('../server/drivers/pg/', import.meta.url)
const sql = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(new URL(f, dir), 'utf8'))
  .join('\n')

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('every guard invoice registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'invoice'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

const today = day('2026-10-24')
const days = [day('2026-10-23'), today]

// States near one each command's guard lets stand.
const fitting: Invoiced = { named: 'F2026-0007', id: 'F2026-0007', issued: today, voided: null, next: 8, after: 8, series: 'F2026', before: 'F2026-0006', missing: null, today }
const absent = { id: null, issued: null, voided: null, next: null, after: null, series: null, before: null }
const near: Record<string, Parameters<typeof vary<Invoiced>>[0]> = {
  'invoice:invoice:issue': { fitting, others: { named: [null, 'F2026-0099'], issued: [days[0]], next: [7, 9] }, absent },
  'invoice:invoice:void': {
    fitting: { ...fitting, issued: days[0], next: 12, voided: today },
    others: { voided: [null, days[0]] },
    absent,
  },
  'invoice:invoice:payment': {
    fitting: { ...fitting, issued: days[0], next: 12 },
    others: { named: [null, 'F2026-0099'], voided: [days[0], today] },
    absent,
  },
}

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, on three invoices: one issued at
// v1, sent and erased, one issued at v1 and voided, and one issued at v2
// by a Quebec seller keeping its QST registration number.
const seller: Seller = { name: 'Atelier Lanterne', form: 'SCOP SARL', capital: '10000', siren: '852123456', rcs: 'Paris', vat: 'FR12852123456', seat: '12 rue des Lanternes, Paris' }
const name = { $commit: 'a1'.repeat(32) }
const address = { $commit: 'b2'.repeat(32) }
const reason = { $commit: 'c3'.repeat(32) }
const log: Written<Event>[] = [
  {
    v: 1,
    event: {
      type: 'issued',
      n: 1,
      invoice: 'F2026-0010',
      series: 'F2026',
      issued: '2026-10-24',
      due: '2026-11-23',
      bill_to: name,
      bill_address: address,
      seller,
      label: 'November retainer',
      currency: 'EUR',
      net: 20000,
      vat: 4000,
      total: 24000,
    },
  },
  { v: 1, event: { type: 'sent', n: 2, invoice: 'F2026-0010', day: '2026-10-25' } },
  { v: 1, event: { type: 'erased', n: 3, invoice: 'F2026-0010' } },
  {
    v: 1,
    event: {
      type: 'issued',
      n: 4,
      invoice: 'F2026-0011',
      series: 'F2026',
      issued: '2026-10-26',
      due: '2026-11-25',
      bill_to: name,
      bill_address: null,
      seller,
      label: 'December retainer',
      currency: 'EUR',
      net: 15000,
      vat: 3000,
      total: 18000,
    },
  },
  { v: 1, event: { type: 'voided', n: 5, invoice: 'F2026-0011', day: '2026-10-27', reason } },
  {
    v: 2,
    event: {
      type: 'issued',
      n: 6,
      invoice: 'A2026-0001',
      series: 'A2026',
      issued: '2026-10-28',
      due: '2026-11-27',
      bill_to: name,
      bill_address: address,
      seller: { ...seller, siren: null, rcs: null, vat: '000000000 RT0001', qst: '0000000000 TQ0001' },
      label: 'Website build',
      currency: 'CAD',
      net: 400000,
      vat: 59900,
      total: 459900,
    },
  },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.invoice, evolve(m.get(e.invoice) ?? null, e)), new Map<string, Evolved>())
  const invoices = replays({ versions, upcasters, fold }, log)
  assert.equal(invoices.get('F2026-0010')?.bill_to.commitment, null)
  assert.equal(invoices.get('F2026-0011')?.voided, '2026-10-27')
  assert.equal(invoices.get('A2026-0001')?.seller.qst, '0000000000 TQ0001')
  assert.equal(invoices.get('F2026-0010')?.seller.qst, undefined, 'a v1 issue keeps no QST number')
})
