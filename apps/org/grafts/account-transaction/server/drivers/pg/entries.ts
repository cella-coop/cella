import type { Db } from '@cella/org-db'
import type { By, Entries, Open } from '../../ports/index.ts'

// The Entries port over `transaction.entries`, on a write's transaction:
// who writes as the write's transaction reads it (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
export const postgres: Open = (tx: Db): Entries => ({
  async load(entry) {
    const { rows } = await tx.query<{ circle: string | null; date: string | null } & By>(
      `SELECT (SELECT e.circle FROM transaction.entries e WHERE e.id = $1) AS circle,
              (SELECT to_char(e.date, 'YYYY-MM-DD') FROM transaction.entries e WHERE e.id = $1) AS date,
              coalesce(current_setting('cella.actor', true), '') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`,
      [entry],
    )
    const { circle, date, actor, today } = rows[0]
    return { circle: circle ?? undefined, date, by: { actor, today } }
  },
})
