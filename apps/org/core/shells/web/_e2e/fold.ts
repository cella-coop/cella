// The fold, as the scenarios run it: `cella fold` of a database's log
// into a fresh one beside it, and the rows of every state table of each,
// as the state hash reads them, to compare the two whole where a scenario
// writes only slices that fold (architecture.md, "Folds").
import pg from 'pg'
import { against, logged } from '@cella/org-expense/api'
import { base } from '@cella/org-db'
import { replay } from '@cella/org-expense/models'
import { cella } from './cluster.ts'

// Folds `db`'s log into `<db>_fold` and compares the folded slices; what
// `cella fold` printed.
export function folded(db: string): string {
  return cella(['fold', db, '--into', `${db}_fold`, '--compare'])
}

// Each state table of `db` with a digest of its rows, by the table's
// name, the folded slices' and the others' alike.
export async function tables(db: string): Promise<Record<string, string>> {
  const c = new pg.Client({ database: db })
  await c.connect()
  try {
    const { rows } = await c.query<{ tab: string; rows: string }>(
      `SELECT tab, md5(string_agg(r, E'\\n' ORDER BY r COLLATE "C")) AS rows
       FROM cella.state_rows(ARRAY(SELECT DISTINCT schema FROM cella.state)) GROUP BY tab`,
    )
    return Object.fromEntries(rows.map((r) => [r.tab, r.rows]))
  } finally {
    await c.end()
  }
}

// Drops the database `folded` made.
export async function unfold(db: string): Promise<void> {
  const c = new pg.Client()
  await c.connect()
  await c.query(`DROP DATABASE IF EXISTS ${c.escapeIdentifier(`${db}_fold`)} WITH (FORCE)`)
  await c.end()
}

// Replay equality (architecture.md, "Replay equality"): expense's state
// evolved from `db`'s log and compared, row for row, with its fold,
// `into`, `<db>_fold` as `folded` makes it unless named: how many
// expenses it evolved, and each way the fold differs.
export async function evolved(db: string, into = `${db}_fold`): Promise<{ expenses: number; differ: string[] }> {
  const source = new pg.Client({ database: db })
  const fold = new pg.Client({ database: into })
  try {
    await source.connect()
    await fold.connect()
    const state = replay(await logged(source), base)
    return { expenses: state.size, differ: await against(fold, state) }
  } finally {
    await Promise.allSettled([source.end(), fold.end()])
  }
}
