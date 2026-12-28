// The VAT return and its Making Tax Digital driver (index.md, "VAT
// return"): `transaction.vat_return` under the UK's data, nothing in every
// box for a period with no entries, each quarter's return reading only its
// own supplies, a clearing to `vat-due` left out whether it is dated in
// the quarter it clears or the next, a sale posted with a payment of
// `vat-due` and a credit note posted with one counted in boxes 1 and 4 as
// in 6 and 7, and refused by name under France's, which holds no
// `vatReturn`, and for a period ending before it starts; the journal
// refusing a clearing posted beside any other line by name, and passing
// one posted alone;
// the codec writes HMRC's body, boxes 1 to 5 in pounds and pence and 6 to 9
// in whole pounds, and refuses a currency but GBP; the driver, against a
// server standing in for HMRC on the loopback, asks for open obligations
// and posts a return with HMRC's media type, bearer token and fraud
// prevention headers, refuses a grant without the connection method or
// with a header outside HMRC's, and answers HMRC's refusal by its code;
// `file` takes the period of HMRC's obligation and refuses a key HMRC
// holds none under before it sends anything. Against HMRC's sandbox where
// the environment holds a grant, `HMRC_SANDBOX_TOKEN` and
// `HMRC_SANDBOX_VRN`, and skipped where it holds none. Run by `cella test
// slice transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import pg from 'pg'
import { file, hmrc, mtd, vatReturn } from '@cella/org-transaction/api'
import { mtd as codec, type VatReturn } from '@cella/org-transaction/models'
import gb from '../shared/models/jurisdictions/gb.ts'

const db = new pg.Client()

// A request the stand-in for HMRC took, and what it answers next.
type Took = { method: string; url: string; headers: IncomingMessage['headers']; body: string }
const took: Took[] = []
let answer: { status: number; json: unknown } = { status: 200, json: {} }
let server: Server
let base = ''

before(async () => {
  await db.connect()
  server = createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      took.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body })
      res.writeHead(answer.status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(answer.json))
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

after(async () => {
  await db.end()
  await new Promise((done) => server.close(done))
})

const refusal = async (sql: string, values: unknown[] = []) => {
  await db.query('SAVEPOINT s')
  try {
    await db.query(sql, values)
    return 'not refused'
  } catch (e) {
    return (e as Error).message
  } finally {
    await db.query('ROLLBACK TO SAVEPOINT s')
  }
}

const fraud = {
  'Gov-Client-Connection-Method': 'WEB_APP_VIA_SERVER',
  'Gov-Client-Timezone': 'UTC+00:00',
  'Gov-Vendor-Product-Name': 'cella',
}

// Kiln's first quarter, in pence.
const quarter: VatReturn = {
  currency: 'GBP',
  vatDueSales: 20000,
  vatDueAcquisitions: 0,
  totalVatDue: 20000,
  vatReclaimed: 10000,
  netVatDue: 10000,
  totalSales: 100000,
  totalPurchases: 50099,
  totalSupplied: 0,
  totalAcquisitions: 0,
}

test('under the UK\'s data a period with no entries returns nothing in every box, in the base', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [gb.GB])
    const r = await vatReturn(db, '1990-01-01', '1990-03-31')
    const base = (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base
    assert.deepEqual(r, {
      currency: base,
      vatDueSales: 0,
      vatDueAcquisitions: 0,
      totalVatDue: 0,
      vatReclaimed: 0,
      netVatDue: 0,
      totalSales: 0,
      totalPurchases: 0,
      totalSupplied: 0,
      totalAcquisitions: 0,
    })
    assert.match(await refusal(`SELECT * FROM transaction.vat_return('2026-03-31', '2026-01-01')`), /a VAT return's period ends on 2026-01-01 before it starts on 2026-03-31/)
  } finally {
    await db.query('ROLLBACK')
  }
})

// Enters an entry's lines in the transaction open, in pence: rolled back
// with it, so the journal keeps none.
type Line = [account: string, side: 'debit' | 'credit', cents: number]
const enter = async (date: string, label: string, lines: Line[]) => {
  const { rows } = await db.query<{ id: string }>('INSERT INTO transaction.entry (date, label) VALUES ($1, $2) RETURNING id', [date, label])
  for (const [i, [account, side, cents]] of lines.entries()) {
    await db.query('INSERT INTO transaction.line (entry, n, account, side, amount) VALUES ($1, $2, $3, $4, cella.amount($5))', [rows[0].id, i + 1, account, side, cents])
  }
}

