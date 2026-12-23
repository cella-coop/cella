import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { BodySaveTerms, BodySavedTerms } from '../../shared/models/body-terms.ts'
import type { Held, Open } from '../ports/index.ts'

type Command = keyof typeof actions

// One record's save: the merged snapshot an editor's browser signs,
// with who contributed since the last save, each of whom the feat's
// guard asks holds `discuss` in the record's circle, as the saver must.
// The record is loaded as its saver reads it first, one they cannot read
// refused as one not there. Its `base`, the hash of the saved body the
// browser merged, goes in the payload with `replaced`, the hash of the
// body it replaces, read under the row's lock; the feat's guard refuses
// the save where they differ.
// It reaches the database only through the Returns port.
const saving = (input: BodySaveTerms, open: Open): Write<BodySavedTerms, Held> => {
  let snapshot: unknown = null
  let replaced = ''
  return {
    op: 'returns:body:save-terms' satisfies Command,
    request: input,
    load: async (db) => {
      const held = await open(db).loadBodied('terms', input.terms)
      if (!held) {
        throw refusal(`no terms ${input.terms}`)
      }
      return held
    },
    state: async (tx) => {
      const returns = open(tx)
      replaced = await returns.lock('terms', input.terms)
      const saved = await returns.save('terms', input.terms, input.snapshot)
      if (!saved) {
        throw refusal(`no terms ${input.terms}`)
      }
      snapshot = saved.snapshot
      return { terms: input.terms, circle: saved.circle }
    },
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  }
}

// Saves records' bodies, a call of saves, whole or not.
export async function saveBodyTerms(items: readonly BodySaveTerms[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<BodySavedTerms>> {
  const op = 'returns:body:save-terms'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => saving(i, open)))
}
