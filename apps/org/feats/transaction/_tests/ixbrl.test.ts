// The accounts and their iXBRL (index.md, "Accounts"): under the UK's data
// a period with no entries draws nothing in every figure, in the base, and
// under France's, which holds no `accounts`, they are refused by name, as
// is a period ending before it starts; `drawn` gathers each code into its
// figure, counts the period's income and costs not yet carried into the
// profit and loss account, and refuses a code no figure claims and a
// balance sheet that does not balance; and the codec writes a well-formed
// XHTML document naming the taxonomy's entry point, the society's name,
// its contexts, each figure once in pounds and pence under its element, a
// negative one in brackets with its sign, and a name that is markup
// escaped. Run by `cella test slice transaction`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { accounts } from '@cella/org-transaction/api'
import { drawn, ixbrl, type Accounts, type CodeRow } from '@cella/org-transaction/models'
import gb from '../shared/models/jurisdictions/gb.ts'

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

const refusal = async (sql: string) => {
  await db.query('SAVEPOINT s')
  try {
    await db.query(sql)
    return 'not refused'
  } catch (e) {
    return (e as Error).message
  } finally {
    await db.query('ROLLBACK TO SAVEPOINT s')
  }
}

const codes = gb.GB.accounts
const of = { name: 'Kiln Co-operative Limited', currency: 'GBP', start: '2026-09-01', end: '2026-11-30' }

// A quarter's codes, debit positive: shares paid in, a sale and its
// payment, a bill half paid, a year's earlier result carried to 3200.
const quarter: CodeRow[] = [
  { account: '1100', moved: 0, closing: 0 },
  { account: '1200', moved: 2100_00, closing: 2700_00 },
  { account: '2100', moved: -300_00, closing: -300_00 },
  { account: '2200', moved: -200_00, closing: -200_00 },
  { account: '2201', moved: 100_00, closing: 100_00 },
  { account: '300001', moved: -500_00, closing: -500_00 },
  { account: '300002', moved: -500_00, closing: -500_00 },
  { account: '300003', moved: -500_00, closing: -500_00 },
  { account: '3200', moved: 0, closing: -300_00 },
  { account: '4000', moved: -1000_00, closing: -1000_00 },
  { account: '5000', moved: 500_00, closing: 500_00 },
  { account: '7000', moved: 0, closing: 0 },
]

test('under the UK\'s data a period with no entries draws nothing in every figure, in the base', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`UPDATE cella.jurisdiction_data SET data = $1 WHERE slice = 'transaction'`, [gb.GB])
    const a = await accounts(db, '1990-01-01', '1990-12-31')
    const base = (await db.query<{ base: string }>('SELECT cella.base() AS base')).rows[0].base
    assert.equal(a.currency, base)
    assert.deepEqual([a.start, a.end], ['1990-01-01', '1990-12-31'])
    assert.ok(Object.values(a.profitAndLoss).every((n) => n === 0), JSON.stringify(a.profitAndLoss))
    assert.ok(Object.values(a.balanceSheet).every((n) => n === 0), JSON.stringify(a.balanceSheet))
    assert.match(await refusal(`SELECT * FROM transaction.accounts('2026-12-31', '2026-01-01')`), /the accounts' period ends on 2026-01-01 before it starts on 2026-12-31/)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('under France\'s data, which draws no accounts from the journal, they are refused by name', async () => {
  await db.query('BEGIN')
  try {
    assert.match(
      await refusal(`SELECT * FROM transaction.accounts('2026-01-01', '2026-12-31')`),
      /the jurisdiction's data draws no accounts from the journal: give it accounts in transaction's shared\/models\/jurisdictions/,
    )
  } finally {
    await db.query('ROLLBACK')
  }
})

test('drawn gathers each code into its figure, the period\'s result in the profit and loss account, and refuses a stray code and books that do not balance', () => {
  const a = drawn(quarter, codes, of)
  assert.deepEqual(a.profitAndLoss, { turnover: 1000_00, costOfSales: 500_00, grossProfit: 500_00, administrative: 0, operatingProfit: 500_00, interest: 0, profit: 500_00 })
  assert.deepEqual(a.balanceSheet, {
    fixed: 0,
    debtors: 0,
    cash: 2700_00,
    current: 2700_00,
    creditors: 400_00,
    netCurrent: 2300_00,
    lessCurrent: 2300_00,
    netAssets: 2300_00,
    capital: 1500_00,
    reserves: 0,
    retained: 800_00,
    equity: 2300_00,
  })
  assert.throws(() => drawn([...quarter, { account: '3300', moved: 0, closing: -1 }], codes, of), /the accounts place no 3300: give each code a figure/)
  assert.deepEqual(drawn([...quarter, { account: '3300', moved: 0, closing: 0 }], codes, of), a, 'a code that holds nothing is no figure\'s')
  assert.throws(() => drawn(quarter.filter((r) => r.account !== '2201'), codes, of), /the balance sheet at 2026-11-30 does not balance: its net assets are 220000 and its equity 230000/)
})

