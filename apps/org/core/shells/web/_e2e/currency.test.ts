// A document in another currency than the base, through the built shell,
// on a seeded Lanterne: an invoice moved to Icelandic krónur, ISK, a
// currency of no minor digits, shows every amount its page draws in
// them, its lines, their totals and its payments with Paid and Owed,
// and none in euros; another invoice, in the base, still reads in
// euros; what its contact owes and its project invoiced are summed per
// currency, exactly its krónur apart from exactly the euros of their
// other invoices, never one figure of both;
// a distribution moved to krónur rules off its split and a statement
// its part in them, and shows pay in the euros it was paid in;
// each is set back to euros after, so the log folds to it. Run by
// `cella test`, which builds the shell first, on a fresh database.
// covers: invoice contact-invoice invoice-project returns payslip-returns

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { Shell } from './serve.ts'

const su = new pg.Client()
const shell = new Shell(su)

const julien = 'julien@lanterne.example'

before(async () => {
  await su.connect()
  await shell.start('2026-10-24')
})

after(async () => {
  await shell.stop()
  await su.end()
})

// The amounts a page draws in `code`, as the kit writes them: digits
// spaced by thousands, then the code.
const drawn = (html: string, code: string) => html.match(new RegExp(`\\d[\\d\\s\\u00a0\\u202f]*[\\s\\u00a0\\u202f]${code}\\b`, 'g')) ?? []

test('an invoice in ISK draws its lines, totals and payments in ISK, and none in euros', async () => {
  // An invoice with payments, billed to a contact and charged to a
  // project that each have another invoice in the base, so its contact's
  // standing and its project's invoicing each hold a euro figure beside
  // its krónur.
  const { rows } = await su.query<{ id: string; lines: number; payments: number; contact: string; project: string }>(
    `SELECT i.id, b.contact, c.project,
            (SELECT count(*) FROM invoice.line l WHERE l.invoice = i.id)::int AS lines,
            (SELECT count(*) FROM invoice.payment p WHERE p.invoice = i.id)::int AS payments
     FROM invoice.invoice i
     JOIN contact_invoice.billing b ON b.invoice = i.id
     JOIN invoice_project.charge c ON c.invoice = i.id
     WHERE i.voided IS NULL AND i.currency = cella.base()
       AND EXISTS (SELECT FROM invoice.payment p WHERE p.invoice = i.id)
       AND EXISTS (SELECT FROM contact_invoice.billing x WHERE x.contact = b.contact AND x.invoice <> i.id)
       AND EXISTS (SELECT FROM invoice_project.charge x JOIN invoice.invoice y ON y.id = x.invoice WHERE x.project = c.project AND x.invoice <> i.id AND y.voided IS NULL)
     ORDER BY i.id LIMIT 1`,
  )
  assert.equal(rows.length, 1, 'Lanterne holds an invoice with payments whose contact and project have another invoice')
  const [isk] = rows
  const other = await su.query<{ id: string }>(
    `SELECT i.id FROM invoice.invoice i WHERE i.id <> $1 AND EXISTS (SELECT FROM invoice.payment p WHERE p.invoice = i.id) ORDER BY i.id LIMIT 1`,
    [isk.id],
  )
  assert.equal(other.rows.length, 1, 'Lanterne holds another invoice with payments')
  const [eur] = other.rows
  // What each currency's figures must be, read off the rows before the
  // move: the krónur are this invoice's alone, the euros every other's.
  const figure = async (sql: string, values: unknown[]) => String((await su.query<{ n: string }>(sql, values)).rows[0].n)
  const invoiced = {
    EUR: await figure(
      `SELECT coalesce(sum(cella.minor(i.net)) FILTER (WHERE i.voided IS NULL), 0) AS n FROM invoice_project.charge c JOIN invoice.invoice i ON i.id = c.invoice WHERE c.project = $1 AND i.id <> $2`,
      [isk.project, isk.id],
    ),
    ISK: await figure(`SELECT cella.minor(net) AS n FROM invoice.invoice WHERE id = $1`, [isk.id]),
  }
  const owes = (only: boolean) =>
    figure(
      `SELECT coalesce(sum(s.owed), 0) AS n FROM contact_invoice.billing b JOIN invoice.standing s ON s.id = b.invoice WHERE b.contact = $1 AND (b.invoice = $2) = $3`,
      [isk.contact, isk.id, only],
    )
  const owed = { EUR: await owes(false), ISK: await owes(true) }
  assert.notEqual(invoiced.EUR, '0', `${isk.project} invoiced euros on another invoice`)
  // As a document written in krónur would hold it: its rows are the
  // fixture's, its currency set beside them, past its triggers and its
  // log, and set back after, so the scenario's log still folds to it.
  const currency = async (code: string) => {
    await su.query(`SET session_replication_role = replica`)
    await su.query(`UPDATE invoice.invoice SET currency = $2 WHERE id = $1`, [isk.id, code])
    await su.query(`RESET session_replication_role`)
  }
  await currency('ISK')
  try {
    await drawnIn(isk, eur)
    // Its contact's standing and its project's invoicing, one row per
    // currency, each exactly its own invoices' figure: the krónur apart,
    // never summed with the euros.
    const project = await su.query(`SELECT currency, net::text AS net FROM invoice_project.invoiced WHERE project = $1 ORDER BY currency`, [isk.project])
    assert.deepEqual(project.rows, [
      { currency: 'EUR', net: invoiced.EUR },
      { currency: 'ISK', net: invoiced.ISK },
    ], `${isk.project} invoiced per currency`)
    const contact = await su.query(`SELECT currency, owed::text AS owed FROM contact_invoice.standing WHERE contact = $1 ORDER BY currency`, [isk.contact])
    assert.deepEqual(contact.rows, [
      { currency: 'EUR', owed: owed.EUR },
      { currency: 'ISK', owed: owed.ISK },
    ], `${isk.contact} owes per currency`)
  } finally {
    await currency('EUR')
  }
})

