import type { Db } from '@cella/org-db'
import type { Alg, Founded as PersonFounded } from '@cella/org-person/models'
import type { Founded as CircleFounded } from '@cella/org-circle/models'
import type { Founded as PolicyFounded } from '@cella/org-policy'
import type { Founded as MembershipFounded } from '@cella/org-membership/models'
import type { Carried as Action, Founded as MotionFounded, Stance } from '@cella/org-motion/models'
import type { Granted } from '@cella/org-graft-circle-policy/models'
import type { templates } from '@cella/org-motion/models'

// A founder as the founding brings them in: by the address they sign
// with and their name, the one device they sign with, its public key in
// hex, its algorithm and label, and the shares they hold from the
// founding day.
export interface Founder {
  address: string
  name: string
  key: string
  alg: Alg
  label: string
  shares: number
}

// A coop as it is founded from its terms: the legal form it chose, by
// its id in the register (`scop-sarl-fr`); the template its founding
// motion started from, if any, as the motion feat's generator names it,
// its version, parameters and hash, the parameters naming that same
// form; its founding motion, by its id (`m-2026-001`), the year's first;
// where the founding came from; its founders; its root, the one
// assembly, by the id, display name and purpose its founders set and the
// procedure it decides by; and what its founding motion decides, in the
// founders' words: its title, its text, its actions, each policy taking a
// default of the form, in the form's order, as the founders kept or
// struck them, and each founder's stance; and, by a circle the founding
// motion makes beside the root, the founders seated in it, every founder
// where it names none. The founding writes it by each slice's own part
// of a founding.
export interface Composing {
  form: string
  template?: templates.Started | null
  motion: string
  from: string
  founders: Founder[]
  root: { circle: string; name: string; purpose: string; procedure: string }
  decides: { title: string; body: string; actions: Action[]; stances: { member: string; stance: Stance }[] }
  seated?: Record<string, string[]>
}

// A mock coop as it is founded with the state it held before its log:
// the legal form it chose; the template it started from, if any; its
// founding motion, by its id, the root's motion its founders decided,
// which adopts the form's defaults; and `load`, which writes its
// founders, their devices and memberships, its root circle and their
// seats, that motion with their stances and the policies it adopts, and
// everything since, inside the write's transaction, and answers how many
// rows of each kind it wrote. `from` names where the founding came from,
// such as a fixture.
export interface Carrying {
  form: string
  template?: templates.Started | null
  motion: string
  from: string
  load: (tx: Db) => Promise<Record<string, number>>
}

// A coop's founding: from its terms, or carrying a mock coop's state.
export type Founding = Composing | Carrying

// What a founding carries of the slices' own parts, each as that slice's
// part of a founding wrote it; and what circle-policy granted of each
// first policy, by the policy, in the motion's order.
export interface Parts {
  person: PersonFounded
  circle: CircleFounded
  policy: PolicyFounded
  membership: MembershipFounded
  motion: MotionFounded
  'circle-policy': ({ policy: string } & Granted)[]
}

// A coop as it was founded from its terms: the legal form it chose, the
// template it started from or none, its founding motion, where the
// founding came from, and what each slice's part wrote.
export interface Composed {
  form: string
  template: templates.Started | null
  motion: string
  from: string
  parts: Parts
}

// A mock coop as it was founded: the legal form it chose, the template
// it started from or none, its founding motion, where the founding came
// from, how many rows of each kind it wrote, and the rows it carries:
// each state table's, by its name, a personal value marked for the
// vault, and the value each sequence reached (`cella.carry`); and the
// Refs of the records it carries in, read from those rows, as an entry's
// `refs` states them (`cella.carried_refs`).
export interface Carried {
  form: string
  template: templates.Started | null
  motion: string
  from: string
  founded: Record<string, number>
  carried: { tables: { table: string; rows: Record<string, unknown>[] }[]; sequences: Record<string, number> }
  refs: { from: string; role: string; to: string[] }[]
}

// A coop as it was founded.
export type Founded = Composed | Carried
