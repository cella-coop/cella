import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Evolved } from '../../shared/models/evolve.ts'
import type { Disclose } from '../../shared/models/person.ts'
import { ownFigures } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'
import { decided, evolved, refusing } from './evolved.ts'

type Command = keyof typeof actions

// A person opts their own figures in or out of open books' disclosure
// rule, which then binds them though they stood outside the electorate of
// the motion that adopted it (circle's open books). Load: anyone else's
// refused in `person.own_disclosure`'s words, an agent's for its
// operator as anyone's, then the person as the actor reads them, before
// the write's transaction; then the person again and the verdict date, on
// the write's transaction, which no version guards. Decide: the
// disclosure read as the event its entry will be, evolved on the person,
// and judged by person's rules. Append: the flag set. The entry carries
// the flag and no figure.
const disclosing = (input: Disclose, actor: string, open: Open): Write<Disclose, Evolved> => {
  const op = 'person:person:disclose' satisfies Command
  const discloses = input.discloses === true
  return {
    op,
    request: input,
    load: async (db) => {
      if (input.person !== actor) {
        throw refusing(ownFigures, { person: input.person ?? null, actor })
      }
      return here(await open(db).load({ person: input.person }), input.person)
    },
    state: async (tx) => {
      const people = open(tx)
      const state = here(await people.load({ person: input.person }), input.person)
      const today = await people.today()
      const next = evolved(state, { op, actor, date: today, payload: { person: input.person, discloses } }).people.get(input.person)!
      decided(op, { person: next.address, actor })
      if (!(await people.disclose(next))) {
        throw refusal('the person moved on since they were read')
      }
      return { person: input.person, discloses }
    },
    payload: (v) => ({ person: v.person, discloses: v.discloses }),
  }
}

// The state loaded, where it holds the person named, refused where it
// does not, as one the coop does not know.
const here = (state: Evolved, person: string): Evolved => {
  if (!state.people.has(person)) {
    throw refusal('no such person', 'Name a person the coop knows.')
  }
  return state
}

// Sets whether people's own figures follow open books' disclosure rule, a
// call of them, each its own.
export function disclose(items: readonly Disclose[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Disclose>> {
  const op = 'person:person:disclose'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => disclosing(i, deps.actor, open)))
}
