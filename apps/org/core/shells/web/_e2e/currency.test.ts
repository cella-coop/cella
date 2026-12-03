// A document in another currency than the base, through the built shell,
// on a seeded Lanterne: an invoice moved to Icelandic krónur, ISK, a
// currency of no minor digits, shows every amount its page draws in
// them, its lines, their totals and its payments with Paid and Owed,
// and none in euros; another invoice, in the base, still reads in
// euros; what its contact owes and its project invoiced are summed per
// currency, its krónur apart from the euros, never one figure of both;
// the invoice is set back to euros after, so the log folds to
// it. Run by `cella test`, which builds the shell first, on a fresh
// database.
// covers: invoice contact-invoice invoice-project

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
  const { rows } = await su.query<{ id: string; lines: number; payments: number }>(
    `SELECT i.id, (SELECT count(*) FROM invoice.line l WHERE l.invoice = i.id)::int AS lines,
            (SELECT count(*) FROM invoice.payment p WHERE p.invoice = i.id)::int AS payments
     FROM invoice.invoice i
     WHERE EXISTS (SELECT FROM invoice.payment p WHERE p.invoice = i.id) ORDER BY i.id LIMIT 2`,
  )
  assert.ok(rows.length === 2, 'Lanterne holds two invoices with payments')
  const [isk, eur] = rows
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
  assert.doesNotMatch(page, /\d[\d\s  ,]*[\s  ]€/, `${isk.id} draws no amount in euros`)

  const base = (await shell.page(`/invoices/${eur.id}`, julien)).text
  assert.match(base, /\d[\d\s  ,]*[\s  ]€/, `${eur.id}, in the base, still reads in euros`)
  assert.equal(drawn(base, 'ISK').length, 0)

  // Its contact's standing and its project's invoicing, one row per
  // currency: the krónur apart, never summed with the euros.
  const sums = async (sql: string) => (await su.query<{ currency: string }>(sql, [isk.id])).rows.map((r) => r.currency).sort()
  const contact = await sums(`SELECT s.currency FROM contact_invoice.standing s JOIN contact_invoice.billing b ON b.contact = s.contact WHERE b.invoice = $1`)
  if (contact.length) {
    assert.ok(contact.includes('ISK'), `its contact owes per currency, ${contact.join(', ')}`)
    assert.equal(new Set(contact).size, contact.length, 'one row per currency')
  }
  const project = await sums(`SELECT i.currency FROM invoice_project.invoiced i JOIN invoice_project.charge c ON c.project = i.project WHERE c.invoice = $1 GROUP BY i.currency`)
  if (project.length) {
    assert.ok(project.includes('ISK'), `its project invoiced per currency, ${project.join(', ')}`)
  }
  assert.ok(contact.length || project.length, `${isk.id} is billed to a contact or charged to a project`)
}
