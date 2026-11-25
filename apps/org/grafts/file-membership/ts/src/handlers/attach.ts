import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import { committed, request, storing } from '@cella/org-file/api'
import type { Stored } from '@cella/org-file/models'
import type { actions } from '../models/actions.ts'
import type { Attach, Attached } from '../models/record.ts'

const op = 'file-membership:member:attach' satisfies keyof typeof actions

// Files a record for a member in one write: the file stored about them, of
// class profile, and kept on their file. The log commits to its name and
// BLAKE3; `file_membership.files` checks the rest. It names the member's
// circle, which the guards read.
export async function attach(input: Attach, deps: Deps): Promise<Outcome<(typeof actions)[typeof op], Attached & { circle?: string }>> {
  let stored: Stored | null = null
  return write(deps, {
    op,
    request: { member: input.member, file: request(input.file) },
    state: async (tx) => {
      stored = await storing(tx, { ...input.file, class: 'profile', subject: input.member }, deps.actor)
      await tx.query('INSERT INTO file_membership.record (member, file) VALUES ($1, $2)', [input.member, stored.file])
      const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM membership.member WHERE address = $1', [input.member])
      return { member: input.member, file: stored.file, ...rows[0] }
    },
    payload: (v) => ({ ...(stored ? committed(stored, input.file.name) : {}), member: v.member, ...(v.circle === undefined ? {} : { circle: v.circle }) }),
  })
}
