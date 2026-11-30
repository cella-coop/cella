import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'

type Action = keyof typeof actions

// Saves a record's body: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// Its `base`, the hash of the saved body the browser merged, goes in the
// payload with `replaced`, the hash of the body it replaces, read under
// the row's lock; the feat's guard refuses the save where they differ.
export async function saveBody(input: BodySave, deps: Deps): Promise<Outcome<(typeof actions)['expense:body:save'], BodySaved>> {
  let snapshot: unknown = null
  let replaced = ''
  return write(deps, {
    op: 'expense:body:save' satisfies Action,
    request: input,
    state: async (tx) => {
      const held = await tx.query<{ replaced: string }>(
        `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM expense.expense WHERE id = $1 FOR UPDATE`,
        [input.expense],
      )
      replaced = held.rows[0]?.replaced ?? ''
      const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
        `UPDATE expense.expense SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('expense.expense', 'id', id::text, body) AS snapshot`,
        [input.expense, input.snapshot],
      )
      if (!rows[0]) {
        throw new Error(`no record ${input.expense}`)
      }
      snapshot = rows[0].snapshot
      return { expense: input.expense, circle: rows[0].circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  })
}
