import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../models/actions.ts'
import type { Marked, Read } from '../models/reading.ts'

const op = 'document-membership:version:read' satisfies keyof typeof actions

// Marks a version read by the member, on the verdict date; marking it
// again keeps the first day. `document_membership.reads` refuses anyone's but
// the actor's own, and a version that does not exist, which is refused in
// its words before anything is written. The payload names the version's
// circle, which the guards read.
export async function read(input: Read, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Marked & { circle: string }>> {
  return write(deps, {
    op,
    request: input,
    state: async (tx) => {
      const at = await tx.query<{ circle: string }>('SELECT circle FROM document.version WHERE id = $1', [input.version])
      if (!at.rows[0]) {
        throw refusal(`no version ${input.version}`)
      }
      const { rows } = await tx.query<{ read: string }>(
        `INSERT INTO document_membership.reading (version, member, read) VALUES ($1, $2, cella.verdict_date())
         ON CONFLICT (version, member) DO UPDATE SET read = document_membership.reading.read
         RETURNING to_char(read, 'YYYY-MM-DD') AS read`,
        [input.version, input.member],
      )
      return { ...input, read: rows[0].read, circle: at.rows[0].circle }
    },
    payload: (v) => ({ ...v }),
  })
}
