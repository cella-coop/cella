import type { Permission } from '@cella/org-commands'
import type { Deps } from './index.ts'
import type { Command, Done, Form, Slice } from './slice.ts'

// A domain event a plugin hooks: an entry of one of its host's public
// writes, settled, with its request: a decision's, which its writer
// signed, or an in-transaction effect's own, which is never signed.
export interface Event {
  op: Permission
  entry: number
  request: unknown
}

// What a call hands the write it runs: its form's fields, by name.
export type Input = Record<string, string | string[]>

// Runs one of the owner's published writes as the acting person: once the
// write it hooks has committed, a write of its own, in a transaction of
// its own, citing the event it follows (`ensue`); along a requirement
// edge, an effect of that write, in its transaction (`carry`). The write
// is taken from the owner's `Slice` api by the effect, and refused unless
// it is one the owner publishes, so an effect reaches nothing else.
export type Call = (write: Command, input?: Input, id?: string) => Promise<Done>

// An effect: the op of a host's public write, and what to do once an entry
// of it has settled.
export interface Hook {
  event: Permission
  run: (event: Event, call: Call) => Promise<void>
}

// A host's public domain event as a plugin imports it: a handle the
// plugin's server barrel exports, by its noun and verb, so an effect names
// what it hooks by an import, never by the op as a string
// (_corpus/doc/architecture/axioms.md, "IV. Composition"). It is an instance of a
// class with a private field, which only `domainEvent` makes, handing its
// constructor `mint`, a key this module never exports: so the type check
// refuses one a plugin writes by hand or copies from another's parts,
// `{ ...events.itemAgree, op }` among them, and `on` refuses it at run
// time.
const mint: unique symbol = Symbol('domain event')

class DomainEvent {
  readonly #minted = true
  readonly spec = 'event' as const
  readonly op: Permission

  constructor(key: typeof mint, op: Permission) {
    if (key !== mint) {
      throw new Error("a domain event's handle is made only by core's domainEvent: import it from the plugin's server barrel")
    }
    this.op = op
    Object.freeze(this)
  }

  static made(value: unknown): value is DomainEvent {
    return typeof value === 'object' && value !== null && #minted in value
  }
}

export type { DomainEvent }

export const domainEvent = (op: Permission): DomainEvent => new DomainEvent(mint, op)

export const on = (event: DomainEvent, run: Hook['run']): Hook => {
  if (!DomainEvent.made(event)) {
    throw new Error("an effect hooks an event that is no handle core made, but one written by hand or copied from another's parts: hook the handle its server barrel exports")
  }
  return { event: event.op, run }
}

// A plugin's server side: its name, `<owner>-<host>`, and its effects.
export interface Plugin {
  name: string
  effects: Hook[]
}

// The effects every plugin hooks, by the op they hook: those run once the
// write has committed (`hooks`), and those of a plugin along a
// requirement edge, run in its transaction (`carried`); and the writes
// the owner of each publishes, which alone its calls may run, with the
// ops the owner declares public, which alone a carried call may run.
export interface Registry {
  hooks(op: Permission): Hook[]
  carried(op: Permission): Hook[]
  writes(hook: Hook): { owner: string; writes: ReadonlySet<Command>; open: ReadonlySet<Permission> }
}

// The writes a slice publishes: those its collections, the collections it
// extends and its settings pages serve, of its own ops.
const publishedBy = (slices: Slice[], feat: string): Set<Command> =>
  new Set(
    slices
      .filter((s) => s.name.split('/')[0] === feat)
      .flatMap((s) => [...Object.values(s.collections ?? {}), ...Object.values(s.extends ?? {}), ...Object.values(s.settings ?? {})])
      .flatMap((c) => Object.values(c.actions ?? {}))
      .filter((a) => a.op.startsWith(`${feat}:`)),
  )

