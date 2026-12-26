import type { Pending, Permission, Refused, Settled } from '@cella/org-commands'
import type { Called, Db, Deps } from './index.ts'
import type { Read } from './read.ts'
import type { Query } from './query.ts'

// What one write did, as the shell shows it: the op, its outcome, and its
// effects, the writes that reacted to it in its transaction, such as the
// admissions a passing close carries.
export interface Done {
  op: Permission
  // `failed` is a write that never reached a verdict: no device could sign
  // it, or the handler threw on input it could not take.
  state: 'settled' | 'pending' | 'refused' | 'failed'
  // The log entry a settled write appended, or the one recording an
  // effect forgone.
  entry?: number
  // The last verdict a refusal was judged after.
  verdict?: number
  // The receipt a pending write holds.
  receipt?: number
  reason?: string
  // An effect refused, rolled back to its savepoint and recorded forgone,
  // while the decision it follows stands.
  forgone?: boolean
  then: Done[]
  // What plugins' effects did once its transaction had committed, each a
  // write of its own citing it (architecture/plugins.md, "How a plugin acts").
  after?: Done[]
  // The form's fields already written by a write of several that stopped
  // part-way, such as the cells of a week before its first refusal: the
  // form empties them, so trying again sends only the rest.
  spent?: string[]
}

// The effects `write` ran in the transaction of each outcome it returned,
// and the outcomes that are effects forgone, which `done` reads.
export const outcomes = new WeakMap<object, Done[]>()
export const forgone = new WeakSet<object>()

// The handler's outcome, made plain for the page, with its effects.
export function done(op: Permission, outcome: Settled<unknown> | Pending | Refused, then: Done[] = []): Done {
  const effects = [...(outcomes.get(outcome) ?? []), ...then]
  switch (outcome.state) {
    case 'settled':
      return { op, state: 'settled', entry: outcome.entry, then: effects }
    case 'pending':
      return { op, state: 'pending', receipt: outcome.receipt, then: effects }
    case 'refused':
      return forgone.has(outcome)
        ? { op, state: 'refused', entry: outcome.verdict, verdict: outcome.verdict, reason: outcome.reason, forgone: true, then: effects }
        : { op, state: 'refused', verdict: outcome.verdict, reason: outcome.reason, then: effects }
  }
}

// A file a form carries: its name and media type as the browser gave
// them, and its bytes.
export interface Upload {
  name: string
  type: string
  bytes: Uint8Array
}

// A form's fields, as an action reads them, and the files it carries.
export interface Form {
  get(name: string): string
  all(name: string): string[]
  file(name: string): Upload | null
}

// What a form field holds: a text, a list of texts, a file, or one of
// core's field types, each typed as text (architecture/shells.md, "Rest").
export type FieldKind = 'text' | 'texts' | 'file' | 'number' | 'money' | 'date' | 'ref'

export const FIELD_KINDS: readonly FieldKind[] = ['text', 'texts', 'file', 'number', 'money', 'date', 'ref']

// One field a command's form reads, as its action declares it: its kind,
// whether a post must carry it, for a choice the values it takes, and
// for money the currency its amount is typed in, `base`, the org's base
// currency, or the name of the field that carries it.
export interface FormField {
  kind: FieldKind
  required?: boolean
  values?: readonly string[]
  currency?: string
}

// Every field a command's form reads, by its name, declared once beside
// its reader: the description writes them into the command's body, the
// cli lists them as its flags, and the form the reader is handed reads
// no other. A name `<family>.*` declares a family, every field named
// `<family>.<name>`, its names known only as the form is read, as a
// motion's arguments are its kind's.
export type FormFields = Readonly<Record<string, FormField>>

// The field `fields` declares by `name`: its own, else its family's.
export function fieldOf(fields: FormFields, name: string): FormField | undefined {
  if (Object.hasOwn(fields, name)) {
    return fields[name]
  }
  const dot = name.indexOf('.')
  const family = dot > 0 && dot < name.length - 1 ? `${name.slice(0, dot)}.*` : undefined
  return family && Object.hasOwn(fields, family) ? fields[family] : undefined
}

