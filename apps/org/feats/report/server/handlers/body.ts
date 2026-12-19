import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'
import type { Loaded, Open } from '../ports/index.ts'

type Command = keyof typeof actions

// One record's save: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// The report is loaded as its saver reads it first, one they cannot read
// refused as one not there. Its `base`, the hash of the saved body the
// browser merged, goes in the payload with `replaced`, the hash of the
// body it replaces, read under the row's lock; the feat's guard refuses
// the save where they differ.
const saving = (input: BodySave, open: Open): Write<BodySaved, Loaded> => {
  let snapshot: unknown = null
  let replaced = ''
  return {
    op: 'report:body:save-body' satisfies Command,
    request: input,
    load: async (db) => {
      const report = await open(db).load(input.report)
      if (!report) {
        throw refusal(`no report ${input.report}`)
      }
      return report
    },
    state: async (tx) => {
      const reports = open(tx)
      replaced = await reports.lock(input.report)
      const saved = await reports.body(input.report, input.snapshot)
      if (!saved) {
        throw refusal(`no report ${input.report}`)
      }
      snapshot = saved.snapshot
      return { report: input.report, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  }
}

// Saves records' bodies, a call of saves, all or nothing.
export async function saveBody(items: readonly BodySave[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<BodySaved>> {
  const op = 'report:body:save-body'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => saving(i, open)))
}
