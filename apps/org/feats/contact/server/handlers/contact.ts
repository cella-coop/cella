import { atomic, call, erasure, personal, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { decide, words, type Declared } from '@cella/org-models'
import { entering } from '@cella/org-person/api'
import { actions } from '../../shared/models/commands.ts'
import type { Add, Archive, Changed, Erase, Erased, Fields, Update } from '../../shared/models/contact.ts'
import { breaks, event, step, versions, type Evolved, type Personal } from '../../shared/models/evolve.ts'
import { known, rules } from '../../shared/models/rules.ts'
import type { By, Contacts, Held, Open } from '../ports/index.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// A refusal in a rule's words, its reason and its fix, each `{field}`
// the value `state` holds, as its guard says them.
export const refusing = (rule: Declared, state: Parameters<typeof words>[1]): Error => {
  const { reason, fix } = words(rule, state)
  return refusal(reason, fix)
}

// Each handler reaches the database only through the Contacts port, which
// `open` opens on the reader's connection for its load and on the write's
// transaction for the rest; the api hands it the pg driver. Each add,
// update, archive and erase takes a list of items and runs them as one
// call, each item's write a load, a decide, an evolve and an append
// (architecture/code.md, "Handlers", "Plural calls"); the guards and the
// triggers still judge each item as the notary settles it, the authority.

// A call of `op`, each item's write its spec, the atomic its label
// declares or its caller asks where the label leaves it to them.
const calling = <T, L>(op: Command, specs: Write<T, L>[], deps: Deps, asked?: boolean): Promise<Called<T>> =>
  call(deps, op, atomic(actions[op], asked), specs)

// The columns a write may set, in a fixed order; nothing else reaches SQL.
const columns = ['kind', 'name', 'form', 'email', 'phone', 'address', 'parent', 'tags', 'client', 'archived'] as const

// Those registered as personal data in `cella.personal`: the log commits
// to their values under fresh salts, and the vault keeps them.
const personals = new Set<string>(['name', 'email', 'phone', 'address'])

// What of a person contact is core person's, and none of the contact's.
const core = ['name', 'email', 'phone'] as const

const given = (fields: Fields) => columns.filter((c) => fields[c] !== undefined)

// The personal values a write gives, as the command gives them, which
// the append writes and the vault keeps.
const own = (fields: Fields): Partial<Record<Personal, unknown>> =>
  Object.fromEntries(given(fields).filter((c) => personals.has(c)).map((c) => [c, fields[c] ?? null]))

// A personal value stands as a commitment the notary makes as it settles;
// evolve reads only that it is there.
const pending = (v: unknown) => (v === null || v === undefined ? null : { $commit: '' })

// The command read as the domain event its entry will be, by the actor on
// the verdict date: the fields it changes and their values, each personal
// one its commitment.
const happened = (op: Command, contact: string, names: string[], fields: Fields & { person?: string }, by: By) =>
  event({
    n: 0,
    op,
    actor: by.actor,
    date: by.today,
    payload: {
      contact,
      fields: names,
      values: Object.fromEntries(names.map((c) => {
        const v = fields[c as keyof typeof fields]
        return [c, personals.has(c) ? pending(v) : (v ?? null)]
      })),
    },
    v: versions,
  })!

// Judges what evolve leaves, before anything is written: a contact
// breaking what its triggers hold is refused in their words, and an
// erasure by contact's rules, in the rule's.
const decided = (op: Command, s: Evolved): Evolved => {
  const broken = breaks(s)
  if (broken) {
    throw refusal(broken)
  }
  const state = { named: s.id, id: s.id, kind: s.kind, person: s.person, subject: s.id, details: s.person }
  const refused = decide(rules, op, state)
  if (refused) {
    throw refusing(refused, state)
  }
  return s
}

// Evolves the contact the command names, as its reader loaded it, by the
// command's event, judges it and appends what evolve left only where the
// contact is still at the version it was loaded at. At rung 1 the server
// applies writes in receipt order, so the last write to a field wins it,
// field by field. It
// returns what evolve left, the fields the write names and the contact's
// owning circle, read from it, which the guards read; a write over no
// contact, or one its reader cannot read, is refused at its load.
async function evolving(port: Contacts, op: Command, id: string, fields: Fields, loaded: Held) {
  const by = await port.by()
  const names = given(fields)
  const next = decided(op, step(loaded.contact, happened(op, id, names, fields, by)))
  if (!(await port.append(next, loaded, own(fields)))) {
    throw refusal(`${id} moved on since it was read`)
  }
  return { next, circle: loaded.circle, names }
}

// A contact as its reader loads it, before the write's transaction: one
// not there, or one they cannot read, refused in the same words, in its
// guards', so a refusal never tells that a contact exists.
export const loading = (id: string, open: Open) => async (db: Db): Promise<Held> => {
  const held = await open(db).load(id)
  if (!held) {
    throw refusing(known, { named: id })
  }
  return held
}

// What the log commits to: the fields changed and their values, each
// personal one marked for the notary to commit to.
const changed = (fields: Fields) => (v: Changed) => ({
  ...v,
  fields: [...v.fields],
  values: Object.fromEntries(
    given(fields).map((c) => [c, personals.has(c) ? personal(`contact.contact.${c}`, v.contact, fields[c] ?? null) : (fields[c] ?? null)]),
  ),
})

// Adds a company with its own name, or a person, who is a core person by
// the address `person` names: one the coop knows already keeps their
// name, email and phone, and one new to it is brought in with those the
// write gives, in its transaction, its payload committing to them as
// core's. Evolved from none and judged, it is refused naming an id the
// coop holds already, read in its transaction, which sees every contact,
// since an id must be free of all of them, not only of those its writer
// reads; and a person naming no address in
// `contact.person_is_core`'s words.
const adding = (input: Add, open: Open): Write<Changed> => {
  const { id, person, ...rest } = input
  const fields: Fields = person ? Object.fromEntries(Object.entries(rest).filter(([c]) => !(core as readonly string[]).includes(c))) : rest
  // Whether the contact brought a new person in, so its payload commits
  // to what it gave them.
  let fresh = false
  return {
    op: 'contact:contact:add' satisfies Command,
    request: input,
    state: async (tx) => {
      const op = 'contact:contact:add'
      const port = open(tx)
      const loaded = await port.load(id)
      const by = await port.by()
      if (loaded) {
        throw refusal(`a contact ${id} exists already: give it another id`)
      }
      const names = [...given(fields), ...(person ? ['person'] : [])]
      const next = decided(op, step(null, happened(op, id, names, { ...fields, ...(person ? { person } : {}) }, by)))
      if (person) {
        fresh = (await entering(tx, { address: person, name: input.name, email: input.email, phone: input.phone })).new
      }
      await port.append(next, null, own(fields))
      const circle = await port.circle(id)
      if (!circle) {
        throw refusing(known, { named: id })
      }
      return { contact: id, fields: names, circle }
    },
    payload: (v) => {
      const logged = changed(fields)(v)
      if (!person) {
        return logged
      }
      return {
        ...logged,
        values: { ...logged.values, person },
        ...(fresh
          ? { entered: Object.fromEntries(core.map((c) => [c, personal(`person.person.${c}`, person, input[c] ?? null)])) }
          : {}),
      }
    },
  }
}

export async function add(items: readonly Add[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Changed>> {
  return calling('contact:contact:add', items.map((i) => adding(i, open)), deps, o.atomic)
}

const updating = (input: Update, open: Open): Write<Changed, Held> => ({
  op: 'contact:contact:update' satisfies Command,
  request: input,
  load: loading(input.id, open),
  state: async (tx, _, loaded) => {
    const { circle, names } = await evolving(open(tx), 'contact:contact:update', input.id, input.fields, loaded)
    return { contact: input.id, fields: names, circle }
  },
  payload: changed(input.fields),
})

export async function update(items: readonly Update[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Changed>> {
  return calling('contact:contact:update', items.map((i) => updating(i, open)), deps, o.atomic)
}

// Hides the contact from lists; it stays for the books, and the invoices
// that name it are untouched.
const archiving = (input: Archive, open: Open): Write<Changed, Held> => {
  const fields: Fields = { archived: true }
  return {
    op: 'contact:contact:archive' satisfies Command,
    request: input,
    load: loading(input.id, open),
    state: async (tx, _, loaded) => {
      const { circle, names } = await evolving(open(tx), 'contact:contact:archive', input.id, fields, loaded)
      return { contact: input.id, fields: names, circle }
    },
    payload: changed(fields),
  }
}

export async function archive(items: readonly Archive[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Changed>> {
  return calling('contact:contact:archive', items.map((i) => archiving(i, open)), deps, o.atomic)
}

// Erases a person's contact data and archives them: the contact's own,
// and their core person's contact details with it. The notary deletes it
// from the vault and redacts it as the write settles, and refuses any
// later value for them. A company is refused by contact's rules before it
// is written, and `contact.erases` judges it again. The payload names the
// contact's circle, read from it, which the guards read.
const erasing = (input: Erase, open: Open): Write<Erased, Held> => ({
  op: 'contact:contact:erase' satisfies Command,
  request: input,
  load: loading(input.id, open),
  state: async (tx, _, loaded) => {
    const { next, circle } = await evolving(open(tx), 'contact:contact:erase', input.id, {}, loaded)
    return { contact: input.id, person: next.person, circle }
  },
  payload: (v) => ({
    contact: v.contact,
    circle: v.circle,
    erasure: erasure(v.contact, ['contact']),
    ...(v.person ? { details: erasure(v.person, ['contact']) } : {}),
  }),
})

export async function erase(items: readonly Erase[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Erased>> {
  return calling('contact:contact:erase', items.map((i) => erasing(i, open)), deps, o.atomic)
}