// `form` reading only the fields `fields` declares, each by its kind: a
// read of another is the action's own fault, refused naming the field,
// and so is a file read of a text field or a text read of a file.
export function declared(op: Permission, fields: FormFields, form: Form): Form {
  const field = (name: string, file: boolean) => {
    const f = fieldOf(fields, name)
    if (!f) {
      throw new Error(`${op}'s form reads ${name}, a field its action does not declare`)
    }
    if ((f.kind === 'file') !== file) {
      throw new Error(`${op}'s form reads ${name}, a ${f.kind} field, as ${file ? 'a file' : 'a text'}`)
    }
  }
  return {
    get: (name) => (field(name, false), form.get(name)),
    all: (name) => (field(name, false), form.all(name)),
    file: (name) => (field(name, true), form.file(name)),
  }
}

// A write from a page: the form's fields to the handler's input, through
// the handler. `id` is the item the page shows, if any. A plural
// command's action calls it with several items too (`call`, made by
// `plural`): each item's form and the record it is on, one call whose
// outcome is its `Done` beside what applied and what was refused, atomic
// where the caller asks it of a command that leaves it to them. `fields`
// are those its form reads, which every action of the tree declares
// (tools/forms.mjs).
export interface Command {
  op: Permission
  fields?: FormFields
  run(form: Form, deps: Deps, id?: string): Promise<{ done: Done; request: unknown }>
  call?(items: readonly Item[], deps: Deps, atomic?: boolean): Promise<{ done: Done; called: Called<unknown>; request: unknown[] }>
}

// One item of a plural call from a client: its fields, and the record it
// is on, if any.
export interface Item {
  form: Form
  id?: string
}

// An action over one handler: the form read into the handler's input, with
// the page's item and the actor, the handler run as the actor, its outcome
// made plain. The input is read from the database when it needs to be,
// such as a Loro update from the draft it edits. `fields` declares what
// the form reads, and the reader is handed a form reading no other.
export function command<I>(
  op: Permission,
  input: (form: Form, id: string | undefined, deps: Deps) => I | Promise<I>,
  handler: (input: I, deps: Deps) => Promise<Settled<unknown> | Pending | Refused>,
  fields?: FormFields,
): Command {
  return {
    op,
    ...(fields ? { fields } : {}),
    run: async (form, deps, id) => {
      const request = await input(fields ? declared(op, fields, form) : form, id, deps)
      return { request, done: done(op, await handler(request, deps)) }
    },
  }
}

// An item the command menu can jump to.
export interface Entry {
  id: string
  title: string
  sub?: string
}

// A live stream of an item, served as server-sent events at
// `/<collection>/<id>/<name>`: what changes on the item as it changes,
// such as a document's edits as members make them. `last` is the id of
// the last event the client saw, when it reconnects; `signal` aborts
// when it goes away. A stream reads; writes go through the actions.
export type Stream = (o: {
  using: <T>(fn: (db: Db) => Promise<T>) => Promise<T>
  id: string
  url: URL
  last: string | null
  signal: AbortSignal
}) => ReadableStream<Uint8Array>

// An item's bytes, served at `/<collection>/<id>/content`, such as a
// stored file: its name, media type and bytes, and whether its owner's
// guard lets the acting member open it; where it does not, an extension's
// `allows` may.
export interface Content extends Upload {
  open: boolean
}

// An item written in a standard's format, as a query the shells serve in
// it: its media type, the extension its file is named by, and the item as
// the reader of `db` reads it, written, or null where they read none.
// Formats are never shaken out of a build: an org may be sent any.
export interface Format {
  type: string
  extension: string
  read(db: Db, id: string): Promise<string | null>
}

// A collection a feat owns: its rows, one item, the items the command menu
// lists, and the writes its pages make. Its rows are a select the shell
// composes with its extensions' and pages in SQL; they may be the acting
// member's, as what waits on them, by `cella.reader()`. A collection that
// only gathers rows from the slices that know each kind has none of its
// own.
export interface Collection {
  list?: Read
  // The kind its records are named by where a field socket plugs it, as
  // a Ref names them, `tasks`: core's field engine gives its rows the
  // custom fields defined on that kind in the circles their reader reads
  // its records in, each a field of its own, each row's values served only
  // where field finds the reader reads that row's record.
  fields?: string
  // What the collection's header says about it as a whole, such as
  // whether the log verifies, and what its New form offers, which may be
  // the acting member's, as their week of time.
  about?(db: Db, actor?: string | null): Promise<unknown>
  // An item, given the page's address, as a report is given its span.
  item?(db: Db, id: string, query?: URLSearchParams): Promise<unknown | null>
  index?(db: Db): Promise<Entry[]>
  // Writes from the collection's page, such as a new item, and from an
  // item's page.
  actions?: Record<string, Command>
  // An item's live streams, by name.
  streams?: Record<string, Stream>
  // An item's bytes, for the acting member, or null where there are none.
  content?(db: Db, id: string, actor: string | null): Promise<Content | null>
  // The item written in a standard's format, by the format's name, served
  // at `/api/<collection>/<id>?format=<name>`: a query the shells serve in
  // a format, as an invoice in UBL, read as its reader.
  formats?: Record<string, Format>
  // Where its records keep a body, what core body's session reads of it,
  // which the shell hands the session as it mounts the slice.
  body?: Body
  // Whom a mention of an item may name, for the comment box's mention
  // picker: edit-time data, read by the browser only once the box
  // mounts, never awaited at SSR with the item itself.
  readers?(db: Db, id: string, actor: string | null): Promise<unknown>
}