test('under the UK\'s data each quarter\'s return reads only its own supplies, its clearing to vat-due left out wherever it is dated', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [gb.GB])
    assert.equal(gb.GB.codes['vat-due'], '2202')
    await enter('1991-02-10', 'Tableware sold', [['1100', 'debit', 1200_00], ['4000', 'credit', 1000_00], ['2200', 'credit', 200_00]])
    await enter('1991-02-20', 'Clay bought', [['5000', 'debit', 500_00], ['2201', 'debit', 100_00], ['2100', 'credit', 600_00]])
    const base = (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base
    const first = {
      currency: base,
      vatDueSales: 200_00,
      vatDueAcquisitions: 0,
      totalVatDue: 200_00,
      vatReclaimed: 100_00,
      netVatDue: 100_00,
      totalSales: 1000_00,
      totalPurchases: 500_00,
      totalSupplied: 0,
      totalAcquisitions: 0,
    }
    assert.deepEqual(await vatReturn(db, '1991-01-01', '1991-03-31'), first)

    // Its clearing dated on the quarter's last day takes nothing from it.
    await db.query('SAVEPOINT inside')
    await enter('1991-03-31', 'The first quarter\'s VAT cleared', [['2200', 'debit', 200_00], ['2201', 'credit', 100_00], ['2202', 'credit', 100_00]])
    assert.deepEqual(await vatReturn(db, '1991-01-01', '1991-03-31'), first, 'a clearing dated inside the quarter it clears')
    await db.query('ROLLBACK TO SAVEPOINT inside')

    // Dated in the next quarter, it and its payment take nothing from the
    // next quarter's own supplies.
    await enter('1991-04-05', 'The first quarter\'s VAT cleared', [['2200', 'debit', 200_00], ['2201', 'credit', 100_00], ['2202', 'credit', 100_00]])
    await enter('1991-04-30', 'The first quarter\'s VAT paid', [['2202', 'debit', 100_00], ['1200', 'credit', 100_00]])
    await enter('1991-05-12', 'Mugs sold', [['1100', 'debit', 360_00], ['4000', 'credit', 300_00], ['2200', 'credit', 60_00]])
    await enter('1991-05-20', 'Glaze bought', [['6000', 'debit', 100_00], ['2201', 'debit', 20_00], ['2100', 'credit', 120_00]])
    assert.deepEqual(await vatReturn(db, '1991-01-01', '1991-03-31'), first)
    assert.deepEqual(await vatReturn(db, '1991-04-01', '1991-06-30'), {
      currency: base,
      vatDueSales: 60_00,
      vatDueAcquisitions: 0,
      totalVatDue: 60_00,
      vatReclaimed: 20_00,
      netVatDue: 40_00,
      totalSales: 300_00,
      totalPurchases: 100_00,
      totalSupplied: 0,
      totalAcquisitions: 0,
    }, 'a clearing and its payment dated in the next quarter')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('under the UK\'s data a sale posted with a payment of vat-due, and a credit note with one, count in boxes 1 and 4 as in 6 and 7', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [gb.GB])
    await enter('1991-04-10', 'Tableware sold, and the first quarter\'s VAT paid', [
      ['1200', 'debit', 1200_00], ['4000', 'credit', 1000_00], ['2200', 'credit', 200_00],
      ['2202', 'debit', 100_00], ['1200', 'credit', 100_00],
    ])
    await enter('1991-04-20', 'Clay bought', [['5000', 'debit', 500_00], ['2201', 'debit', 100_00], ['2100', 'credit', 600_00]])
    // A customer's credit note, which debits vat-collected, posted with a
    // payment of vat-due, which debits it too: no clearing.
    await enter('1991-05-02', 'A cracked bowl credited, and VAT paid on account', [
      ['4000', 'debit', 100_00], ['2200', 'debit', 20_00], ['1100', 'credit', 120_00],
      ['2202', 'debit', 50_00], ['1200', 'credit', 50_00],
    ])
    // A supplier's credit note, which credits vat-deductible, posted with
    // a repayment of vat-due, which credits it too.
    await enter('1991-05-14', 'Damp clay credited, and VAT repaid', [
      ['2100', 'debit', 60_00], ['5000', 'credit', 50_00], ['2201', 'credit', 10_00],
      ['1200', 'debit', 30_00], ['2202', 'credit', 30_00],
    ])
    await db.query('SET CONSTRAINTS transaction.clears IMMEDIATE')
    const base = (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base
    assert.deepEqual(await vatReturn(db, '1991-04-01', '1991-06-30'), {
      currency: base,
      vatDueSales: 180_00,
      vatDueAcquisitions: 0,
      totalVatDue: 180_00,
      vatReclaimed: 90_00,
      netVatDue: 90_00,
      totalSales: 900_00,
      totalPurchases: 450_00,
      totalSupplied: 0,
      totalAcquisitions: 0,
    })
  } finally {
    await db.query('ROLLBACK')
  }
})

