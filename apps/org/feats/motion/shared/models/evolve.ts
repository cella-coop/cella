import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// The motion feat's state evolved from its domain events (architecture/record-changes.md,
// "Domain events over time"): a motion proposed under its id by its
// procedure, whose method it keeps, its title and text as their
// commitments, its options, each text as its commitment, and its actions
// in the order listed, each with its option; a stance, a ranked ballot
// and a message by the receipts their entries carry, in their motion's
// circle;
// a close setting the closed day and the cutoff. A motion declares no
// lifecycle to step, so evolve sets its closed day as its fold does and
// refuses what its tables refuse. A message's mentions and links, which
// the table generates from its text, evolve leaves out; so too the roll
// and those counted, which core's seats and each kind of person's counts
// fix (`motion.fix`, `motion.count`), and the procedures and their
// parties, the policy register's values an adoption copies
// (`motion.procedure_from`), of which evolve keeps only each one's
// method, its motions'. The folds stay the authority: its test holds a
// log folded by them and replayed by this evolve equal, row for row, as
// every e2e scenario folded holds its log (`_e2e/fold.ts`).

import type { Detail } from './motion.ts'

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

// A personal value as the log keeps it: its commitment, in hex.
export interface Commitment {
  $commit: string
}

// A personal column as the fold leaves it: the value it holds, `redacted`
// for a value the log committed to, and that commitment, made by entry
// `n` with `subject` its subject; the commitment null where the value was
// given plainly, as an open stance is, or once an erasure took it.
export interface Said {
  value: string | null
  commitment: string | null
  n: number
  subject: string
}

export interface MotionRow {
  id: string
  circle: string
  author: string
  proposer: string
  title: Said
  method: string
  procedure: string
  ballot: string
  proposed: string
  deadline: string
  body: Said
  closed: string | null
  cutoff: number | null
}

export interface ActionRow {
  motion: string
  n: number
  kind: string
  args: Record<string, unknown>
  option: number | null
  circle: string
}

// An option as `motion.option` holds it: its text, its proposer's words,
// as its commitment; the Ref it links, the version it pins and its hash,
// or the attachment it names.
export interface OptionRow {
  motion: string
  n: number
  proposer: string
  text: Said
  link: string | null
  version: string | null
  hash: string | null
  attachment: string | null
  circle: string
}

export interface VoteRow {
  receipt: number
  motion: string
  member: string
  stance: Said
  at: string
  circle: string
}

// A ranked ballot as `motion.ballot` holds it: its ranks, each option by
// its number and none of these, `none`, as canonical JSON, or as its
// commitment on a secret motion.
export interface BallotRow {
  receipt: number
  motion: string
  member: string
  ranks: Said
  at: string
  circle: string
}

export interface MessageRow {
  receipt: number
  motion: string
  member: string
  reply: number | null
  body: Said
  at: string
  circle: string
}

// The motion feat's state as evolve makes it from the log, each table's
// rows by their key, an action's and an option's its motion and number;
// and each procedure's method by its name, which a motion proposed by it
// keeps.
export interface Evolved {
  motions: Map<string, MotionRow>
  options: Map<string, OptionRow>
  actions: Map<string, ActionRow>
  votes: Map<number, VoteRow>
  ballots: Map<number, BallotRow>
  messages: Map<number, MessageRow>
  procedures: Map<string, string>
}

// The built-in procedures, each by its method (`006-procedure.sql`,
// `008-ballot.sql`).
export const builtin: Record<string, string> = { consent: 'consent', majority: 'majority', 'two-thirds': 'majority', election: 'majority' }

export const empty = (): Evolved => ({
  motions: new Map(),
  options: new Map(),
  actions: new Map(),
  votes: new Map(),
  ballots: new Map(),
  messages: new Map(),
  procedures: new Map(Object.entries(builtin)),
})

export const acted = (a: { motion: string; n: number }) => `${a.motion}/${a.n}`

// The stances a stance's column holds, `redacted` the marker an erasure
// leaves.
const stances = ['for', 'against', 'abstain', 'consent', 'object', 'redacted']

