// Replay equality on a fixture log (architecture/getting-there.md, "Replay equality"),
// on a database holding the app's core and this feat, unseeded, in a
// transaction rolled back after: the log folded by account's SQL folds,
// and the accounts a graft's write opens folded by the folds it
// publishes as the graft's fold calls them, and replayed by its evolve
// gives the same chart, periods and terms, row for row, each capital
// account's label's commitment as the fold applies it; evolve refuses a
// capital account under a parent the chart lacks, a close of a period
// closed or not there, terms copied twice and a freeze of an account not
// there, as the folds and triggers refuse them or pass them over;
// replay starts from the rows the founding carried, and an erasure of a
// holder's books data takes their label's commitment, as the folds do.
// Run by `cella test slice account`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { against } from '../server/drivers/pg/replay.ts'
import { evolve, held, opened, replay, versions, type Entry, type Event } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const ana = 'ana@evolved.example'
const hex = (c: string) => ({ $commit: c.repeat(64) })
const day = '2041-02-03'
const rule =
  'A share is worth {account_share: 25 € | more is stricter}; each associate subscribes at least {account_minimum: 4 | more is stricter} shares, ' +
  'paid in at most {account_instalments: 10 | less is stricter} monthly instalments; one who leaves is repaid from {account_delay: 12 | more is stricter} months ' +
  'after the exit, in {account_repayments: 3 | more is stricter} yearly repayments'

const entry = (n: number, op: string, payload: Record<string, unknown>): Entry => ({ n, op, actor: sacha, date: day, payload, v: versions })
const carry = (n: number, accounts: { code: string; label: string }[]) => entry(n, 'account-transaction:entry:carry', { entry: `e-${n}`, accounts })
const subscribe = (n: number, account: string, parent: string, member: string, label: unknown) =>
  entry(n, 'account:capital:subscribe', { member, account, parent, label, shares: 4 })
const begin = (n: number, month: string) => entry(n, 'account:period:open', { month })
const close = (n: number, month: string) => entry(n, 'account:period:close', { month, closed: day })
const adopt = (n: number, policy: string) => entry(n, 'account:terms:adopt', { policy, terms: policy.replaceAll('/', '-'), adopted: day })
const freeze = (n: number, holder: string, accounts: string[]) => entry(n, 'account:account:freeze', { holder, accounts })
const save = (n: number, month: string) => entry(n, 'account:body:save-period', { period: month, snapshot: hex('0') })
const erase = (n: number, subject: string) => entry(n, 'membership:member:erase', { erasure: { $erasure: { subject, erased: ['books'], restricted: [] } } })

// The accounts the graft's writes open through this feat's folds, as
// `_e2e/fold.ts` hands them to replay: a carry's, by
// `account.fold_opening`, and a subscription's, by `account.fold_holding`.
const grafted = (e: Entry): Event[] => {
  const p = e.payload
  if (e.op === 'account-transaction:entry:carry') {
    return (p.accounts as { code: string; label: string }[]).map((a) => opened(e.n, a.code, a.label))
  }
  if (e.op === 'account:capital:subscribe') {
    return [held(e.n, String(p.account), String(p.parent), String(p.member), p.label)]
  }
  return []
}

let policy = ''

// The fixture log: a carry opening the capital's account, a bank and an
// account under it, an account the chart holds already and a code of no
// class; Sacha's capital account opened under the capital's; January
// opened twice and February once, January closed; the capital rule
// copied into terms; Sacha's accounts frozen; and a body's save, which
// changes no row.
const log = (): Entry[] => [
  carry(1, [
    { code: '1013', label: 'Capital souscrit, appelé, versé' },
    { code: '512', label: 'Banque' },
    { code: '5121', label: 'Compte courant' },
    { code: '512', label: 'Banque, again' },
    { code: '9999', label: 'No class' },
  ]),
  subscribe(2, '101301', '1013', sacha, hex('1')),
  begin(3, '2041-01'),
  begin(4, '2041-01'),
  begin(5, '2041-02'),
  close(6, '2041-01'),
  adopt(7, policy),
  freeze(8, sacha, ['101301']),
  save(9, '2041-02'),
]