// A collection's bodies, as core body's session reads them: a record's
// owning circle and its saved snapshot, each as the reader of `db` sees
// them, null where they see no such record or no body yet, and the name
// of the collection's write an editor's browser saves the body through,
// signed by its device; and, where the feat narrows who edits a body
// beyond who may discuss it, whether `actor` may.
export interface Body {
  circle(db: Db, id: string): Promise<string | null>
  saved(db: Db, id: string): Promise<Uint8Array | null>
  save: string
  edits?(db: Db, id: string, actor: string): Promise<boolean>
}

// Whether a person holds a power over a record of a circle, on the
// verdict date, by a mandate or a legal mandate, as the guard on every write with
// a power asks: what a live session asks again as its peers edit. The
// membership feat serves it; with no slice serving it, no one holds any.
export type May = (db: Db, actor: string, power: string, circle: string) => Promise<boolean>

// Why the reader may not make each of these writes on a record of each of
// these circles, asked before they make it, as the guard on every write
// with a power would answer at its verdict with no amount, in one read:
// the reason for each op over each circle it refuses alone, so a record's
// page asks of its own circle and a collection's of the circles of every
// row it draws at once. A circle null asks of no record, whether the
// reader holds the power at all. The membership feat serves it, as it
// serves `may`; with no slice serving it, every write is judged as it is
// made.
export type Judge = (db: Db, ops: Permission[], circles: (string | null)[]) => Promise<Judged[]>

export interface Judged {
  op: Permission
  circle: string | null
  reason: string
}

// What a graft, or the root, adds to a collection of a feat it joins:
// fields on each row by its id, data for the item's blocks, and writes.
// An item's data may depend on who looks: `actor` is the acting member's
// address, or null.
export interface Extension {
  // A select of `id` and the fields it adds to the row of that id, which
  // the shell joins to the owner's rows once.
  list?: string
  // Rows it adds to a collection that gathers them from the slices that
  // know each kind, as what waits on the acting member (`cella.reader()`):
  // each its own id.
  rows?: Read
  // What it adds to the collection's `about`, merged over the owner's,
  // such as the circles a new motion may be put in, or the acting
  // member's week of time.
  about?(db: Db, actor?: string | null): Promise<object>
  item?(db: Db, id: string, actor: string | null): Promise<unknown>
  actions?: Record<string, Command>
  // Whether the acting member may open an item's bytes that its owner's
  // guard keeps closed to them, as a power over expenses opens a receipt.
  allows?(db: Db, id: string, actor: string | null): Promise<boolean>
}

// Runs in the transaction of a settled write of the op, after its
// verdict, with its request: a slice's subscription to another slice's
// write, such as carrying out what a passed motion carries. Each write it
// makes is an effect citing the write it follows, which `cella.follows`
// lets follow it.
export type Reaction = (request: unknown, deps: Deps) => Promise<Done[]>

// One record of a file being imported, as a write: the line it was read
// from, what it is, and the write that makes it, as the importing member.
// A line that cannot be read is refused with why, and makes no write.
export interface Imported {
  line: number
  label: string
  op: Permission
  run?: (deps: Deps) => Promise<Settled<unknown> | Pending | Refused>
  refused?: string
}

// A kind of file a slice imports from another tool, such as members from
// a CSV or the books from a FEC: what it is, the formats it reads, and
// each record it reads as a write. `read` throws when the file is not of
// its kind.
export interface Importer {
  title: string
  formats: string
  read(text: string, db: Db): Promise<Imported[]>
}