// A form of the fields a call hands its write, with no files.
const formOf = (input: Input): Form => ({
  get: (name) => [input[name] ?? ''].flat()[0] ?? '',
  all: (name) => [input[name] ?? []].flat(),
  file: () => null,
})

// A call this many causes from the write a person made is refused
// (architecture/plugins.md, "How a plugin acts").
export const DEEPEST = 3

// Wires the plugins the shell lists beside its slices, refusing, as the
// shell loads, a plugin not named by two feats the slices mount, two of
// one name, an effect hooking an op its host does not declare public, and
// a cycle among the plugins' subscriptions. `along` names the plugins
// along a requirement edge, whose owner its host's `feat.toml` requires or
// which requires its host, as the registry `cella registry` writes lists
// them: their effects run in the transaction of the write they hook.
export function wire(slices: Slice[], plugins: readonly Plugin[], along: readonly string[] = []): Registry {
  const feats = new Set(slices.map((s) => s.name.split('/')[0]))
  const published = (feat: string) => new Set(slices.filter((s) => s.name.split('/')[0] === feat).flatMap((s) => s.public ?? []))
  const hooks = new Map<Permission, Hook[]>()
  const carried = new Set<Hook>()
  const owners = new Map<Hook, { owner: string; writes: ReadonlySet<Command>; open: ReadonlySet<Permission> }>()
  const names = new Map<Hook, string>()
  const named = new Set<string>()
  for (const p of plugins) {
    const [owner, host, ...rest] = p.name.split('-')
    if (!owner || !host || rest.length || owner === host) {
      throw new Error(`the plugin ${p.name} is not named <owner>-<host>, two feats`)
    }
    for (const feat of [owner, host]) {
      if (!feats.has(feat)) {
        throw new Error(`the plugin ${p.name} ties ${feat}, which no slice mounts`)
      }
    }
    if (named.has(p.name)) {
      throw new Error(`two plugins are named ${p.name}`)
    }
    named.add(p.name)
    const hosted = published(host)
    const writes = publishedBy(slices, owner)
    const open = published(owner)
    for (const h of p.effects) {
      owners.set(h, { owner, writes, open })
      names.set(h, p.name)
      if (!hosted.has(h.event)) {
        throw new Error(`${p.name} hooks ${h.event}, which ${host} does not declare public; a plugin hooks only its host's public domain events`)
      }
      hooks.set(h.event, [...(hooks.get(h.event) ?? []), h])
      if (along.includes(p.name)) {
        carried.add(h)
      }
    }
  }
  const stray = along.find((name) => !named.has(name))
  if (stray) {
    throw new Error(`the registry lists ${stray} along a requirement edge, and no plugin of that name is wired`)
  }
  refuseCycles(hooks, owners, names)
  return {
    hooks: (op) => (hooks.get(op) ?? []).filter((h) => !carried.has(h)),
    carried: (op) => (hooks.get(op) ?? []).filter((h) => carried.has(h)),
    writes: (hook) => owners.get(hook) ?? { owner: '', writes: new Set(), open: new Set() },
  }
}

// Refuses a cycle among the plugins' subscriptions: an effect calls only
// its owner's published writes, so it leads to the effects hooking the
// ops of those writes, and a path of them back to where it began is
// refused, naming each plugin, the event it hooks and the write it calls.
// The depth of three causes still holds what no plugin declares, the
// effects a write settles in its own transaction.
function refuseCycles(
  hooks: ReadonlyMap<Permission, Hook[]>,
  owners: ReadonlyMap<Hook, { writes: ReadonlySet<Command> }>,
  names: ReadonlyMap<Hook, string>,
): void {
  const clear = new Set<Hook>()
  const path: { hook: Hook; calls: Permission }[] = []
  const visit = (hook: Hook): void => {
    const at = path.findIndex((p) => p.hook === hook)
    if (at >= 0) {
      const ring = path.slice(at)
      const [first, ...rest] = ring
      const said = [
        `${names.get(first.hook)} hooks ${first.hook.event} and calls ${first.calls}`,
        ...rest.map((p) => `which ${names.get(p.hook)} hooks and calls ${p.calls}`),
        `which ${names.get(first.hook)} hooks`,
      ]
      throw new Error(`the plugins' subscriptions form a cycle: ${said.join(', ')}; no plugin's effects may lead back to it`)
    }
    if (clear.has(hook)) {
      return
    }
    for (const write of owners.get(hook)?.writes ?? []) {
      for (const next of hooks.get(write.op) ?? []) {
        path.push({ hook, calls: write.op })
        visit(next)
        path.pop()
      }
    }
    clear.add(hook)
  }
  for (const hook of owners.keys()) {
    visit(hook)
  }
}