// Folds each entry as `cella.fold_log` does: a graft's by the folds of
// this feat its fold calls, each of account's by its own fold, then each
// entry's erasures.
async function fold(entries: Entry[]) {
  const by: Record<string, string> = {
    'account:period:open': 'account.fold_open',
    'account:period:close': 'account.fold_close',
    'account:terms:adopt': 'account.fold_adopt',
    'account:account:freeze': 'account.fold_freeze',
    'account:own:freeze': 'account.fold_freeze',
  }
  for (const e of entries) {
    const p = e.payload
    if (e.op === 'account-transaction:entry:carry') {
      for (const a of p.accounts as { code: string; label: string }[]) {
        await db.query('SELECT account.fold_opening($1, $2)', [a.code, a.label])
      }
    }
    if (e.op === 'account:capital:subscribe') {
      await db.query('SELECT account.fold_holding($1, $2, $3, $4, $5)', [e.n, p.account, p.parent, p.member, p.label])
    }
    if (by[e.op]) {
      await db.query(`SELECT ${by[e.op]}($1)`, [{ ...e, cause: null }])
    }
    await db.query('SELECT cella.fold_erasures($1, $2)', [e.n, e.payload])
  }
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  await db.query(`SET LOCAL cella.clock = '${day}'`)
  const { rows } = await db.query<{ id: string }>(`SELECT policy.adopt('ag', 'rule', $1, NULL, 'm-2041-001', 1, '2041-01-01'::date, NULL, NULL) AS id`, [rule])
  policy = rows[0].id
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same chart, periods and terms, row for row, each commitment as the fold applied it', async () => {
  const state = replay(log(), grafted)
  assert.deepEqual([...state.accounts.keys()].sort(), ['1013', '101301', '512', '5121'])
  const capital = state.accounts.get('101301')
  assert.deepEqual([capital?.kind, capital?.parent, capital?.holder, capital?.frozen, capital?.committed?.n], ['equity', '1013', sacha, true, 2])
  assert.equal(state.accounts.get('5121')?.parent, '512')
  assert.deepEqual([...state.periods.values()], [{ month: '2041-01', closed: day }, { month: '2041-02', closed: null }])
  assert.deepEqual([...state.terms.values()], [{ id: policy.replaceAll('/', '-'), policy, adopted: day }])
  assert.deepEqual(await against(db, state), [])
})

test('evolve refuses a capital account under a parent the chart lacks, a close of a period closed or not there, terms copied twice and a freeze of an account not there', () => {
  assert.throws(() => replay([...log(), subscribe(10, '999901', '9999', ana, hex('2'))], grafted), /entry 10 opens 999901 under 9999, which the chart does not hold/)
  assert.throws(() => replay([...log(), close(10, '2041-01')], grafted), /entry 10 closes 2041-01, closed on 2041-02-03/)
  assert.throws(() => replay([...log(), close(10, '2041-03')], grafted), /entry 10 closes 2041-03, which the periods do not hold/)
  assert.throws(() => replay([...log(), adopt(10, policy)], grafted), new RegExp(`entry 10 adopts ${policy}, which are copied into terms already`))
  assert.throws(() => replay([...log(), freeze(10, ana, ['101302'])], grafted), /entry 10 freezes 101302, which the chart does not hold/)
  assert.throws(() => evolve(replay(log(), grafted), { type: 'held', n: 11, code: '101302', parent: '1013', holder: ana, label: 'Capital — Ana' }), /entry 11 keeps the label of 101302 as "Capital — Ana", not as its commitment/)
})

test('replay starts from the rows the founding carried, and an erasure of a holder\'s books data takes their label\'s commitment, as the folds do', async () => {
  const circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  const account = (code: string, label: unknown, kind: string, parent: string | null, holder: string | null, cash = false) =>
    ({ circle, code, label, kind, parent, holder, frozen: false, cash, body: null })
  const accounts = [
    account('1013', 'Capital souscrit, appelé, versé', 'equity', null, null),
    account('101301', hex('3'), 'equity', '1013', ana),
    account('512', 'Banque', 'asset', null, null, true),
  ]
  const periods = [{ circle, month: '2041-01', closed: null, body: null }]
  const terms = [{
    circle, id: 'm-2040-009-1', policy: 'm-2040-009/1', from: '2040-06-01', currency: 'EUR', share: 2500, minimum: 4, instalments: 10,
    delay: 12, repayments: 3, interest: null, adopted: '2040-05-20', body: null,
  }]
  const founding = entry(1, 'membership-motion:scope:found', {
    carried: { tables: [{ table: 'account.account', rows: accounts }, { table: 'account.period', rows: periods }, { table: 'account.terms', rows: terms }] },
  })
  const logged = [founding, subscribe(2, '101302', '1013', sacha, hex('4')), freeze(3, ana, ['101301']), close(4, '2041-01'), erase(5, ana)]
  const state = replay(logged, grafted)
  assert.deepEqual(state.accounts.get('101301'), {
    code: '101301', label: null, committed: { commitment: null, n: 1 }, kind: 'equity', parent: '1013', holder: ana, frozen: true, cash: false,
  })
  assert.deepEqual(state.accounts.get('101302')?.committed, { commitment: '4'.repeat(64), n: 2 })
  assert.equal(state.accounts.get('512')?.cash, true)
  assert.deepEqual([...state.terms.values()], [{ id: 'm-2040-009-1', policy: 'm-2040-009/1', adopted: '2040-05-20' }])
  // The same log folded as `cella.fold_log` does: the founding's carried
  // rows, which replace the fixture's chart, periods and terms, each
  // entry by its fold, then each entry's erasures.
  await db.query('SAVEPOINT carried')
  // A scope whose log begins with this founding: none of the fixture's
  // commitments.
  await db.query(`DELETE FROM cella.commitment WHERE field = 'account.account.label'`)
  await db.query('SELECT cella.fold_carried($1, $2)', [founding.n, { ...(founding.payload.carried as object), sequences: {} }])
  await fold(logged.slice(1))
  // Held as `cella test e2e` holds a scope, by `against`.
  assert.deepEqual(await against(db, state), [])
  await db.query('ROLLBACK TO SAVEPOINT carried')
})
