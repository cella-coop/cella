import { refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/commands.ts'
import type { Duties, Make, Remade, Remake } from '../../shared/models/circle.ts'
import type { Evolved } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'
import { calling } from './circle.ts'
import { appending } from './evolving.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// A write named for its verb in -ing, as `amending`, is the write itself,
// which a graft may extend in its transaction, as membership-motion keeps
// what a change its motion carried out replaced; the verb writes it, a
// call of items (architecture/record-changes.md, "Plural calls"). Each loads the role it
// names, evolves it by the command's event, judges it and appends it
// (`appending`).

// Makes a role in a circle, or a `*` role every working circle has,
// citing the motion that makes it: its id, which the motion's proposal
// took from its name (`circle.role_key`), its name, duty and cap, holding
// nothing until a motion grants it a mandate. Evolved from none, its
// append inserts it; an id a circle or a role has taken since is refused
// (`circle.free`), never swapped for another. Its entry carries all four.
const making = (input: Make, open: Open): Write<{ role: string }> => {
  const payload = (role: string) => ({ role, circle: input.circle, name: input.name, duty: input.duty, holders: input.holders, motion: input.motion })
  return {
    op: 'circle:role:make' satisfies Command,
    request: input,
    state: async (tx) => {
      const port = open(tx)
      const held = await port.role(input.id)
      const by = await port.by()
      if (held.roles.has(input.id)) {
        throw refusal(`a role ${input.id} is there already, made since the motion gave the new role that id: propose the role again for another`)
      }
      await appending(port, 'circle:role:make', payload(input.id), held, by, `the ${input.id} role`)
      return { role: input.id }
    },
    payload: (v) => payload(v.role),
  }
}

// Makes a role an item, a call of them.
export function makeRole(items: readonly Make[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<{ role: string }>> {
  return calling('circle:role:make', items.map((i) => making(i, open)), deps, o)
}

const duties = ['name', 'duty', 'holders'] as const

// Amends a role, citing the motion that changes it: its name, its duty or
// its cap from the verdict date, a cap given as none lifting it; its id,
// its circle, its tenures and its mandates stay. It loads the role as its
// reader reads it, before the write's transaction, an amendment of none,
// or of one they cannot read, refused there in the same words, and its
// append writes only where the role's terms are still as loaded. Its
// entry carries each term it changed, a cap of none too, and what it was.
export function remaking(input: Remake, open: Open): Write<Remade, Evolved> {
  const given: Duties = Object.fromEntries(
    duties.filter((t) => input[t] !== undefined && (input[t] !== null || t === 'holders')).map((t) => [t, input[t]]),
  )
  const payload = (was: Duties) => ({ role: input.role, ...given, was, motion: input.motion })
  return {
    op: 'circle:role:amend' satisfies Command,
    request: input,
    load: async (db: Db) => {
      const held = await open(db).role(input.role)
      if (!held.roles.has(input.role)) {
        throw refusal(`no role ${input.role}`, 'Amend a role there is.')
      }
      return held
    },
    state: async (tx, _, held) => {
      const port = open(tx)
      const by = await port.by()
      const role = held.roles.get(input.role)!
      const was: Duties = Object.fromEntries(Object.keys(given).map((t) => [t, role[t as keyof Duties] ?? null]))
      await appending(port, 'circle:role:amend', payload(was), held, by, `the ${input.role} role`)
      return { role: input.role, was }
    },
    payload: (v) => payload(v.was),
  }
}

// Amends a role an item, a call of them.
export function amendRole(items: readonly Remake[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Remade>> {
  return calling('circle:role:amend', items.map((i) => remaking(i, open)), deps, o)
}
