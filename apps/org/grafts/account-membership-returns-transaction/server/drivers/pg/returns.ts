import { whole, type Db } from '@cella/org-db'
import type { Employed, Figure, Movement, Owed } from '../../../shared/models/returns.ts'

// What each worker's part became once it was distributed, for each
// statement of the ids it reads, in their order: the shares it bought
// and the cash it left, and the lines of their capital account with the
// balance after each; none for a statement not yet distributed.
export async function employed(db: Db, statements: readonly string[]): Promise<(Employed | null)[]> {
  const { rows } = await db.query<{ id: string; part: string; worker: string; shares: number | null; capital: string | null; until: string | null; account: string | null; entry: string | null }>(
    `SELECT s.id, s.amount AS part, s.worker, c.shares, cella.minor(c.amount) AS capital, to_char(c.until, 'YYYY-MM-DD') AS until, c.account, c.entry
     FROM returns.statement s
     JOIN returns.distribution d ON d.id = s.distribution AND d.distributed IS NOT NULL
     LEFT JOIN account_membership_returns_transaction.credit c ON c.distribution = s.distribution AND c.member = s.worker
     WHERE s.id = ANY($1::text[])`,
    [statements],
  )
  const lines = await db.query<Movement & { worker: string }>(
    `SELECT a.holder AS worker, l.entry || '/' || l.n AS id, l.entry, to_char(e.date, 'YYYY-MM-DD') AS date, e.label, l.side, cella.minor(l.amount) AS amount,
       sum(CASE l.side WHEN 'credit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END)
         OVER (PARTITION BY a.holder ORDER BY e.date, l.entry, l.n) AS balance
     FROM transaction.line l
     JOIN transaction.entry e ON e.id = l.entry
     JOIN account.account a ON a.code = l.account AND a.parent = account.code('paid-capital') AND a.holder = ANY($1::text[])
     ORDER BY e.date, l.entry, l.n`,
    [[...new Set(rows.map((r) => r.worker))]],
  )
  return statements.map((statement) => {
    const s = rows.find((r) => r.id === statement)
    if (!s) {
      return null
    }
    const capital = whole(s.capital ?? 0)
    return {
      part: whole(s.part),
      shares: s.shares ?? 0,
      capital,
      cash: whole(s.part) - capital,
      until: s.until,
      account: s.account,
      entry: s.entry,
      movements: lines.rows.filter((l) => l.worker === s.worker).map(({ worker: _, ...l }) => ({ ...l, amount: whole(l.amount), balance: whole(l.balance) })),
    }
  })
}

// The figures of each distributed year a SCOP reports to its federation,
// for each distribution of the ids it reads, in their order, from the
// books and the members. The surplus and its split answer to loi n°
// 78-763, art. 33, the work share's division and what it employs in shares
// to the Code du travail; which figures the CG SCOP's annual return and its
// cooperative review ask for was not verified against their forms, and
// the employees' hold on the capital not against the article that sets it.
// They are the coop's, which `federation` sums whole for every reader.
export async function figures(db: Db, distributions: readonly string[]): Promise<Figure[][]> {
  const { rows } = await db.query<Record<string, string | null>>(
    'SELECT x.id AS of, f.* FROM unnest($1::text[]) AS x(id), LATERAL account_membership_returns_transaction.federation(x.id) f',
    [distributions],
  )
  return distributions.map((d) => {
    const r = rows.find((x) => x.of === d)
    return r ? figured(r) : []
  })
}

