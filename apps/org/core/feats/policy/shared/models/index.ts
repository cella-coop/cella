export * from './commands.ts'
// The kinds of policy: who may do something, what the legal form gives
// every person, member or employee, what else the coop agreed, and how
// a circle decides.
export type Kind = 'mandate' | 'right' | 'rule' | 'procedure'

export const kinds: { value: Kind; label: string }[] = [
  { value: 'mandate', label: 'Mandate: who may do something' },
  { value: 'right', label: 'Right: what every person, member or employee may do as such' },
  { value: 'rule', label: 'Rule: what else the coop agreed' },
  { value: 'procedure', label: 'Procedure: how a circle decides' },
]

// A value marked in a policy's legal wording, `{rate: 20 %}`: its name,
// its type, as written and typed (an amount in cents, a share in percent,
// a day as YYYY-MM-DD), and which way is stricter, where it says.
export interface Value {
  name: string
  type: 'amount' | 'share' | 'day' | 'number' | 'role' | 'power' | 'text'
  literal: string
  value: string | number
  stricter: 'more' | 'less' | null
}

// A policy as the register keeps it: its id, the action that adopted it
// (`m-2026-013/1`), its circle and kind, its legal wording as it reads and
// as marked, perhaps a friendly one, its values, and its days.
export interface Policy {
  id: string
  circle: string
  kind: Kind
  motion: string
  sentence: string
  legal: string
  friendly: string | null
  values: Value[]
  adopted: string
  applies: string
  ends: string | null
  replaces: string | null
  // The procedure by which alone it is replaced or ended, if it names one.
  protected: string | null
  // The default policy of a legal form it takes, if any, and whether cella
  // has changed that default since, so a motion may take its new wording.
  takes: string | null
  outdated: boolean
}

// What adopting a policy writes, inside the write of the action that
// adopts it.
export interface Adopting {
  circle: string
  kind: Kind
  legal: string
  friendly?: string | null
  motion: string
  n: number
  // The day it applies from, YYYY-MM-DD.
  applies: string
  until?: string | null
  replaces?: string | null
  // The procedure by which alone it is replaced or ended, for a protected
  // policy.
  protected?: string | null
  // The default policy of a legal form it takes, worded and protected as
  // that default reads.
  takes?: string | null
}

// A policy as a generated document reads it: its id, its kind and its
// legal wording as it reads.
export interface Ordered {
  id: string
  kind: Kind
  sentence: string
}

// A default policy of a legal form, as the register offers it: its id
// (`scop-sarl-fr:ordinary`), its form in words (`SCOP SARL, France`), its
// kind, its sentence as it reads, the law it states, if any, and the day
// a coop lawyer reviewed it, if one has.
export interface Default {
  id: string
  form: string
  kind: Kind
  sentence: string
  source: string | null
  reviewed: string | null
}

// Where a default stands in a circle: taken as it reads, taken as it read
// before cella updated it, left by a motion, lapsed by its own until, or
// never taken.
export type Stand = 'taken' | 'updated' | 'left' | 'lapsed' | 'not taken'

// A default of a form the circle took any default of, and where it
// stands there: the policy that takes it, or last took it, and, once
// left, the motion's action that left it, none where it lapsed, and the
// day.
export interface Standing extends Default {
  standing: Stand
  policy: string | null
  leftBy: string | null
  leftOn: string | null
}

// A default a motion left: its id, its form in words, its sentence as it
// reads, the policy that took it and the motion's action that left it.
export interface Left {
  id: string
  form: string
  sentence: string
  policy: string
  action: string
}
export * from './evolve.ts'

// A first policy as the founding motion's action carries it: the
// action's number there, its kind, its legal and friendly wording and the
// procedure protecting it, the founders' terms as they kept or edited
// them, and the default of the form it takes, left out where it takes
// none.
export interface FoundTerms {
  n: number
  kind: Kind
  legal: string
  friendly: string | null
  protected: string | null
  takes?: string
}

// A coop's first policies as its founding adopts them: by the root circle
// that adopts them, the legal form whose defaults they may take, the
// founding motion, the procedure the root decides by, which one of them
// makes, and each policy on the terms the motion's action adopting it
// carries, those taking a default in the form's order.
export interface Found {
  circle: string
  form: string
  motion: string
  procedure: string
  defaults: FoundTerms[]
}

// A policy the founding adopted, on the terms it was adopted on, as its
// entry carries it under `policies` and `policy.fold_founded` adopts it
// again: its id, the motion's action, `m-2026-001/3`, and its hash in hex.
export interface FoundedPolicy {
  policy: string
  circle: string
  kind: Kind
  legal: string
  friendly: string | null
  motion: string
  n: number
  applies: string
  protected: string | null
  takes: string | null
  hash: string
}

// The founding's first policies as it adopted them.
export interface Founded {
  policies: FoundedPolicy[]
}