// A JSON object as canonical text, its keys in order, as a ballot's
// ranks are compared.
export const canonical = (v: Record<string, unknown>): string =>
  `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${JSON.stringify(v[k])}`).join(',')}}`

// What is wrong with a ballot's ranks on a motion offering `options`,
// or null: every option, by its number, and none of these, `none`, each
// ranked once, from 1 to one more than its options, no rank twice; the
// same ranking `motion.ballot_flaw` holds.
export function ranking(motion: string, options: number, ranks: Record<string, unknown>): string | null {
  const names = [...Array.from({ length: options }, (_, i) => String(i + 1)), 'none']
  const stray = Object.keys(ranks).find((k) => !names.includes(k))
  if (stray !== undefined) {
    return `${motion} offers no option ${stray}. Rank options 1 to ${options} and none of these.`
  }
  const missing = names.find((k) => !(k in ranks))
  if (missing !== undefined) {
    return `${motion}'s ballot ranks every option and none of these. Rank ${missing === 'none' ? 'none of these' : `option ${missing}`}.`
  }
  const given = names.map((k) => ranks[k])
  const odd = given.find((r) => !Number.isInteger(r) || (r as number) < 1 || (r as number) > options + 1)
  if (odd !== undefined) {
    return `a ranking of ${options} options and none of these ranks from 1 to ${options + 1}, not ${JSON.stringify(odd)}. Rank each from 1 to ${options + 1}.`
  }
  const twice = given.find((r, i) => given.indexOf(r) !== i)
  return twice === undefined ? null : `rank ${twice} is given twice. Give each option a rank of its own.`
}

// The motion feat's domain events, each an entry of one of its commands
// read as its folds read it: a motion proposed, by its own proposal or
// by one another slice's entry carries (`motion.fold_proposal`); a
// message posted; a stance given; a ranked ballot cast; a motion
// closed; a policy adopted, which may make a procedure. An erasure of a
// person's `profile` data takes the commitments to their titles, texts
// and messages, and of their `books` data those to their stances and
// ballots, as its fold takes them (`cella.fold_erasures`).
export type Event =
  | { type: 'proposed'; n: number; actor: string; date: string; p: Record<string, unknown> }
  | { type: 'posted'; n: number; date: string; p: Record<string, unknown> }
  | { type: 'voted'; n: number; date: string; p: Record<string, unknown> }
  | { type: 'cast'; n: number; date: string; p: Record<string, unknown> }
  | { type: 'closed'; n: number; date: string; p: Record<string, unknown> }
  | { type: 'adopted'; n: number; p: Record<string, unknown> }
  | { type: 'erased'; n: number; subject: string; classes: string[] }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { proposed: 1, posted: 1, voted: 1, cast: 1, closed: 1, adopted: 1, erased: 1 } as const satisfies Versions<Event>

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
    throw new Error(`motion: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))

// A JSON value as its column holds it, parsed from the text a founding
// carries it as.
const json = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : (v ?? null))

const day = (v: unknown) => String(v).slice(0, 10)

// A personal value its entry keeps, as `cella.commits` folds it: its
// commitment, made by entry `n` of `subject`, the column `redacted`; a
// value kept otherwise refused, as `cella.commits` refuses it.
const committed = (value: unknown, n: number, subject: string, what: string): Said => {
  const c = (value as Partial<Commitment> | null)?.$commit
  if (!value || typeof value !== 'object' || typeof c !== 'string') {
    throw new Error(`motion: entry ${n} keeps the ${what} of ${subject} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { value: 'redacted', commitment: c, n, subject }
}

// The values a legal wording marks, by name, each as written, as
// `policy.marks` reads them: `{name: literal}`, with perhaps `| said`.
export function marks(legal: string): Record<string, string> {
  const found: Record<string, string> = {}
  for (const m of legal.matchAll(/\{\s*([a-z][a-z0-9_]*)\s*:([^{}|]*)(\|([^{}]*))?\}/g)) {
    found[m[1]] = m[2].trim()
  }
  return found
}

// The domain event an entry of the log is, or null for one that changes
// none of the feat's rows: an end, another feat's, or one whose proposal
// `proposes` names none.
export function event(entry: Entry, proposes: (entry: Entry) => Record<string, unknown> | null = () => null): Event | null {
  const { n, actor, date, payload: p } = entry
  switch (entry.op) {
    case 'motion:motion:propose':
      return { type: 'proposed', n, actor, date, p }
    case 'motion:message:post':
      return { type: 'posted', n, date, p }
    case 'motion:motion:vote':
      return { type: 'voted', n, date, p }
    case 'motion:ballot:cast':
      return { type: 'cast', n, date, p }
    case 'motion:motion:close':
      return { type: 'closed', n, date, p }
    case 'motion:policy:adopt':
      return { type: 'adopted', n, p }
    default: {
      const proposal = proposes(entry)
      return proposal ? { type: 'proposed', n, actor, date, p: proposal } : null
    }
  }
}

