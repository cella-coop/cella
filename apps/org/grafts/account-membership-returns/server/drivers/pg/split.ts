import type { Db } from '@cella/org-db'
import type { Named, Statutes } from '../../../shared/models/split.ts'

// Whose each statement is, by name, when the worker is a member, for
// each of the statements it reads, in their order.
export async function named(db: Db, statements: readonly string[]): Promise<(Named | null)[]> {
  const { rows } = await db.query<Named & { statement: string }>(
    `SELECT s.id AS statement, m.address AS member, mp.name FROM returns.statement s JOIN (membership.roster m JOIN person.person mp ON mp.address = m.address) ON m.address = s.worker WHERE s.id = ANY($1::text[])`,
    [statements],
  )
  const by = new Map(rows.map(({ statement, ...r }) => [statement, r]))
  return statements.map((id) => by.get(id) ?? null)
}

// The work share's terms governing the scope's year.
export async function statutes(db: Db): Promise<Statutes | null> {
  const { rows } = await db.query<Statutes>(
    `SELECT t.id AS terms, t.salary::float8 AS salary, t.hours::float8 AS hours, t.equal::float8 AS equal, t.capital::float8 AS capital
     FROM returns.adopted t WHERE t.id = returns.terms_for(extract(year FROM cella.verdict_date())::integer)`,
  )
  return rows[0] ?? null
}
