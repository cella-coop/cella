import type { Db } from '@cella/org-db'
import type { Link } from '../../../shared/models/evolve.ts'
import type { Books, By, Open, Row } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Books port over `returns_transaction.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Books => ({
  async load(distribution) {
    const { rows } = await tx.query<{ lines: Row[]; linked: Link[] } & By>(
      `SELECT coalesce((SELECT json_agg(json_build_object('account', l.account, 'side', l.side, 'cents', l.cents::text) ORDER BY l.n)
                        FROM returns_transaction.lines($1) WITH ORDINALITY l (account, side, cents, n)), '[]') AS lines,
         coalesce((SELECT json_agg(json_build_object('distribution', d.distribution, 'entry', d.entry))
                   FROM returns_transaction.distribution d WHERE d.distribution = $1), '[]') AS linked,
         ${by}`,
      [distribution],
    )
    const { lines, linked, actor, today } = rows[0]
    return { lines, linked: new Map(linked.map((l) => [l.distribution, l])), by: { actor, today } }
  },

  async append(next) {
    const { rowCount } = await tx.query(
      `INSERT INTO returns_transaction.distribution (distribution, entry) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [next.distribution, next.entry],
    )
    return rowCount === 1
  },
})
