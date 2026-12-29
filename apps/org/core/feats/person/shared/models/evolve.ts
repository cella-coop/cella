import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import { fits, type Alg, type Device } from './device.ts'
import type { Person } from './person.ts'

// Person's state evolved from its domain events (architecture/getting-there.md, "Replay
// equality"): the people the coop knows, by address, and their devices,
// by key, as person's folds make them (`007-folds.sql`). A person enters
// by a feat's write, an invitation, a hire or a person contact, which
// `entering` ran; a first device comes with a hire or an invitation taken
// up, which `enrolling` ran; a profile sets the fields its entry names,
// and a disclosure whether open books' rule binds the person's own
// figures, off as they enter; a later device is enrolled by one of its person's own, and a device is
// revoked once. What a feat's write brought of a person evolve reads by
// person's own keys (`Hosts`): the shell that replays names the feats'
// ops, and person names none of them. Every personal value, a name, an
// email, a phone and a device's label, is the commitment the log keeps,
// each one the fold applied kept as `cella.commitment` keeps it, and an
// erasure of a class about a person takes those of its fields, as the
// notary carried it out (`cella.fold_erasures`). A person's and a
// device's owning circle is circle-person's to set, the assembly's by its
// default, and no graft evolves yet, so evolve leaves it out. The folds
// stay the authority: its test holds a log folded by them and replayed by
// this evolve equal, row for row, as every e2e scenario folded holds its
// log (`_e2e/fold.ts`).

// An entry of the log, as evolve reads it.
export interface Entry {
  n: number
  op: string
  actor: string
  date: string
  payload: Record<string, unknown>
}

// An entry of the log, as replay reads it: `v` the version of each
// domain event its op makes, as the notary stamped it when it was
// appended (`$v`).
export interface Logged extends Entry {
  v: Readonly<Record<string, number>>
}

// A personal value as a column holds it: the commitment the entry `n`
// that wrote it kept, in hex, null once an erasure took it.
export interface Committed {
  commitment: string | null
  n: number
}

// A person as `person.person` holds them, but their circle and kind:
// `discloses` whether they opted their own figures into open books'
// disclosure rule.
export interface PersonRow {
  address: string
  name: Committed
  email: Committed | null
  phone: Committed | null
  discloses: boolean
}

// A person as a feat's write enters them: no one enters disclosing, so
// `entered` carries no `discloses`, and evolve sets it off.
export type Entered = Omit<PersonRow, 'discloses'>

// A device as `person.device` holds it, but its circle: its key and the
// key that enrolled it in hex, the algorithm its enrolment named, its days as
// `YYYY-MM-DD`.
export interface DeviceRow {
  key: string
  alg: Alg
  address: string
  label: Committed
  enrolled: string
  enrolled_by: string | null
  revoked: string | null
}

// A commitment the fold applied to a personal value of person's, as
// `cella.commitment` keeps it: its field, its subject, the entry that
// kept it and the commitment, in hex.
export interface Commitment {
  field: string
  subject: string
  n: number
  commitment: string
}

// Person's state: its people by address, their devices by key, and the
// commitments to their personal values, each by `commitmentKey`.
export interface Evolved {
  people: Map<string, PersonRow>
  devices: Map<string, DeviceRow>
  commitments: Map<string, Commitment>
}

// The fields of a profile, in a fixed order.
const columns = ['name', 'email', 'phone'] as const
type Column = (typeof columns)[number]

// What a feat's write brought of a person, read by person's own keys: the
// person it entered, new to the scope, by their address and the
// commitments to their name and the email and phone it gave; the device
// it enrolled, by its key and its label's commitment; and the device it
// revoked, by its key. The shell that replays reads them from the feat's
// payload.
export interface Hosted {
  entered?: { address: string; name: unknown; email?: unknown; phone?: unknown } | null
  enrolled?: { address: string; key: string; alg: unknown; label: unknown } | null
  revoked?: { key: string } | null
}
export type Hosts = (entry: Entry) => Hosted | null