test('under the UK\'s data the journal refuses a clearing posted beside any other line, by name, and passes one posted alone', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [gb.GB])
    const judged = async (lines: Line[]) => {
      await db.query('SAVEPOINT entered')
      try {
        await enter('1991-04-20', 'Judged', lines)
        return await refusal('SET CONSTRAINTS transaction.clears IMMEDIATE')
      } finally {
        await db.query('ROLLBACK TO SAVEPOINT entered')
      }
    }
    const clearing: Line[] = [['2200', 'debit', 200_00], ['2201', 'credit', 100_00], ['2202', 'credit', 100_00]]
    assert.equal(await judged(clearing), 'not refused')
    assert.match(
      await judged([...clearing, ['1100', 'debit', 360_00], ['4000', 'credit', 300_00], ['2200', 'credit', 60_00]]),
      /moves vat-collected or vat-deductible into vat-due, as a filed VAT return's clearing does, beside a line on 1100: post the clearing as an entry of its own, on 2200, 2201 and 2202 alone/,
    )
    // A quarter whose VAT is owed back clears by debiting vat-due.
    assert.match(
      await judged([['2201', 'credit', 100_00], ['2202', 'debit', 100_00], ['5000', 'debit', 500_00], ['2201', 'debit', 100_00], ['2100', 'credit', 600_00]]),
      /beside a line on 2100/,
    )
    // A customer's credit note with a repayment moves its VAT as a clearing
    // does, so it posts as two entries.
    assert.match(
      await judged([['4000', 'debit', 100_00], ['2200', 'debit', 20_00], ['1100', 'credit', 120_00], ['1200', 'debit', 30_00], ['2202', 'credit', 30_00]]),
      /beside a line on 1100/,
    )
    assert.equal(await judged([['1200', 'debit', 1200_00], ['4000', 'credit', 1000_00], ['2200', 'credit', 200_00], ['2202', 'debit', 100_00], ['1200', 'credit', 100_00]]), 'not refused')
  } finally {
    await db.query('ROLLBACK')
  }
})
test('under France\'s data, which files no VAT return from the journal, the return is refused by name', async () => {
  await db.query('BEGIN')
  try {
    assert.match(
      await refusal(`SELECT * FROM transaction.vat_return('2026-01-01', '2026-03-31')`),
      /the jurisdiction's data files no VAT return from the journal: give it a vatReturn in transaction's shared\/models\/jurisdictions/,
    )
  } finally {
    await db.query('ROLLBACK')
  }
})

test('the codec writes HMRC\'s body: boxes 1 to 5 in pounds and pence, 6 to 9 in whole pounds, and a currency but GBP refused', () => {
  assert.equal(
    codec.body('26A3', quarter),
    '{"periodKey":"26A3","vatDueSales":200.00,"vatDueAcquisitions":0.00,"totalVatDue":200.00,"vatReclaimedCurrPeriod":100.00,"netVatDue":100.00,"totalValueSalesExVAT":1000,"totalValuePurchasesExVAT":500,"totalValueGoodsSuppliedExVAT":0,"totalAcquisitionsExVAT":0,"finalised":true}',
  )
  const parsed = JSON.parse(codec.body('#001', { ...quarter, vatDueSales: -1205, totalVatDue: -1205, netVatDue: 11205, totalSales: -1299 }))
  assert.deepEqual([parsed.vatDueSales, parsed.netVatDue, parsed.totalValueSalesExVAT], [-12.05, 112.05, -12])
  assert.equal(codec.pounds(5), '0.05')
  assert.equal(codec.whole(99), '0')
  assert.throws(() => codec.body('26A3', { ...quarter, currency: 'EUR' }), /a VAT return in EUR is refused: HMRC takes a return in GBP/)
  assert.throws(() => codec.body('26A33', quarter), /no period key HMRC gives/)
  assert.throws(() => codec.body('26A3', { ...quarter, vatDueSales: 0.5 }), /box 1 holds 0.5, no whole number of pence/)
})

