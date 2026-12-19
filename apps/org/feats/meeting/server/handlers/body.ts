import { atomic, call, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'
import { known } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'
import { loading, refusing } from './meeting.ts'

type Command = keyof typeof actions

// One record's save: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// The meeting is loaded as its saver reads it first, one they cannot
// read refused as one not there. Its `base`, the hash of the saved body
// the browser merged, goes in the payload with `replaced`, the hash of
// the body it replaces, read under the row's lock; the feat's guard
// refuses the save where they differ.
const saving = (input: BodySave, open: Open): Write<BodySaved> => {
  let snapshot: unknown = null
  let replaced = ''
  return {
    op: 'meeting:body:save' satisfies Command,
    request: input,
    load: loading(input.meeting, open),
    state: async (tx) => {
      const meetings = open(tx)
      replaced = await meetings.lock(input.meeting)
      const saved = await meetings.body(input.meeting, input.snapshot)
      if (!saved) {
        throw refusing(known, { named: input.meeting })
      }
      snapshot = saved.snapshot
      return { meeting: input.meeting, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  }
}

// Saves records' bodies, a call of saves, all or nothing.
export async function saveBody(items: readonly BodySave[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<BodySaved>> {
  const op = 'meeting:body:save'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => saving(i, open)))
}