// The events a founding motion makes, under motion's own keys, as
// `motion.fold_founding` folds them: the motion proposed by the founder
// its entry names on the entry's day; each stance it carries, by its
// receipt; its close at the cutoff it carries; and each policy it names
// adopted, which may make a procedure. The founding's own entry carries
// them as motion's part of it, so its replay reads them by this.
export function founding(entry: Entry): Event[] {
  const { n, date, payload: p } = entry
  const motion = p.motion
  const list = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : [])
  return [
    { type: 'proposed', n, actor: String(p.proposer), date, p },
    ...list(p.votes).map((s): Event => ({ type: 'voted', n, date, p: { motion, ...s } })),
    { type: 'closed', n, date, p: { motion, cutoff: p.cutoff } },
    ...list(p.policies).map((a): Event => ({ type: 'adopted', n, p: { motion, ...a } })),
  ]
}

// The motion an entry names, open: refused where the motions do not hold
// it or it closed, as `motion.open_for_votes` refuses it.
const open = (s: Evolved, motion: string, n: number, what: string): MotionRow => {
  const m = s.motions.get(motion)
  if (!m) {
    throw new Error(`motion: entry ${n} ${what} ${motion}, which the motions do not hold`)
  }
  if (m.closed !== null) {
    throw new Error(`motion: entry ${n} ${what} ${motion}, closed on ${m.closed}`)
  }
  return m
}

// A personal value an erasure of `subject`'s data took: redacted, its
// commitment gone; any other as it was.
const erase = (v: Said, subject: string): Said =>
  v.subject === subject ? { ...v, value: v.value === null ? null : 'redacted', commitment: null } : v

