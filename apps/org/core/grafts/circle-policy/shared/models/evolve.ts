import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Circle-policy's state evolved from its own domain events (architecture/record-changes.md,
// "One command"): what a policy grants as it is adopted and revokes as it
// ends, the writes the motion feat extends with the graft, read from the
// motion feat's entries by the graft's own payload keys, as its folds
// read them (`003-folds.sql`). A mandate policy's mandate, under the id
// its entry names, issued by the circle that adopted it, to the grantee
// its marks name; a right policy's right; a rule's copies, open books'
// values, the publication, the particulars and a setting; and what the
// policy it replaces granted, revoked the day it applies, its mandates
// by the ids its entry lists. The policy's terms are the register's, which
// the shell hands a replay from the action of the motion that carried
// it, since the graft names no motion. A mandate's cap and currency and a
// copy's values, which the register types, and a mandate's parent, which
// the circles' standing mandates give, evolve leaves out, as it does a
// circle's copies of the default bundle, circle's own. The folds stay the
// authority: its test holds a log folded by them and replayed by this
// evolve equal, row for row, as every e2e scenario folded holds its log
// (`_e2e/fold.ts`).

// An entry of the log, as evolve reads it: `v` the version of each
// domain event its op makes, as the notary stamped it when it was
// appended (`$v`).
export interface Entry {
  n: number
  op: string
  actor: string
  date: string
  payload: Record<string, unknown>
  v: Readonly<Record<string, number>>
}

// A policy's terms as the register holds them as it is adopted: the
// circle adopting it, its kind, the values its wording marks, each as
// written (`policy.marks`), the day it ends, and the policy it replaces.
export interface Terms {
  circle: string
  kind: string
  marks: Readonly<Record<string, string>>
  until: string | null
  replaces: string | null
}

// The terms of the policy a passed motion's action adopts, by the motion
// and the action's number, or null where it carries none.
export type Termed = (motion: string, n: number) => Terms | null

// A mandate a policy granted, as `circle.mandate` holds it, but its
// parent, cap and currency.
export interface Mandate {
  id: number
  policy: string
  issuer: string
  grantee: string
  power: string
  per: string | null
  procedure: string | null
  scope: string | null
  from: string
  until: string | null
  revoked: string | null
}

// The table each kind of copy is kept in, in the circles' schema.
export type Table = 'right' | 'disclosure' | 'publication' | 'particulars' | 'setting_value' | 'human_only'

// A copy a policy made, as its table holds it, but its values: the
// policy, its days and the day it was revoked.
export interface Copy {
  table: Table
  policy: string
  from: string
  until: string | null
  revoked: string | null
}

export interface Evolved {
  mandates: Map<number, Mandate>
  copies: Map<string, Copy>
}

// A copy's key in the state: its table and its policy.
export const copied = (table: Table, policy: string): string => `${table}/${policy}`

