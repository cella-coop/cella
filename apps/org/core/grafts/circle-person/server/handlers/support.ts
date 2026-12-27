import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { words } from '@cella/org-models'
import { actions, type Support, type Unsupport } from '../../shared/models/commands.ts'
import { evolve, event, holds, none, supportKey, versions, type SupportMandate } from '../../shared/models/evolve.ts'
import { held as unheld, sound } from '../../shared/models/rules.ts'
import type { OpenSupports } from '../ports/index.ts'

// What each write logs: the circle the role is held in, which the
// authority reads as the entry's owning circle, the person, the role and
// the motion it cites; a grant's organisation and end beside them.
export interface Logged {
  circle: string
  person: string
  role: string
  motion: string
  organisation?: string
  until?: string
}

// Evolves the support mandate loaded by the event the write is, on the
// verdict date, and appends what evolve leaves.
const evolved = (was: SupportMandate | null, op: keyof typeof actions, today: string, payload: Record<string, unknown>): SupportMandate => {
  const e = event({ n: 0, op, actor: '', date: today, payload, v: versions })!
  const key = supportKey(payload as { person: string; circle: string; role: string })
  return evolve({ ...none(), supports: new Map(was ? [[key, was]] : []) }, e).supports.get(key)!
}

// Loads, evolves and appends (architecture/code.md, "Handlers") each of the
// two: the support mandate of the person in the circle and role loaded; a
// grant on terms the notary would refuse refused before anything is
// written, by the same SQL (`circle_person.support_flaw`), and an end of
// one that does not hold; the write read as its domain event and evolved
// on what was loaded; and what evolve leaves appended, a grant refused
// where the person holds support in another circle or role after all.
// The load takes the person's lock, so two grants at once take turns.
// That the motion it cites carries it is membership-motion's to judge,
// and that it stands as its entry says, `circle_person.supports` and
// `unsupports`.
const held = (input: Unsupport) => ({ circle: String(input.circle ?? ''), person: String(input.person ?? ''), role: String(input.role ?? ''), motion: String(input.motion ?? '') })

const granting = (input: Support, open: OpenSupports): Write<Logged> => ({
  op: 'circle-person:support:grant',
  request: input,
  state: async (tx) => {
    const port = open(tx)
    const terms = { ...held(input), organisation: String(input.organisation ?? '').trim(), until: String(input.until ?? '').trim() }
    const { support, today } = await port.load(terms.person, terms.circle, terms.role)
    const flaw = await port.flaw(terms.circle, terms.person, terms.role, terms.until)
    if (flaw) {
      const { reason, fix } = words(sound, { flaw })
      throw refusal(reason, fix)
    }
    if (!terms.organisation) {
      throw refusal('support is held for a support organisation: name it')
    }
    if (!(await port.put(evolved(support, 'circle-person:support:grant', today, terms)))) {
      const found = (await port.flaw(terms.circle, terms.person, terms.role, terms.until)) ?? 'a person holds one support mandate at a time, and the one named holds one in another circle or role: a motion ending it, or its day passing, would allow this one'
      const { reason, fix } = words(sound, { flaw: found })
      throw refusal(reason, fix)
    }
    return terms
  },
  payload: (v) => ({ ...v }),
})

const ending = (input: Unsupport, open: OpenSupports): Write<Logged> => ({
  op: 'circle-person:support:end',
  request: input,
  state: async (tx) => {
    const port = open(tx)
    const ends = held(input)
    const { support, today } = await port.load(ends.person, ends.circle, ends.role)
    if (!holds(support, today)) {
      const { reason, fix } = words(unheld, { ...ends, day: today })
      throw refusal(reason, fix)
    }
    await port.put(evolved(support, 'circle-person:support:end', today, ends))
    return ends
  },
  payload: (v) => ({ ...v }),
})

// Grants support mandates, or ends them, each by the motion it cites, a
// call of them standing or falling whole, as their labels declare.
export function grant(items: readonly Support[], deps: Deps, open: OpenSupports, o: { atomic?: boolean } = {}): Promise<Called<Logged>> {
  const op = 'circle-person:support:grant'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => granting(i, open)))
}

export function end(items: readonly Unsupport[], deps: Deps, open: OpenSupports, o: { atomic?: boolean } = {}): Promise<Called<Logged>> {
  const op = 'circle-person:support:end'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => ending(i, open)))
}