// The tags of a document, each opened and closed in its order: what an XML
// reader would refuse, a tag closed that is not the one open, is named.
const unbalanced = (doc: string): string | null => {
  const open: string[] = []
  for (const m of doc.replace(/<\?xml[^>]*\?>/, '').matchAll(/<(\/?)([a-zA-Z][\w:.-]*)[^>]*?(\/?)>/g)) {
    const [, closing, tag, self] = m
    if (self) continue
    if (!closing) open.push(tag)
    else if (open.pop() !== tag) return tag
  }
  return open.length ? open.join(' ') : null
}

test('the codec writes a well-formed iXBRL document: the entry point, the name, the contexts, and each figure once under its element', () => {
  const a: Accounts = drawn(quarter, codes, { ...of, name: 'Kiln & Co <Ltd>' })
  const doc = ixbrl.document(a, { scheme: 'https://register.fca.org.uk/', id: '0000001' })
  assert.equal(unbalanced(doc), null)
  assert.match(doc, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<html xmlns="http:\/\/www.w3.org\/1999\/xhtml"/)
  assert.ok(doc.includes(`<link:schemaRef xlink:type="simple" xlink:href="${ixbrl.entry}"/>`))
  assert.equal(ixbrl.entry, 'https://xbrl.frc.org.uk/FRS-102/2023-01-01/FRS-102-2023-01-01.xsd')
  assert.ok(doc.includes('xmlns:core="http://xbrl.frc.org.uk/fr/2023-01-01/core"'))
  assert.ok(doc.includes('<ix:nonNumeric name="bus:EntityCurrentLegalOrRegisteredName" contextRef="period">Kiln &amp; Co &lt;Ltd&gt;</ix:nonNumeric>'))
  assert.ok(doc.includes('<xbrli:period><xbrli:startDate>2026-09-01</xbrli:startDate><xbrli:endDate>2026-11-30</xbrli:endDate></xbrli:period>'))
  assert.ok(doc.includes('<xbrldi:explicitMember dimension="core:EquityClassesDimension">core:ShareCapital</xbrldi:explicitMember>'))
  assert.ok(doc.includes('<xbrldi:explicitMember dimension="core:MaturitiesOrExpirationPeriodsDimension">core:WithinOneYear</xbrldi:explicitMember>'))
  assert.ok(doc.includes('<xbrli:identifier scheme="https://register.fca.org.uk/">0000001</xbrli:identifier>'))
  assert.ok(doc.includes('format="ixt:date-day-monthname-year-en">30 November 2026</ix:nonNumeric>'))
  const facts = [...doc.matchAll(/<ix:nonFraction name="([^"]+)" contextRef="([^"]+)"[^>]*>([^<]+)<\/ix:nonFraction>/g)].map((m) => `${m[1]} ${m[2]} ${m[3]}`)
  assert.deepEqual(facts, [
    'core:TurnoverRevenue period 1,000.00',
    'core:CostSales period 500.00',
    'core:GrossProfitLoss period 500.00',
    'core:AdministrativeExpenses period 0.00',
    'core:OperatingProfitLoss period 500.00',
    'core:InterestPayableSimilarChargesFinanceCosts period 0.00',
    'core:ProfitLoss period 500.00',
    'core:FixedAssets end 0.00',
    'core:Debtors end 0.00',
    'core:CashBankOnHand end 2,700.00',
    'core:CurrentAssets end 2,700.00',
    'core:Creditors within 400.00',
    'core:NetCurrentAssetsLiabilities end 2,300.00',
    'core:TotalAssetsLessCurrentLiabilities end 2,300.00',
    'core:NetAssetsLiabilities end 2,300.00',
    'core:Equity capital 1,500.00',
    'core:Equity reserves 0.00',
    'core:Equity retained 800.00',
    'core:Equity end 2,300.00',
  ])
})

test('a negative figure is shown in brackets and tagged with its sign; amounts are written from minor units, never through a float', () => {
  const loss = drawn(
    [
      { account: '1200', moved: -50_00, closing: 1450_00 },
      { account: '300001', moved: -1500_00, closing: -1500_00 },
      { account: '6000', moved: 50_00, closing: 50_00 },
    ],
    codes,
    of,
  )
  assert.equal(loss.profitAndLoss.profit, -50_00)
  const doc = ixbrl.document(loss, { scheme: 'https://register.fca.org.uk/', id: '0000001' })
  assert.match(doc, /\(<ix:nonFraction name="core:ProfitLoss" contextRef="period" unitRef="money" decimals="2" scale="0" format="ixt:num-dot-decimal" sign="-">50\.00<\/ix:nonFraction>\)/)
  assert.equal(ixbrl.shown(123456789_05), '123,456,789.05')
  assert.equal(ixbrl.shown(-5), '0.05')
  assert.throws(() => ixbrl.shown(0.5), /0.5 is no whole number of minor units/)
  assert.equal(ixbrl.day('2026-09-01'), '1 September 2026')
  assert.throws(() => ixbrl.day('2026-13-01'), /no ISO day/)
})