// A write's deps that hear each entry it settles, its decision's and each
// effect's in its transaction, as its reactions are run; `events` reads
// them once it is done. An attempt `write` ran again, or an effect rolled
// back, may be heard and never settle, so `ensue` keeps only what its
// outcome names settled.
export function heard(deps: Deps): { deps: Deps; events: () => Event[] } {
  const events: Event[] = []
  const hear = deps.hear
  return {
    deps: {
      ...deps,
      hear: (op, request, entry) => {
        events.push({ op, entry, request })
        hear?.(op, request, entry)
      },
    },
    events: () => events,
  }
}

// A call of a write its owner does not publish, failed and never run; none
// for one it does.
function unpublished(owner: string, writes: ReadonlySet<Command>, write: Command, op: Permission): Done | undefined {
  if (write && typeof write === 'object' && writes.has(write)) {
    return undefined
  }
  const what = typeof write === 'function' ? 'a function' : (write as Partial<Command> | undefined)?.op ? `${write.op}` : 'no write'
  return { op, state: 'failed', reason: `an effect of a plugin owned by ${owner} called ${what}, which ${owner} does not publish; an effect calls only its owner's published writes, from its owner's api`, then: [] }
}

// A carried call of a write its owner publishes but does not declare
// public, failed and never run: the notary lets an effect follow its
// host's entry only under a `cella.follows` row, and `cella migrate`
// registers one for each of the owner's public ops alone, as
// `apps/org/public.json` lists them; none for one that is public.
function closed(owner: string, open: ReadonlySet<Permission>, write: Command): Done | undefined {
  if (open.has(write.op)) {
    return undefined
  }
  return { op: write.op, state: 'failed', reason: `an effect of a plugin along a requirement edge owned by ${owner} called ${write.op}, which ${owner} does not declare public; a carried effect calls only its owner's public writes, the ops that may follow its host's, so declare ${write.op} public in its slice or run the plugin after the write commits`, then: [] }
}

// What a carried effect's calls did: the entry they follow stands only
// with each of them settled, as with an effect `cella.follows` requires,
// so `write` refuses it, or forgoes it where it is itself an effect, when
// one is refused or failed.
export const needed = new WeakSet<Done>()

// Runs the effects hooked to an entry settled in a write's transaction by
// a plugin along a requirement edge (`Registry.carried`), in that
// transaction, as the shell's reactions run (`Deps.react`): `deps` holds
// the transaction and the entry, `deps.effect`, so each call is an effect
// of that entry, unsigned, citing it by `cella.follow` under the row
// `cella migrate` registers for the plugin, and judged by its guards as
// any write; a call of an owner's write that is not public fails unrun,
// since no row lets it follow (`closed`). Each call is `needed`: refused or failed, it refuses the
// entry it follows with it. The calls take turns on the one transaction,
// however an effect makes them; an effect that throws throws the write.
export async function carry(registry: Registry, op: Permission, request: unknown, deps: Deps): Promise<Done[]> {
  const entry = deps.effect?.cause
  if (entry === undefined) {
    return []
  }
  const out: Done[] = []
  for (const hook of registry.carried(op)) {
    const { owner, writes, open } = registry.writes(hook)
    let turn: Promise<unknown> = Promise.resolve()
    const calls: Promise<unknown>[] = []
    const one: Call = async (write, input = {}, id) => {
      const did = unpublished(owner, writes, write, (write as Partial<Command> | undefined)?.op ?? hook.event) ?? closed(owner, open, write) ?? (await write.run(formOf(input), deps, id)).done
      needed.add(did)
      out.push(did)
      return did
    }
    const call: Call = (write, input, id) => {
      const run = turn.then(() => one(write, input, id))
      turn = run.catch(() => undefined)
      calls.push(run)
      return run
    }
    await hook.run({ op, entry, request }, call)
    await Promise.all(calls)
  }
  return out
}