test('the driver asks HMRC for open obligations and posts a return with its media type, token and fraud prevention headers', async () => {
  took.length = 0
  const filing = mtd({ base, token: 'grant-token', fraud })
  answer = { status: 200, json: { obligations: [{ periodKey: '26A3', start: '2026-09-01', end: '2026-11-30', due: '2027-01-07', status: 'O' }] } }
  assert.deepEqual(await filing.obligations('123456789'), [{ periodKey: '26A3', start: '2026-09-01', end: '2026-11-30', due: '2027-01-07', status: 'O' }])
  answer = { status: 201, json: { processingDate: '2027-01-02T10:00:00.000Z', formBundleNumber: '256660290587', paymentIndicator: 'BANK' } }
  assert.deepEqual(await filing.submit('123456789', '26A3', quarter), {
    processingDate: '2027-01-02T10:00:00.000Z',
    formBundleNumber: '256660290587',
    paymentIndicator: 'BANK',
  })
  assert.deepEqual(
    took.map((t) => [t.method, t.url]),
    [
      ['GET', '/organisations/vat/123456789/obligations?status=O'],
      ['POST', '/organisations/vat/123456789/returns'],
    ],
  )
  for (const t of took) {
    assert.equal(t.headers.accept, 'application/vnd.hmrc.1.0+json')
    assert.equal(t.headers.authorization, 'Bearer grant-token')
    assert.equal(t.headers['gov-client-connection-method'], 'WEB_APP_VIA_SERVER')
    assert.equal(t.headers['gov-vendor-product-name'], 'cella')
  }
  assert.equal(took[1].headers['content-type'], 'application/json')
  assert.equal(took[1].body, codec.body('26A3', quarter))
})

test('a grant without the connection method, or with a header outside HMRC\'s, is refused; so is HMRC\'s refusal, by its code', async () => {
  assert.throws(() => mtd({ base, token: 't', fraud: { 'Gov-Client-Timezone': 'UTC+00:00' } }), /holds no Gov-Client-Connection-Method/)
  assert.throws(() => mtd({ base, token: 't', fraud: { ...fraud, 'X-Forwarded-For': '1.2.3.4' } }), /X-Forwarded-For is no fraud prevention header/)
  const filing = mtd({ base, token: 't', fraud })
  await assert.rejects(filing.obligations('12345'), /“12345” is no VAT registration number/)
  answer = { status: 403, json: { code: 'DUPLICATE_SUBMISSION', message: 'The VAT return was already submitted for the given period.' } }
  await assert.rejects(filing.submit('123456789', '26A3', quarter), /HMRC refused it, 403 DUPLICATE_SUBMISSION: The VAT return was already submitted/)
  assert.equal(hmrc.sandbox, 'https://test-api.service.hmrc.gov.uk')
})

test('file takes the period of HMRC\'s open obligation, and refuses a key HMRC holds none under before it sends anything', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [gb.GB])
    took.length = 0
    answer = { status: 200, json: { obligations: [{ periodKey: '90A1', start: '1990-01-01', end: '1990-03-31', due: '1990-05-07', status: 'O' }] } }
    await assert.rejects(file(db, { vrn: '123456789', periodKey: '90A2' }, mtd({ base, token: 't', fraud })), /HMRC holds no open obligation under 90A2 for 123456789/)
    assert.deepEqual(took.map((t) => t.method), ['GET'])
    const submitted: string[] = []
    const filed = await file(db, { vrn: '123456789', periodKey: '90A1' }, {
      obligations: async () => [{ periodKey: '90A1', start: '1990-01-01', end: '1990-03-31', due: '1990-05-07', status: 'O' }],
      submit: async (vrn, key, r) => {
        submitted.push(`${vrn} ${key} ${r.netVatDue}`)
        return { processingDate: '1990-04-02T00:00:00Z', formBundleNumber: '1' }
      },
    })
    assert.deepEqual(submitted, ['123456789 90A1 0'])
    assert.deepEqual([filed.start, filed.end, filed.filed.formBundleNumber], ['1990-01-01', '1990-03-31', '1'])
  } finally {
    await db.query('ROLLBACK')
  }
})

const token = process.env.HMRC_SANDBOX_TOKEN
const vrn = process.env.HMRC_SANDBOX_VRN

test('against HMRC\'s sandbox, a test registration\'s open obligations read', { skip: token && vrn ? false : 'no HMRC sandbox grant in the environment' }, async () => {
  const filing = mtd({ base: hmrc.sandbox, token: token ?? '', fraud: { ...fraud, 'Gov-Test-Scenario': 'QUARTERLY_ONE_MET' } })
  const open = await filing.obligations(vrn ?? '')
  assert.ok(Array.isArray(open))
})