async function drawnIn(isk: { id: string; lines: number; payments: number }, eur: { id: string }) {
  const page = (await shell.page(`/invoices/${isk.id}`, julien)).text
  // Each line's price and amount, the net, the total, each payment, Paid
  // and Owed, and the Lines panel's total: in ISK.
  const least = isk.lines * 2 + 2 + isk.payments + 2
  assert.ok(drawn(page, 'ISK').length >= least, `${isk.id} draws ${drawn(page, 'ISK').length} amounts in ISK, at least ${least}`)
  assert.doesNotMatch(page, /\d[\d\s  ,]*[\s  ]€/, `${isk.id} draws no amount in euros`)

  const base = (await shell.page(`/invoices/${eur.id}`, julien)).text
  assert.match(base, /\d[\d\s  ,]*[\s  ]€/, `${eur.id}, in the base, still reads in euros`)
  assert.equal(drawn(base, 'ISK').length, 0)
}

test('a split in ISK rules off its surplus and a statement its part in ISK, and pay in the currency it was paid in', async () => {
  // A distribution of Lanterne's, moved to krónur as one in them would
  // hold it, and a worker's part of it by pay, paid in euros, as its
  // approval would make it: its rows set beside the fixture's, past
  // their triggers and the log, and taken back after, so the scenario's
  // log still folds to it.
  const { rows } = await su.query<{ distribution: string; shares: number }>(
    `SELECT d.id AS distribution, (SELECT count(*) FROM returns.share x WHERE x.distribution = d.id)::int AS shares
     FROM returns.distribution d WHERE NOT EXISTS (SELECT FROM returns.part p WHERE p.distribution = d.id) ORDER BY d.id LIMIT 1`,
  )
  assert.equal(rows.length, 1, 'Lanterne holds a distribution with no parts yet')
  const s = { ...rows[0], id: `${rows[0].distribution}:${julien}`, lines: 1 }
  const currency = async (code: string) => {
    await su.query(`SET session_replication_role = replica`)
    await su.query(`UPDATE returns.distribution SET currency = $2 WHERE id = $1`, [s.distribution, code])
    if (code === 'ISK') {
      await su.query(`INSERT INTO returns.part (distribution, worker, basis, quantity, paid_in, amount) VALUES ($1, $2, 'salary', 3600000, 'EUR', cella.amount(250000))`, [
        s.distribution,
        julien,
      ])
    } else {
      await su.query(`DELETE FROM returns.part WHERE distribution = $1 AND worker = $2`, [s.distribution, julien])
    }
    await su.query(`RESET session_replication_role`)
  }
  await currency('ISK')
  try {
    // The Split panel: each share, the surplus it is of and the surplus
    // ruled off under them, in ISK.
    const split = (await shell.page(`/distributions/${s.distribution}`, julien)).text
    assert.ok(drawn(split, 'ISK').length >= s.shares + 2, `${s.distribution} draws ${drawn(split, 'ISK').length} amounts in ISK, at least ${s.shares + 2}`)
    assert.doesNotMatch(split, /\d[\d\s  ,]*[\s  ]€/, `${s.distribution} draws no amount in euros`)
    // The statement: each basis's portion and part, and their part ruled
    // off under them, in ISK; what they were paid in euros, as it was.
    const sheet = (await shell.page(`/statements/${encodeURIComponent(s.id)}`, julien)).text
    assert.ok(drawn(sheet, 'ISK').length >= s.lines * 2 + 1, `${s.id} draws ${drawn(sheet, 'ISK').length} amounts in ISK, at least ${s.lines * 2 + 1}`)
    assert.match(sheet, /\d[\d\s  ,]*[\s  ]€ paid/, `${s.id} draws what they were paid in euros`)
    assert.doesNotMatch(sheet, /ISK paid/, `${s.id} draws no pay in the split's krónur`)
    // The analytical view keeps the pay's currency apart from the split's.
    const parts = await su.query(`SELECT paid_in, currency FROM returns.parts WHERE distribution = $1 AND basis = 'salary'`, [s.distribution])
    assert.deepEqual(parts.rows, [{ paid_in: 'EUR', currency: 'ISK' }])
  } finally {
    await currency('EUR')
  }
})