// Circle-policy's domain events: a policy adopted, granting what its
// terms make and revoking what the policy it replaces granted the day it
// applies; a policy ended, revoking what it granted the day it ends. Each
// names the mandate the write granted or ended, none for a policy of
// another kind, and every mandate it revoked, as its entry lists them.
export type Event =
  | { type: 'granted'; n: number; policy: string; terms: Terms; applies: string; mandate: number | null; revoked: number[] }
  | { type: 'revoked'; n: number; policy: string; ends: string; mandate: number | null; revoked: number[] }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { granted: 1, revoked: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`circle-policy: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v))
const ids = (v: unknown): number[] => (Array.isArray(v) ? v.map(Number) : [])

// The values a legal wording marks, by name, each as written, as
// `policy.marks` reads them: `{name: literal}`, with perhaps `| said`; a
// name marked twice keeps its greatest, as the register's `max` does.
export function marks(legal: string): Record<string, string> {
  const found: Record<string, string> = {}
  for (const m of legal.matchAll(/\{\s*([a-z][a-z0-9_]*)\s*:([^{}|]*)(\|([^{}]*))?\}/g)) {
    const literal = m[2].trim()
    if (found[m[1]] === undefined || literal > found[m[1]]) {
      found[m[1]] = literal
    }
  }
  return found
}

// The domain event an entry of the log is, or null for one that grants
// or revokes nothing: another slice's, or an adoption or end of none, as
// its folds pass it over. An adoption's terms are `termed`'s, refused
// where no motion carries them.
export function event(entry: Entry, termed: Termed): Event | null {
  const { n, payload: p } = entry
  const policy = text(p.policy)
  if (!policy) {
    return null
  }
  const mandate = p.mandate === null || p.mandate === undefined ? null : Number(p.mandate)
  switch (entry.op) {
    case 'motion:policy:adopt': {
      const terms = termed(String(p.motion), Number(p.n))
      if (!terms) {
        throw new Error(`circle-policy: entry ${n} adopts ${policy}, whose terms no motion's action carries`)
      }
      return { type: 'granted', n, policy, terms, applies: String(p.applies), mandate, revoked: ids(p.revoked) }
    }
    case 'motion:policy:end':
      return { type: 'revoked', n, policy, ends: String(p.ends), mandate, revoked: ids(p.revoked) }
    default:
      return null
  }
}

// The names the particulars are marked by (`circle.particular_names`).
const particulars = ['particulars_name', 'particulars_legal_name', 'particulars_form', 'particulars_capital', 'particulars_siren', 'particulars_rcs', 'particulars_vat', 'particulars_qst', 'particulars_seat', 'particulars_logo']

// The copies a policy's terms make, as `circle_policy.mandate_from` makes
// them, in its order: a rule's open books' values, publication,
// particulars, setting and human-only commands, or a right policy's right.
export function copies(terms: Terms): Table[] {
  const named = Object.keys(terms.marks)
  if (terms.kind === 'right') {
    return ['right']
  }
  if (terms.kind !== 'rule') {
    return []
  }
  return [
    ...(named.some((k) => k.startsWith('disclosure_')) ? (['disclosure'] as const) : []),
    ...(named.includes('publish') ? (['publication'] as const) : []),
    ...(named.some((k) => particulars.includes(k)) ? (['particulars'] as const) : []),
    ...(named.includes('setting') ? (['setting_value'] as const) : []),
    ...(named.includes('human_only') ? (['human_only'] as const) : []),
  ]
}

// The grantee a mandate's marks name, as `circle_policy.mandated` reads
// it: the members of the circle it marks so, every circle's for
// `every`, else a circle's role where they mark both, else the role,
// else the circle.
const grantee = (m: Readonly<Record<string, string>>): string | null => {
  const members = m.members?.trim()
  if (members !== undefined) {
    return `members:${members === 'every' ? '*' : members}`
  }
  return m.circle !== undefined && m.role !== undefined ? `${m.circle}.${m.role}` : (m.role ?? m.circle ?? null)
}

// What `policy` granted that still stands revoked on `day`: its copies
// by their policy, not revoked yet, as `circle.withdraw` revokes them,
// and the mandates the entry lists, each one the state holds; a template
// copy of the default bundle, which circle's evolve leaves out, is none
// of the graft's.
function withdraw(s: Evolved, policy: string, day: string, revoked: number[]): void {
  for (const [k, c] of s.copies) {
    if (c.policy === policy && c.revoked === null) {
      s.copies.set(k, { ...c, revoked: day })
    }
  }
  for (const id of revoked) {
    const m = s.mandates.get(id)
    if (m) {
      s.mandates.set(id, { ...m, revoked: day })
    }
  }
}