// The state after an event, from the one before it, as the event's fold
// writes it; a fresh state, the one before it unchanged.
export function evolve(before: Evolved, e: Event): Evolved {
  const s: Evolved = {
    motions: new Map(before.motions),
    options: new Map(before.options),
    actions: new Map(before.actions),
    votes: new Map(before.votes),
    ballots: new Map(before.ballots),
    messages: new Map(before.messages),
    procedures: new Map(before.procedures),
  }
  switch (e.type) {
    case 'proposed': {
      const id = String(e.p.motion)
      if (s.motions.has(id)) {
        throw new Error(`motion: entry ${e.n} proposes ${id}, which is already there`)
      }
      const procedure = text(e.p.procedure)
      const method = procedure === null ? undefined : s.procedures.get(procedure)
      if (method === undefined) {
        throw new Error(`motion: entry ${e.n} proposes ${id} by ${procedure ?? 'none'}, which is no procedure`)
      }
      const circle = text(e.p.circle)
      const ballot = text(e.p.ballot)
      if (circle === null || ballot === null || e.p.deadline === null || e.p.deadline === undefined) {
        throw new Error(`motion: entry ${e.n} proposes ${id} naming no circle, ballot or deadline`)
      }
      s.motions.set(id, {
        id, circle, author: text(e.p.author) ?? circle, proposer: e.actor,
        title: committed(e.p.title, e.n, e.actor, 'title'), method, procedure: procedure as string, ballot,
        proposed: e.date, deadline: day(e.p.deadline), body: committed(e.p.body, e.n, e.actor, 'body'), closed: null, cutoff: null,
      })
      const options = Array.isArray(e.p.offered) ? (e.p.offered as Record<string, unknown>[]) : []
      const owner = new Map<number, number>()
      options.forEach((o, i) => {
        for (const n of Array.isArray(o.actions) ? o.actions : []) {
          if (owner.has(Number(n))) {
            throw new Error(`motion: entry ${e.n} gives action ${n} of ${id} to options ${owner.get(Number(n))} and ${i + 1}; an action is one option's at most`)
          }
          owner.set(Number(n), i + 1)
        }
      })
      options.forEach((o, i) => {
        const link = text(o.link)
        const attached = o.attached === null || o.attached === undefined ? null : (o.attached as Record<string, unknown>)
        if (link !== null && attached) {
          throw new Error(`motion: entry ${e.n} gives option ${i + 1} of ${id} both a link and a file; an option links at most one`)
        }
        if ((link === null) !== (text(o.version) === null) || (link === null) !== (text(o.hash) === null)) {
          throw new Error(`motion: entry ${e.n} gives option ${i + 1} of ${id} a link without its version and hash; a link pins a version by its hash`)
        }
        s.options.set(acted({ motion: id, n: i + 1 }), {
          motion: id, n: i + 1, proposer: e.actor, text: committed(o.text, e.n, e.actor, 'option'),
          link, version: text(o.version), hash: text(o.hash), attachment: attached ? text(attached.attachment) : null, circle,
        })
      })
      const actions = Array.isArray(e.p.actions) ? (e.p.actions as Record<string, unknown>[]) : []
      actions.forEach((a, i) => {
        const args = (a.args ?? {}) as Record<string, unknown>
        if (typeof args !== 'object' || Array.isArray(args)) {
          throw new Error(`motion: entry ${e.n} gives action ${i + 1} of ${id} the arguments ${JSON.stringify(args)}, not an object`)
        }
        const option = owner.get(i + 1) ?? null
        owner.delete(i + 1)
        if (option === null && options.length > 1) {
          throw new Error(`motion: entry ${e.n} gives action ${i + 1} of ${id} to no option, and ${id} offers ${options.length}; name the option each action belongs to`)
        }
        s.actions.set(acted({ motion: id, n: i + 1 }), { motion: id, n: i + 1, kind: String(a.kind), args, option, circle })
      })
      for (const [n, o] of owner) {
        throw new Error(`motion: entry ${e.n} gives option ${o} of ${id} action ${n}, which ${id} does not carry`)
      }
      return s
    }
    case 'posted': {
      const motion = String(e.p.motion)
      const m = open(s, motion, e.n, 'posts on')
      const receipt = Number(e.p.message)
      if (s.messages.has(receipt)) {
        throw new Error(`motion: entry ${e.n} posts message ${receipt}, which is already there`)
      }
      const reply = e.p.reply === null || e.p.reply === undefined ? null : Number(e.p.reply)
      if (reply !== null && (s.messages.get(reply)?.motion !== motion || reply >= receipt)) {
        throw new Error(`motion: entry ${e.n} replies to message ${reply}, which is no earlier message on ${motion}`)
      }
      const member = String(e.p.member)
      s.messages.set(receipt, { receipt, motion, member, reply, body: committed(e.p.body, e.n, member, 'message'), at: e.date, circle: m.circle })
      return s
    }
    case 'voted': {
      const motion = String(e.p.motion)
      const m = open(s, motion, e.n, 'votes on')
      const receipt = Number(e.p.receipt)
      if (s.votes.has(receipt)) {
        throw new Error(`motion: entry ${e.n} gives stance ${receipt}, which is already there`)
      }
      const member = String(e.p.member)
      const given = e.p.stance
      const stance: Said =
        given && typeof given === 'object'
          ? committed(given, e.n, member, 'stance')
          : { value: text(given), commitment: null, n: e.n, subject: member }
      if (stance.value === null || !stances.includes(stance.value)) {
        throw new Error(`motion: entry ${e.n} gives ${motion} the stance ${JSON.stringify(given)}, which is none`)
      }
      s.votes.set(receipt, { receipt, motion, member, stance, at: e.date, circle: m.circle })
      return s
    }
    case 'cast': {
      const motion = String(e.p.motion)
      const m = open(s, motion, e.n, 'casts a ballot on')
      const receipt = Number(e.p.receipt)
      if (s.ballots.has(receipt)) {
        throw new Error(`motion: entry ${e.n} casts ballot ${receipt}, which is already there`)
      }
      const options = [...s.options.values()].filter((o) => o.motion === motion).length
      if (options < 2) {
        throw new Error(`motion: entry ${e.n} casts a ballot on ${motion}, which offers ${options} ${options === 1 ? 'option' : 'options'}: a ranked ballot weighs two or more. Give a stance on it.`)
      }
      const member = String(e.p.member)
      const given = e.p.ranks
      if (!given || typeof given !== 'object' || Array.isArray(given)) {
        throw new Error(`motion: entry ${e.n} casts the ranks ${JSON.stringify(given)} on ${motion}, which are none`)
      }
      const secret = '$commit' in given
      const wrong = secret ? null : ranking(motion, options, given as Record<string, unknown>)
      if (wrong) {
        throw new Error(`motion: entry ${e.n} casts a ballot: ${wrong}`)
      }
      const ranks: Said = secret
        ? committed(given, e.n, member, 'ranks')
        : { value: canonical(given as Record<string, unknown>), commitment: null, n: e.n, subject: member }
      s.ballots.set(receipt, { receipt, motion, member, ranks, at: e.date, circle: m.circle })
      return s
    }
    case 'closed': {
      const motion = String(e.p.motion)
      const m = s.motions.get(motion)
      if (!m) {
        throw new Error(`motion: entry ${e.n} closes ${motion}, which the motions do not hold`)
      }
      if (m.closed !== null) {
        throw new Error(`motion: entry ${e.n} closes ${motion}, closed on ${m.closed}`)
      }
      if (e.p.cutoff === null || e.p.cutoff === undefined) {
        throw new Error(`motion: entry ${e.n} closes ${motion} at no cutoff`)
      }
      s.motions.set(motion, { ...m, closed: e.date, cutoff: Number(e.p.cutoff) })
      return s
    }
    case 'adopted': {
      if (!text(e.p.policy)) {
        return s
      }
      const a = s.actions.get(acted({ motion: String(e.p.motion), n: Number(e.p.n) }))
      if (!a || a.kind !== 'policy') {
        throw new Error(`motion: entry ${e.n} adopts ${e.p.motion}/${e.p.n}, which is no policy its motion carries`)
      }
      if (a.args.kind === 'procedure') {
        const marked = marks(String(a.args.wording ?? ''))
        if (marked.procedure && !s.procedures.has(marked.procedure)) {
          s.procedures.set(marked.procedure, marked.method)
        }
      }
      return s
    }
    case 'erased': {
      const profile = e.classes.includes('profile')
      const books = e.classes.includes('books')
      if (profile) {
        for (const [id, m] of s.motions) {
          s.motions.set(id, { ...m, title: erase(m.title, e.subject), body: erase(m.body, e.subject) })
        }
        for (const [id, o] of s.options) {
          s.options.set(id, { ...o, text: erase(o.text, e.subject) })
        }
        for (const [id, g] of s.messages) {
          s.messages.set(id, { ...g, body: erase(g.body, e.subject) })
        }
      }
      if (books) {
        for (const [id, v] of s.votes) {
          s.votes.set(id, { ...v, stance: erase(v.stance, e.subject) })
        }
        for (const [id, b] of s.ballots) {
          s.ballots.set(id, { ...b, ranks: erase(b.ranks, e.subject) })
        }
      }
      return s
    }
  }
}