// Person's domain events: a person entered by a feat's write; a profile's
// fields set; a person's own figures opted in or out of open books'
// disclosure rule; a device enrolled, a first one by a feat's write or a
// later one by person's own; a device revoked; an erasure of a person's
// classes.
export type Event =
  | { type: 'entered'; n: number; person: Entered; values: Commitment[] }
  | { type: 'profiled'; n: number; address: string; fields: Partial<Record<Column, Committed | null>>; values: Commitment[] }
  | { type: 'disclosed'; n: number; address: string; discloses: boolean }
  | { type: 'enrolled'; n: number; device: DeviceRow; values: Commitment[] }
  | { type: 'revoked'; n: number; key: string; date: string }
  | { type: 'erased'; n: number; subject: string; classes: string[] }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { entered: 1, profiled: 1, disclosed: 1, enrolled: 2, revoked: 1, erased: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each. An enrolment at v1 named no algorithm: every device it
// enrolled was Ed25519, the one algorithm the notary verified then, and v2
// names it.
export const upcasters: Upcasters<Event> = Object.freeze({
  enrolled: [(e: Readonly<Record<string, unknown>>) => ({ ...e, device: { ...(e.device as Record<string, unknown>), alg: 'ed25519' } })],
})

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Logged, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`person: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The fields of each class an erasure takes, of person's own, as
// `004-personal.sql` registers them.
const classes: Record<string, string[]> = {
  profile: ['person.person.name', 'person.device.label'],
  contact: ['person.person.email', 'person.person.phone'],
}

// Every field of person's the fold commits to.
export const fields = Object.values(classes).flat()

// A commitment's key, as replay equality compares it.
export const commitmentKey = (c: Commitment) => `${c.field} ${c.subject} ${c.n} ${c.commitment}`

// A personal value of entry `n` as `cella.commits` reads it: its
// commitment, and the commitment the fold applies; none where the log
// keeps null; refused where it keeps it plain.
function commits(field: string, subject: string, n: number, logged: unknown): { value: Committed | null; applied: Commitment[] } {
  if (logged === null || logged === undefined) {
    return { value: null, applied: [] }
  }
  const c = (logged as { $commit?: unknown }).$commit
  if (typeof logged !== 'object' || typeof c !== 'string') {
    throw new Error(`person: entry ${n} keeps the ${field} of ${subject} as ${JSON.stringify(logged)}, not as its commitment`)
  }
  const commitment = c.toLowerCase()
  return { value: { commitment, n }, applied: [{ field, subject, n, commitment }] }
}

// A value the fold writes to a column that takes no null.
function required<T>(v: T | null, n: number, what: string): T {
  if (v === null) {
    throw new Error(`person: entry ${n} names no ${what}`)
  }
  return v
}

// A key in hex, lower case, as `decode(…, 'hex')` reads it; the `\x…` a
// founding carries a key as reads the same.
const hex = (v: unknown, n: number, what: string): string => {
  const h = String(v ?? '').replace(/^\\x/, '').toLowerCase()
  if (!/^([0-9a-f]{2})*$/.test(h) || h === '') {
    throw new Error(`person: entry ${n} names no ${what} in hex`)
  }
  return h
}

// A person a feat's write entered, as `person.fold_entering` and
// `person.fold_contact` insert them.
function entering(n: number, e: NonNullable<Hosted['entered']>): Event {
  const name = commits('person.person.name', e.address, n, e.name)
  const email = commits('person.person.email', e.address, n, e.email)
  const phone = commits('person.person.phone', e.address, n, e.phone)
  return {
    type: 'entered',
    n,
    person: { address: e.address, name: required(name.value, n, `name for ${e.address}`), email: email.value, phone: phone.value },
    values: [...name.applied, ...email.applied, ...phone.applied],
  }
}

// The algorithm an entry names a device's key in: `ed25519` or `p256`, as
// `person.device` takes it; refused where it names another. An entry
// written at v1 names none, and its upcaster names it.
const algorithm = (v: unknown, n: number): Alg => {
  if (v !== 'ed25519' && v !== 'p256') {
    throw new Error(`person: entry ${n} names a device in algorithm ${String(v)}, neither ed25519 nor p256`)
  }
  return v
}

// A device enrolled on the entry's day, in the algorithm it names, by the
// device `by` or none, as `person.fold_enrol` and `person.fold_enrolling`
// insert it.
function enrolling(n: number, date: string, address: string, key: unknown, alg: unknown, label: unknown, by: string | null): Event {
  const l = commits('person.device.label', address, n, label)
  return {
    type: 'enrolled',
    n,
    device: {
      key: hex(key, n, 'device key'),
      ...(alg === undefined ? {} : { alg: algorithm(alg, n) }),
      address,
      label: required(l.value, n, `label for a device of ${address}`),
      enrolled: date,
      enrolled_by: by,
      revoked: null,
    } as DeviceRow,
    values: l.applied,
  }
}

// The founders a founding brought in, under `founders` by person's own
// keys, as `person.fold_founders` inserts them: each entered by their
// name's commitment, then their device enrolled on the entry's day by no
// device. The founding's own entry carries them as person's part of it,
// so its shell reads them by this.
export function founders(entry: Entry): Event[] {
  const { n, date, payload: p } = entry
  return ((p.founders as Record<string, unknown>[] | undefined) ?? []).flatMap((f) => [
    entering(n, { address: String(f.address), name: f.name }),
    enrolling(n, date, String(f.address), f.key, f.alg, f.label, null),
  ])
}

// The domain events an entry of the log is, in the order its folds apply
// them: person's own, or a feat's write `hosts` reads, its person entered
// before its first device is enrolled; none for an entry that writes no
// person.
export function events(entry: Entry, hosts: Hosts = () => null): Event[] {
  const { n, op, date, payload: p } = entry
  switch (op) {
    case 'person:device:enrol':
      return p.enrolled ? [enrolling(n, date, String(p.address), p.key, p.alg, p.label, hex(p.by, n, 'enrolling device'))] : []
    case 'person:device:revoke':
      return p.revoked ? [{ type: 'revoked', n, key: hex(p.key, n, 'device key'), date }] : []
    case 'person:person:profile': {
      const address = String(p.person)
      const named = new Set((p.fields as string[] | undefined) ?? [])
      const values = (p.values as Record<string, unknown> | undefined) ?? {}
      const set: Partial<Record<Column, Committed | null>> = {}
      const applied: Commitment[] = []
      for (const c of columns.filter((c) => named.has(c))) {
        const v = commits(`person.person.${c}`, address, n, values[c])
        set[c] = v.value
        applied.push(...v.applied)
      }
      return [{ type: 'profiled', n, address, fields: set, values: applied }]
    }
    case 'person:person:disclose':
      return [{ type: 'disclosed', n, address: String(p.person), discloses: p.discloses === true }]
    case 'person:person:forget':
      return []
    case 'person:person:found':
      return founders(entry)
  }
  const hosted = hosts(entry)
  const made: Event[] = []
  if (hosted?.entered) {
    made.push(entering(n, hosted.entered))
  }
  if (hosted?.enrolled) {
    made.push(enrolling(n, date, hosted.enrolled.address, hosted.enrolled.key, hosted.enrolled.alg, hosted.enrolled.label, null))
  }
  if (hosted?.revoked) {
    made.push({ type: 'revoked', n, key: hex(hosted.revoked.key, n, 'device key'), date })
  }
  return made
}

const applying = (s: Map<string, Commitment>, values: Commitment[]) => {
  const next = new Map(s)
  for (const c of values) {
    next.set(commitmentKey(c), c)
  }
  return next
}

const taken = (c: Committed | null): Committed | null => (c ? { ...c, commitment: null } : null)

// The state after an event, from the one before it, refusing what
// `person.person` and `person.device` refuse: a person or a device made
// twice, a device enrolled by none there is, a profile leaving a person
// no name, a key that is not the algorithm's its enrolment names, and a
// revocation before its enrolment. A profile or a disclosure of a person
// the scope does not know, and a revocation of a device revoked already or none there is, change
// nothing, as their folds' updates match no row; a profile then applies
// no commitment either.
export function evolve(s: Evolved, e: Event): Evolved {
  switch (e.type) {
    case 'entered': {
      if (s.people.has(e.person.address)) {
        throw new Error(`person: entry ${e.n} enters ${e.person.address}, who is already there`)
      }
      return { ...s, people: new Map(s.people).set(e.person.address, { ...e.person, discloses: false }), commitments: applying(s.commitments, e.values) }
    }
    case 'profiled': {
      const was = s.people.get(e.address)
      if (!was) {
        return s
      }
      const now = { ...was, ...e.fields }
      required(now.name, e.n, `name for ${e.address}`)
      return { ...s, people: new Map(s.people).set(e.address, now as PersonRow), commitments: applying(s.commitments, e.values) }
    }
    case 'disclosed': {
      const was = s.people.get(e.address)
      if (!was) {
        return s
      }
      return { ...s, people: new Map(s.people).set(e.address, { ...was, discloses: e.discloses }) }
    }
    case 'enrolled': {
      const d = e.device
      if (!fits(d.alg, d.key)) {
        throw new Error(`person: entry ${e.n} enrols a key of ${d.key.length / 2} bytes as ${d.alg}, which is not a ${d.alg} key`)
      }
      if (s.devices.has(d.key)) {
        throw new Error(`person: entry ${e.n} enrols device ${d.key.slice(0, 16)}, which is already there`)
      }
      if (d.enrolled_by !== null && !s.devices.has(d.enrolled_by)) {
        throw new Error(`person: entry ${e.n} enrols device ${d.key.slice(0, 16)} by device ${d.enrolled_by.slice(0, 16)}, which is not there`)
      }
      return { ...s, devices: new Map(s.devices).set(d.key, d), commitments: applying(s.commitments, e.values) }
    }
    case 'revoked': {
      const d = s.devices.get(e.key)
      if (!d || d.revoked !== null) {
        return s
      }
      if (e.date < d.enrolled) {
        throw new Error(`person: entry ${e.n} revokes device ${e.key.slice(0, 16)} on ${e.date}, before its enrolment on ${d.enrolled}`)
      }
      return { ...s, devices: new Map(s.devices).set(e.key, { ...d, revoked: e.date }) }
    }
    case 'erased': {
      const erased = new Set(e.classes.flatMap((c) => classes[c] ?? []))
      if (erased.size === 0) {
        return s
      }
      const commitments = new Map([...s.commitments].filter(([, c]) => !(c.subject === e.subject && erased.has(c.field))))
      const people = new Map(s.people)
      const p = people.get(e.subject)
      if (p) {
        people.set(e.subject, {
          ...p,
          name: erased.has('person.person.name') ? (taken(p.name) as Committed) : p.name,
          email: erased.has('person.person.email') ? taken(p.email) : p.email,
          phone: erased.has('person.person.phone') ? taken(p.phone) : p.phone,
        })
      }
      const devices = new Map(s.devices)
      if (erased.has('person.device.label')) {
        for (const [key, d] of devices) {
          if (d.address === e.subject) {
            devices.set(key, { ...d, label: taken(d.label) as Committed })
          }
        }
      }
      return { people, devices, commitments }
    }
  }
}

// The people and devices the log's founding, its first entry, carries,
// as `cella.fold_carried` writes them, each personal value the commitment
// the founding keeps; null for any other entry.
export function carried(entry: Entry): Evolved | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const n = entry.n
  const state: Evolved = { people: new Map(), devices: new Map(), commitments: new Map() }
  const commit = (field: string, subject: string, logged: unknown) => {
    const c = commits(field, subject, n, logged)
    for (const a of c.applied) {
      state.commitments.set(commitmentKey(a), a)
    }
    return c.value
  }
  for (const r of rows('person.person')) {
    const address = String(r.address)
    state.people.set(address, {
      address,
      name: required(commit('person.person.name', address, r.name), n, `name for ${address}`),
      email: commit('person.person.email', address, r.email),
      phone: commit('person.person.phone', address, r.phone),
      discloses: r.discloses === true,
    })
  }
  for (const r of rows('person.device')) {
    const key = hex(r.key, n, 'device key')
    const address = String(r.address)
    state.devices.set(key, {
      key,
      alg: algorithm(r.alg, n),
      address,
      label: required(commit('person.device.label', address, r.label), n, `label for a device of ${address}`),
      enrolled: String(r.enrolled),
      enrolled_by: r.enrolled_by === null || r.enrolled_by === undefined ? null : hex(r.enrolled_by, n, 'enrolling device'),
      revoked: r.revoked === null || r.revoked === undefined ? null : String(r.revoked),
    })
  }
  return state
}

// The classes of each subject entry `entry` erased, each `$erasure` its
// payload keeps, as `cella.fold_erasures` reads them.
export function erased(entry: Entry): { subject: string; classes: string[] }[] {
  const found: { subject: string; classes: string[] }[] = []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk)
    } else if (v && typeof v === 'object') {
      for (const [k, w] of Object.entries(v)) {
        const e = w as { subject?: string; erased?: string[] }
        if (k === '$erasure' && e.subject && e.erased?.length) {
          found.push({ subject: e.subject, classes: e.erased })
        }
        walk(w)
      }
    }
  }
  walk(entry.payload)
  return found
}

// The people and devices a log's settled entries make, in order: from
// those its founding carried, each event upcast from the version its
// entry was written at to the latest and evolved on the state before it,
// a feat's write read by `hosts`. An entry's erasures follow every item
// of it, as `cella.fold_log` erases once an entry's folds are in, each
// made at its latest.
export function replay(entries: Iterable<Logged>, hosts?: Hosts): Evolved {
  let state: Evolved = { people: new Map(), devices: new Map(), commitments: new Map() }
  let pending: { n: number; subject: string; classes: string[] }[] = []
  const erase = () => {
    for (const { n, subject, classes } of pending) {
      state = evolve(state, { type: 'erased', n, subject, classes })
    }
    pending = []
  }
  for (const entry of entries) {
    if (pending.length > 0 && pending[0].n !== entry.n) {
      erase()
    }
    state = carried(entry) ?? state
    for (const e of events(entry, hosts)) {
      state = evolve(state, upcast<Event>(versions, upcasters, e, written(entry, e.type)))
    }
    pending.push(...erased(entry).map((x) => ({ n: entry.n, ...x })))
  }
  erase()
  return state
}

// A person's page as it reads them: the person, with their devices.
type Shown = Person & { devices: Device[] }

// A personal value as `intended` stands it in for evolve, which reads
// only that one is there; the value itself the page shows from its form.
const standing: Committed = { commitment: '', n: 0 }

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null)

// What a write of a person's page would leave them, as the page shows at
// once while the write is under way (immediate intent): the entry its
// command would log, by `actor` on `day` from its form's fields, read as
// `events` reads it and applied to the person shown by `evolve`, the same
// evolve replay equality holds equal to the folds. A rename sets the name
// its form names, which the page shows as typed where evolve sets it,
// since the log keeps a personal value only as its commitment; a
// revocation dates the device its form names revoked on the day, and the
// page draws it revoked. An empty name, which its command leaves as it
// was, a device the person does not hold or one revoked already, which
// evolve passes over, it predicts none of, so their answer shows once it
// settles. Whose profile or device it is, and whether the device revokes
// itself, the server's guard still decides.
export function intended(action: string, p: Shown, by: { actor: string; day: string; fields: Record<string, string | string[]> }): Shown | null {
  const person: PersonRow = { address: p.address, name: standing, email: p.email === null ? null : standing, phone: p.phone === null ? null : standing, discloses: false }
  const devices = new Map(p.devices.map((d): [string, DeviceRow] => [d.key, { key: d.key, alg: d.alg, address: d.address, label: standing, enrolled: d.enrolled, enrolled_by: null, revoked: d.revoked }]))
  const shown: Evolved = { people: new Map([[p.address, person]]), devices, commitments: new Map() }
  try {
    if (action === 'profile') {
      const name = one(by.fields.name)
      if (!name) {
        return null
      }
      const entry = { n: 0, op: 'person:person:profile', actor: by.actor, date: by.day, payload: { person: p.address, fields: ['name'], values: { name: { $commit: '' } } } }
      const next = events(entry).reduce(evolve, shown).people.get(p.address)
      return next?.name ? { ...p, name } : null
    }
    if (action === 'revoke') {
      const key = one(by.fields.key)?.toLowerCase() ?? ''
      const was = devices.get(key)
      if (!was || was.revoked !== null) {
        return null
      }
      const entry = { n: 0, op: 'person:device:revoke', actor: by.actor, date: by.day, payload: { key, revoked: by.day } }
      const revoked = events(entry).reduce(evolve, shown).devices.get(key)?.revoked ?? null
      return revoked === null ? null : { ...p, devices: p.devices.map((d) => (d.key === key ? { ...d, revoked, state: 'revoked' as const } : d)) }
    }
  } catch {
    return null
  }
  return null
}