// The state after an event, from the one before it, as its fold writes
// it; a fresh state, the one before it unchanged. A policy grants once,
// as each table's key on its policy holds it, and a mandate policy's
// entry names its mandate; an end names the mandate its policy granted.
export function evolve(before: Evolved, e: Event): Evolved {
  const s: Evolved = { mandates: new Map(before.mandates), copies: new Map(before.copies) }
  const granted = [...s.mandates.values()].find((m) => m.policy === e.policy)
  switch (e.type) {
    case 'granted': {
      const { terms } = e
      if (granted || [...s.copies.values()].some((c) => c.policy === e.policy)) {
        throw new Error(`circle-policy: entry ${e.n} grants what ${e.policy} grants, and it is granted already`)
      }
      if (terms.replaces) {
        withdraw(s, terms.replaces, e.applies, e.revoked)
      }
      for (const table of copies(terms)) {
        s.copies.set(copied(table, e.policy), { table, policy: e.policy, from: e.applies, until: terms.until, revoked: null })
      }
      if (terms.kind === 'mandate') {
        const to = grantee(terms.marks)
        if (e.mandate === null || to === null || terms.marks.power === undefined) {
          throw new Error(`circle-policy: entry ${e.n} adopts the mandate policy ${e.policy} granting ${e.mandate ?? 'no mandate'}, to ${to ?? 'no grantee'} for ${terms.marks.power ?? 'no power'}`)
        }
        if (s.mandates.has(e.mandate)) {
          throw new Error(`circle-policy: entry ${e.n} grants mandate ${e.mandate}, which is already there`)
        }
        s.mandates.set(e.mandate, {
          id: e.mandate, policy: e.policy, issuer: terms.circle, grantee: to, power: terms.marks.power,
          per: terms.marks.per ?? null, procedure: terms.marks.procedure ?? null, scope: terms.marks.scope ?? null,
          from: e.applies, until: terms.until, revoked: null,
        })
      } else if (e.mandate !== null) {
        throw new Error(`circle-policy: entry ${e.n} grants mandate ${e.mandate} by ${e.policy}, a ${terms.kind} policy, which grants none`)
      }
      return s
    }
    case 'revoked': {
      if ((granted?.id ?? null) !== e.mandate) {
        throw new Error(`circle-policy: entry ${e.n} ends ${e.policy}'s mandate ${e.mandate ?? 'none'}, where it granted ${granted?.id ?? 'none'}`)
      }
      withdraw(s, e.policy, e.ends, e.revoked)
      return s
    }
  }
}

// A state holding nothing.
export const none = (): Evolved => ({ mandates: new Map(), copies: new Map() })

// The tables of copies, each as the founding carries it.
const tables: Table[] = ['right', 'disclosure', 'publication', 'particulars', 'setting_value', 'human_only']

// The mandates and copies the log's founding, its first entry, carries,
// as evolve holds them: each mandate a policy granted, and each copy;
// none for any other entry.
export function carried(entry: Entry): Evolved | null {
  if (entry.n !== 1) {
    return null
  }
  const held = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!held) {
    return null
  }
  const rows = (name: string) => held.find((t) => t.table === name)?.rows ?? []
  const s = none()
  for (const r of rows('circle.mandate').filter((r) => text(r.policy) !== null)) {
    s.mandates.set(Number(r.id), {
      id: Number(r.id), policy: String(r.policy), issuer: String(r.issuer), grantee: String(r.grantee), power: String(r.power),
      per: text(r.per), procedure: text(r.procedure), scope: text(r.scope), from: String(r.from), until: text(r.until), revoked: text(r.revoked),
    })
  }
  for (const table of tables) {
    for (const r of rows(`circle.${table}`)) {
      s.copies.set(copied(table, String(r.policy)), { table, policy: String(r.policy), from: String(r.from), until: text(r.until), revoked: text(r.revoked) })
    }
  }
  return s
}

// The mandates and copies a log's settled entries make, in order: from
// those its founding carried, each event upcast from the version its
// entry was written at to the latest and evolved on the state before it,
// each adoption's terms `termed`'s.
export function replay(entries: Iterable<Entry>, termed: Termed): Evolved {
  let state = none()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry, termed)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
  }
  return state
}
