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

// Runs one of the owner's published writes as the acting person, a write
// of its own, in a transaction of its own, citing the event it follows:
// the write is taken from the owner's `Slice` api by the effect, and
// refused unless it is one the owner publishes, so an effect reaches
// nothing else.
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
// (_corpus/doc/architecture.md, "IV. Composition"). It is an instance of a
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

// The effects every plugin hooks, by the op they hook, and the writes
// the owner of each publishes, which alone its calls may run.
export interface Registry {
  hooks(op: Permission): Hook[]
  writes(hook: Hook): { owner: string; writes: ReadonlySet<Command> }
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
// (architecture.md, "How a plugin acts").
export const DEEPEST = 3

// Wires the plugins the shell lists beside its slices, refusing, as the
// shell loads, a plugin not named by two feats the slices mount, two of
// one name, an effect hooking an op its host does not declare public, and
// a cycle among the plugins' subscriptions.
export function wire(slices: Slice[], plugins: readonly Plugin[]): Registry {
  const feats = new Set(slices.map((s) => s.name.split('/')[0]))
  const published = (feat: string) => new Set(slices.filter((s) => s.name.split('/')[0] === feat).flatMap((s) => s.public ?? []))
  const hooks = new Map<Permission, Hook[]>()
  const owners = new Map<Hook, { owner: string; writes: ReadonlySet<Command> }>()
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
    const open = published(host)
    const writes = publishedBy(slices, owner)
    for (const h of p.effects) {
      owners.set(h, { owner, writes })
      names.set(h, p.name)
      if (!open.has(h.event)) {
        throw new Error(`${p.name} hooks ${h.event}, which ${host} does not declare public; a plugin hooks only its host's public domain events`)
      }
      hooks.set(h.event, [...(hooks.get(h.event) ?? []), h])
    }
  }
  refuseCycles(hooks, owners, names)
  return {
    hooks: (op) => hooks.get(op) ?? [],
    writes: (hook) => owners.get(hook) ?? { owner: '', writes: new Set() },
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
        if (!write || typeof write !== 'object' || !writes.has(write)) {
          const what = typeof write === 'function' ? 'a function' : write?.op ? `${write.op}` : 'no write'
          const refused: Done = { op, state: 'failed', reason: `an effect of a plugin owned by ${owner} called ${what}, which ${owner} does not publish; an effect calls only its owner's published writes, from its owner's api`, then: [] }
          out.push(refused)
          return refused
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