// The state the log's founding, its first entry, carries, as evolve
// holds it, each row as its table held it but a message's mentions and
// links, each personal value the commitment the founding keeps, and the
// procedures it carried beside the built-in ones; none for any other
// entry.
export function founded(entry: Entry): Evolved | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const s = empty()
  const kept = (v: unknown, subject: string, what: string): Said =>
    v === null || v === undefined ? { value: null, commitment: null, n: entry.n, subject } : committed(v, entry.n, subject, what)
  for (const r of rows('motion.procedure')) {
    s.procedures.set(String(r.id), String(r.method))
  }
  for (const r of rows('motion.motion')) {
    const proposer = String(r.proposer)
    s.motions.set(String(r.id), {
      id: String(r.id), circle: String(r.circle), author: String(r.author), proposer, title: kept(r.title, proposer, 'title'),
      method: String(r.method), procedure: String(r.procedure), ballot: String(r.ballot), proposed: day(r.proposed), deadline: day(r.deadline),
      body: kept(r.body, proposer, 'body'), closed: r.closed === null || r.closed === undefined ? null : day(r.closed),
      cutoff: r.cutoff === null || r.cutoff === undefined ? null : Number(r.cutoff),
    })
  }
  for (const r of rows('motion.option')) {
    const proposer = String(r.proposer)
    const o = {
      motion: String(r.motion), n: Number(r.n), proposer, text: kept(r.text, proposer, 'option'), link: text(r.link),
      version: text(r.version), hash: text(r.hash), attachment: text(r.attachment), circle: String(r.circle),
    }
    s.options.set(acted(o), o)
  }
  for (const r of rows('motion.action')) {
    const a = {
      motion: String(r.motion), n: Number(r.n), kind: String(r.kind), args: json(r.args) ?? {},
      option: r.option === null || r.option === undefined ? null : Number(r.option), circle: String(r.circle),
    }
    s.actions.set(acted(a), a)
  }
  for (const r of rows('motion.vote')) {
    const member = String(r.member)
    s.votes.set(Number(r.receipt), {
      receipt: Number(r.receipt), motion: String(r.motion), member, stance: kept(r.stance, member, 'stance'), at: day(r.at), circle: String(r.circle),
    })
  }
  for (const r of rows('motion.ballot')) {
    const member = String(r.member)
    s.ballots.set(Number(r.receipt), {
      receipt: Number(r.receipt), motion: String(r.motion), member, ranks: kept(r.ranks, member, 'ranks'), at: day(r.at), circle: String(r.circle),
    })
  }
  for (const r of rows('motion.message')) {
    const member = String(r.member)
    s.messages.set(Number(r.receipt), {
      receipt: Number(r.receipt), motion: String(r.motion), member, reply: r.reply === null || r.reply === undefined ? null : Number(r.reply),
      body: kept(r.body, member, 'message'), at: day(r.at), circle: String(r.circle),
    })
  }
  return s
}

