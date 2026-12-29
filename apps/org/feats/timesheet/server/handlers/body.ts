import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'
import type { Evolved } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'
import { loading } from './timesheet.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// Saves a record's body: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// The entry is loaded as its saver reads it first, one they cannot read
// refused as one not there. Its `base`, the hash of the saved body the
// browser merged, goes in the payload with `replaced`, the hash of the
// body it replaces, read under the row's lock; the feat's guard refuses
// the save where they differ.
const saving = (input: BodySave, open: Open): Write<BodySaved, Evolved> => {
  let snapshot: unknown = null
  let replaced = ''
  return {
    op: 'timesheet:body:save' satisfies Command,
    request: input,
    load: loading(input.timesheet, open),
    state: async (tx) => {
      const timesheets = open(tx)
      replaced = await timesheets.lock(input.timesheet)
      const saved = await timesheets.save(input.timesheet, input.snapshot)
      if (!saved) {
        throw refusal(`no entry ${input.timesheet}`)
      }
      snapshot = saved.snapshot
      return { timesheet: input.timesheet, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  }
}

// Saves entries' bodies, a call of saves, whole or not (architecture/record-changes.md,
// "Plural calls").
export async function saveBody(items: readonly BodySave[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<BodySaved>> {
  return call(deps, 'timesheet:body:save', atomic(actions['timesheet:body:save'], o.atomic), items.map((i) => saving(i, open)))
}