// A settings page a slice serves at `/settings/<name>`, or, a page of one
// thing, at `/settings/<name>/<id>`: what it reads for the acting person,
// as their own name and devices, of that thing where it is one, none
// where there is none, and the writes that save it, as a collection's
// page makes them, given the thing's id as an item's are.
export interface SettingsPage {
  read(db: Db, actor: string, id?: string): Promise<unknown | null>
  actions?: Record<string, Command>
}

// How an invitation's link, `/join/<secret>`, is taken up: whom it
// invites while they have not taken it up, and the write that takes it
// up, which the invitee's first device signs, the device the browser made
// and posts. The shell serves the link's page and knows no feat; the
// membership feat serves this, and with no slice serving it a link is no
// one's.
export interface Joining {
  op: Permission
  invited(db: Db, secret: string): Promise<{ member: string; name: string } | null>
  accept(input: { member: string; secret: string; key: string; label: string }, deps: Deps): Promise<Settled<unknown> | Pending | Refused>
}

// How a scope whose log is empty is founded from its founding page,
// `/found`: the choices the template generator takes, each form offered
// by its id and name with the kinds its law admits, the sizes and the
// books values; the template it makes of the parameters, or why it makes
// none; the founder who signs a founding the page posts, its `chosen` as
// posted, by their address and device label, or none where it names
// none; and the founding itself, each founder's device as `keys` names
// it, signed by that first founder. The shell serves the page and knows
// no feat; membership-motion serves this, and with no slice serving it
// no page founds an org.
export interface Founds {
  op: Permission
  choices(db: Db): Promise<{ forms: { id: string; name: string; kinds: string[] }[]; sizes: string[]; books: string[] }>
  template(
    db: Db,
    p: { form: string; kind: string; size: string; books: string },
  ): Promise<{ template: { name: string; hash: string; actions: { kind: string; args: Record<string, unknown> }[] } } | { refused: { reason: string; fix: string } }>
  signer(chosen: string): { address: string; label: string } | null
  found(chosen: string, keys: ReadonlyMap<string, string>, deps: Deps): Promise<Settled<unknown> | Pending | Refused>
}

// A slice's server side, which the root mounts: the collections it owns,
// what it adds to the collections of the feats it joins or nests in, its reactions,
// the kinds of file it imports, the settings pages it serves, how an
// invitation's link is taken up, how a scope is founded from its
// founding page, and whether a person holds a power.
export interface Slice {
  // The feat's or graft's name, or `<name>/<part>` for one part of a
  // slice mounted in parts, as a feat a graft of the circles dissolved
  // into keeps what the graft added beside its own: `motion/circles`.
  name: string
  // The feat a nested feat nests in, whose collections it extends as a
  // graft extends those of the feats it joins.
  within?: string
  // A core feat of the app, whose collections any slice may extend,
  // since every feat builds on core: the circles, the people.
  core?: boolean
  collections?: Record<string, Collection>
  extends?: Record<string, Extension>
  on?: Partial<Record<Permission, Reaction>>
  // Its public domain events: the ops of its own writes a plugin may hook
  // (architecture/plugins.md, "How a plugin acts").
  public?: Permission[]
  // Its verdicts: the ops its labels mark `verdict` (`verdicts` in
  // `@cella/org-commands`), which a record's page judges by their own
  // guards before it draws them (architecture/code.md, "Immediate intent").
  verdicts?: Permission[]
  imports?: Record<string, Importer>
  settings?: Record<string, SettingsPage>
  joins?: Joining
  founds?: Founds
  may?: May
  judges?: Judge
  // Its queries written in SQL, by name, each a view of its own schema,
  // which the shell serves as any query.
  queries?: Record<string, Query>
  // The records it keeps that no collection of its own lists, by the kind
  // a Ref names them by, each kind's read of one as the viewer, null for
  // one they cannot read: a worker, `workers/<address>`, whose
  // attachments are served only behind that read.
  records?: Record<string, (db: Db, id: string) => Promise<unknown | null>>
  // The writes the scope makes of its own accord once due, as a motion
  // still open past its deadline closes itself: the shell sweeps them
  // (feats/motion/index.md, "At its deadline").
  due?: Due
}

// What comes due: the write a collection's pages run, `write` of
// `collection`, an extension's where one replaces it, and the ids of the
// records it is due on, read as no reader, each written as the scope.
export interface Due {
  collection: string
  write: string
  ids: (db: Db) => Promise<string[]>
}