// The people whose data entry `entry` erased, each with the classes it
// erased, each `$erasure` its payload keeps naming one as its subject, as
// `cella.fold_erasures` reads them.
export function erased(entry: Entry): { subject: string; classes: string[] }[] {
  const found: { subject: string; classes: string[] }[] = []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk)
    } else if (v && typeof v === 'object') {
      for (const [k, w] of Object.entries(v)) {
        const e = w as { subject?: string; erased?: string[] }
        if (k === '$erasure' && e.subject && Array.isArray(e.erased)) {
          found.push({ subject: e.subject, classes: e.erased.map(String) })
        }
        walk(w)
      }
    }
  }
  walk(entry.payload)
  return found
}

// The state a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it, a motion
// another slice's entry proposes by the proposal `proposes` reads from
// it, and a founding motion by the events its entry makes. An entry's erasures follow its event, as its folds are followed by
// them.
export function replay(entries: Iterable<Entry>, proposes?: (entry: Entry) => Record<string, unknown> | null): Evolved {
  let state = empty()
  for (const entry of entries) {
    state = founded(entry) ?? state
    const own = entry.op === 'motion:motion:found' ? founding(entry) : [event(entry, proposes)]
    for (const was of own) {
      if (was) {
        const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
        state = evolve(state, e)
      }
    }
    for (const { subject, classes } of erased(entry)) {
      state = evolve(state, { type: 'erased', n: entry.n, subject, classes })
    }
  }
  return state
}

// Every commitment the state holds to a personal value, as
// `cella.commitment` keeps it: its field, its subject, the entry that
// made it and the commitment, in hex.
export function commitments(s: Evolved): string[] {
  const all: [string, Said][] = [
    ...[...s.motions.values()].flatMap((m): [string, Said][] => [['motion.motion.title', m.title], ['motion.motion.body', m.body]]),
    ...[...s.options.values()].map((o): [string, Said] => ['motion.option.text', o.text]),
    ...[...s.messages.values()].map((g): [string, Said] => ['motion.message.body', g.body]),
    ...[...s.votes.values()].map((v): [string, Said] => ['motion.vote.stance', v.stance]),
    ...[...s.ballots.values()].map((b): [string, Said] => ['motion.ballot.ranks', b.ranks]),
  ]
  return all.flatMap(([field, v]) => (v.commitment ? [`${field} ${v.subject} ${v.n} ${v.commitment}`] : []))
}

// What a write of a motion's page would leave it, as the page shows at
// once while the write is under way (immediate intent): none of its
// writes. A close is a verdict (`commands.ts`): what it decides, passed or
// rejected by the stances its cutoff fixes, those its roll counts that
// day and its quorum, is the notary's to count, so its page draws it
// pending until the entry settles, never a predicted Carried. A stance's
// receipt is the server's too, and on a secret ballot its commitment;
// a message, and a proposal, make no event of a motion it holds. The
// server's guard decides whether each write may be made.
export function intended(_action: string, _s: Detail, _by: { actor: string; day: string }): Detail | null {
  return null
}
