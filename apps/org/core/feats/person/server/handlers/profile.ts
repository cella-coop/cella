import { atomic, call, erasure, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import { evolve, type Evolved } from '../../shared/models/evolve.ts'
import type { Forget, Profile, Profiled } from '../../shared/models/person.ts'
import type { Open } from '../ports/index.ts'
import { erasing, known, ownDetails, ownProfile } from '../../shared/models/rules.ts'
import { decided, evolved, pending, refusing } from './evolved.ts'

type Command = keyof typeof actions

// The fields a profile sets, in a fixed order.
const columns = ['name', 'email', 'phone'] as const

// Sets the given fields of a person's profile. Load: another's profile
// refused in `person.own_profile`'s words, then the person as the actor
// reads them, before the write's transaction, a person the coop does not
// know, or one the actor cannot read, refused in the same words; then
// the person again and the verdict date, on the write's transaction,
// which no version guards. Decide: the profile read as the event its
// entry will be, evolved on the person, a name taken away refused, and
// judged by person's rules. Append: the fields set. The log commits to
// each value under a fresh salt, the value itself in the vault.
const profiling = (input: Profile, actor: string, open: Open): Write<Profiled, Evolved> => {
  const op = 'person:person:profile' satisfies Command
  const fields = columns.filter((c) => input[c] !== undefined)
  const given = Object.fromEntries(fields.map((c) => [c, input[c]]))
  return {
    op,
    request: input,
    load: async (db) => {
      if (input.person !== actor) {
        throw refusing(ownProfile, { person: input.person, actor })
      }
      return named(await open(db).load({ person: input.person }), input.person, actor)
    },
    state: async (tx) => {
      const people = open(tx)
      const state = named(await people.load({ person: input.person }), input.person, actor)
      const today = await people.today()
      const payload = { person: input.person, fields, values: Object.fromEntries(fields.map((c) => [c, pending(input[c])])) }
      const next = evolved(state, { op, actor, date: today, payload }).people.get(input.person)!
      decided(op, { person: next.address, actor })
      if (!(await people.profile(next, given))) {
        throw refusal('the person moved on since they were read')
      }
      return { person: input.person, fields: [...fields] }
    },
    payload: (v) => ({
      person: v.person,
      fields: [...v.fields],
      values: Object.fromEntries(fields.map((c) => [c, personal(`person.person.${c}`, input.person, input[c] ?? null)])),
    }),
  }
}

// The state loaded, where it holds the person named, refused where it does
// not, as one the coop does not know.
const named = (state: Evolved, person: string, actor: string): Evolved => {
  if (!state.people.has(person)) {
    throw refusing(known, { person: null, actor })
  }
  return state
}

// Sets people's profiles, a call of them, each its own.
export function profile(items: readonly Profile[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Profiled>> {
  const op = 'person:person:profile'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => profiling(i, deps.actor, open)))
}

// A person erases their own contact details. Load: anyone else's refused
// in `person.forgets`' words, then the person as the actor reads them,
// before the write's transaction. Decide: by person's rules. Evolve:
// their email and phone erased from what was loaded. Append: nothing of
// its own, since the notary deletes them from the vault and redacts them
// here as it settles.
const forgetting = (input: Forget, actor: string, open: Open): Write<{ person: string }, Evolved> => {
  const op = 'person:person:forget' satisfies Command
  return {
    op,
    request: input,
    load: async (db) => {
      if (!input.person) {
        throw refusing(erasing, { subject: null, actor })
      }
      if (input.person !== actor) {
        throw refusing(ownDetails, { subject: input.person, actor })
      }
      return open(db).load({ person: input.person })
    },
    state: async (_, __, state) => {
      evolve(state, { type: 'erased', n: 0, subject: input.person, classes: ['contact'] })
      decided(op, { subject: input.person, actor })
      return { person: input.person }
    },
    payload: (v) => ({ person: v.person, erasure: erasure(v.person, ['contact']) }),
  }
}

// Erases people's contact details, a call of erasures, each its own.
export function forget(items: readonly Forget[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<{ person: string }>> {
  const op = 'person:person:forget'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => forgetting(i, deps.actor, open)))
}