// The entries an outcome names settled, its own and its effects', by op.
const settled = (d: Done): string[] => [...(d.state === 'settled' && d.entry !== undefined ? [`${d.op} ${d.entry}`] : []), ...d.then.flatMap(settled)]

// Runs the effects hooked to the entries `d` settled, once its transaction
// has committed, as the person `deps` acts for: each effect's calls are
// writes of their own, each signed by that person's device with its
// request naming the entry it follows (`Deps.cause`), and what each
// settles is hooked in turn, `DEEPEST` causes from the person's write at
// most. Returns what the effects did, which is `d`'s `after`; an effect
// that throws is a failed outcome under its hook's event, and never
// touches `d`, already committed.
export async function ensue(registry: Registry, d: Done, events: Event[], deps: Deps, depth = 1): Promise<Done[]> {
  const keep = new Set(settled(d))
  // The last heard of each entry: an attempt `write` ran again after a
  // deadlock or a serialization failure is heard before the one that
  // settled, and may have asked otherwise.
  const latest = new Map<string, Event>()
  for (const e of events) {
    const key = `${e.op} ${e.entry}`
    latest.delete(key)
    latest.set(key, e)
  }
  const out: Done[] = []
  // A run's calls take turns: the acting person's device signs one write
  // at a time through the run's one relay, so a call waits for the one
  // before it to finish, however the effect calls them, and `ensue` waits
  // for every call an effect made before it returns.
  let turn: Promise<unknown> = Promise.resolve()
  const calls: Promise<unknown>[] = []
  for (const [key, e] of latest) {
    if (!keep.has(key)) {
      continue
    }
    for (const hook of registry.hooks(e.op)) {
      const { owner, writes } = registry.writes(hook)
      const one: Call = async (write, input = {}, id) => {
        const op = (write as Partial<Command> | undefined)?.op ?? hook.event
        const stray = unpublished(owner, writes, write, op)
        if (stray) {
          out.push(stray)
          return stray
        }
        if (depth > DEEPEST) {
          const refused: Done = { op, state: 'failed', reason: `${op} would be ${depth} causes from the write a person made: a plugin's effect goes ${DEEPEST} deep at most`, then: [] }
          out.push(refused)
          return refused
        }
        const h = heard({ ...deps, cause: e.entry })
        let did: Done
        try {
          did = (await write.run(formOf(input), h.deps, id)).done
        } catch (err) {
          did = { op, state: 'failed', reason: (err as Error).message, then: [] }
        }
        // What it settled is hooked in turn, its effects' among them
        // where it was itself refused after they settled.
        const after = await ensue(registry, did, h.events(), deps, depth + 1)
        if (after.length) {
          did.after = after
        }
        out.push(did)
        return did
      }
      const call: Call = (write, input, id) => {
        const run = turn.then(() => one(write, input, id))
        turn = run.catch(() => undefined)
        calls.push(run)
        return run
      }
      try {
        await hook.run(e, call)
      } catch (err) {
        out.push({ op: hook.event, state: 'failed', reason: (err as Error).message, then: [] })
      }
    }
  }
  await Promise.allSettled(calls)
  return out
}