// A year's figures, from its row of `federation`.
function figured(r: Record<string, string | null>): Figure[] {
  const n = (k: string) => whole(r[k] ?? 0)
  const art33 = 'loi n° 78-763, art. 33'
  const unverified = 'asked for by the federation: not verified against its forms'
  return [
    { id: 'surplus', label: 'Net surplus', value: n('surplus'), unit: 'cents', source: art33, verified: true },
    { id: 'legal', label: 'To the legal reserve', value: n('legal'), unit: 'cents', source: `${art33}, 1°`, verified: true },
    { id: 'development', label: 'To the development fund', value: n('development'), unit: 'cents', source: `${art33}, 2°`, verified: true },
    { id: 'work', label: 'Work share', value: n('work'), unit: 'cents', source: `${art33}, 3°`, verified: true },
    { id: 'interest', label: 'Interest on capital', value: n('interest'), unit: 'cents', source: `${art33}, 4°; loi n° 47-1775, art. 14`, verified: true },
    { id: 'workers', label: 'Workers sharing the work share', value: n('workers'), unit: 'count', source: `${art33}, 3°; BOI-BIC-PTP-10-30, § 90`, verified: true },
    { id: 'associates_sharing', label: 'Of whom associates', value: n('associates_sharing'), unit: 'count', source: 'Code du travail, art. R3323-11', verified: true },
    { id: 'employed', label: 'Work share employed in shares', value: n('employed'), unit: 'cents', source: 'Code du travail, art. R3323-11', verified: true },
    { id: 'shares', label: 'Shares issued from the work share', value: n('shares'), unit: 'count', source: 'Code du travail, art. R3323-11', verified: true },
    { id: 'until', label: 'Those shares blocked until', value: r.until, unit: 'date', source: 'Code du travail, art. L3324-10', verified: true },
    { id: 'cash', label: 'Work share owed in cash', value: n('work') - n('employed'), unit: 'cents', source: 'Code du travail, art. L3324-10', verified: true },
    { id: 'reserve', label: 'Legal reserve after the distribution', value: n('reserve'), unit: 'cents', source: `${art33}, 1°`, verified: true },
    { id: 'highest', label: 'Highest capital reached', value: n('highest'), unit: 'cents', source: `${art33}, 1°`, verified: true },
    { id: 'associates', label: 'Associates today', value: n('associates'), unit: 'count', source: unverified, verified: false },
    { id: 'capital', label: 'Capital subscribed today', value: n('capital'), unit: 'cents', source: unverified, verified: false },
    {
      id: 'employee_capital',
      label: 'Capital held by associates employed',
      value: n('capital') ? Math.round((n('employee_capital') * 10000) / n('capital')) / 100 : 0,
      unit: 'percent',
      source: 'at least 51 % (justice.fr); its article unverified',
      verified: false,
    },
  ]
}


// Each member's statements, the latest year first, for each member of the
// ids it reads, in their order, and for the member alone: a member's part
// of the work share is payroll, theirs to see on their own page; finance
// reads every statement in the collection. What a part employs in shares
// and pays is what was credited once it is distributed, and what the
// terms give it today until then.
export async function owed(db: Db, members: readonly string[], actor: string | null): Promise<Owed[][]> {
  const own = members.filter((m) => m === actor)
  const { rows } = own.length
    ? await db.query<Owed & { worker: string }>(
      `SELECT s.worker, s.distribution || ':' || s.worker AS id, s.distribution, s.year, s.part,
         coalesce(c.shares, s.shares) AS shares, coalesce(cella.minor(c.amount), s.capital) AS capital,
         s.part - coalesce(cella.minor(c.amount), s.capital) AS cash, d.distributed IS NOT NULL AS distributed
       FROM account_membership_returns.split s
       JOIN returns.distribution d ON d.id = s.distribution
       LEFT JOIN account_membership_returns_transaction.credit c ON c.distribution = s.distribution AND c.member = s.worker
       WHERE s.worker = ANY($1::text[]) ORDER BY s.year DESC`,
      [own],
    )
    : { rows: [] }
  return members.map((member) =>
    member === actor ? rows.filter((r) => r.worker === member).map(({ worker: _, ...r }) => ({ ...r, part: whole(r.part), capital: whole(r.capital), cash: whole(r.cash) })) : [])
}
