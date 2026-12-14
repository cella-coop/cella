import { atomic, call, erasure, personal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/actions.ts'
import type { Forget, Profile, Profiled } from '../../shared/models/person.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions

// The fields a profile sets, in a fixed order.
const columns = ['name', 'email', 'phone'] as const

// Sets the given fields of a person's profile. `person.own_profile`
// refuses anyone but the person; the log commits to each value under a
// fresh salt, the value itself in the vault.
const profiling = (input: Profile, open: Open): Write<Profiled> => {
  const fields = columns.filter((c) => input[c] !== undefined)
  return {
    op: 'person:person:profile' satisfies Action,
    request: input,
    state: async (tx) => {
      await open(tx).profile(input.person, Object.fromEntries(fields.map((c) => [c, input[c]])))
      return { person: input.person, fields: [...fields] }
    },
    payload: (v) => ({
      person: v.person,
      fields: [...v.fields],
      values: Object.fromEntries(fields.map((c) => [c, personal(`person.person.${c}`, input.person, input[c] ?? null)])),
    }),
  }
}

// Sets people's profiles, a call of them, each its own.
export function profile(items: readonly Profile[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Profiled>> {
  const op = 'person:person:profile'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => profiling(i, open)))
}

// A person erases their own contact details, which the notary deletes
// from the vault and redacts here; `person.forgets` refuses anyone else's.
const forgetting = (input: Forget): Write<{ person: string }> => ({
  op: 'person:person:forget' satisfies Action,
  request: input,
  state: async () => ({ person: input.person }),
  payload: (v) => ({ person: v.person, erasure: erasure(v.person, ['contact']) }),
})

// Erases people's contact details, a call of erasures, each its own.
export function forget(items: readonly Forget[], deps: Deps, o: { atomic?: boolean } = {}): Promise<Called<{ person: string }>> {
  const op = 'person:person:forget'
  return call(deps, op, atomic(actions[op], o.atomic), items.map(forgetting))
}
