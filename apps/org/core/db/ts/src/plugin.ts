import type { Pending, Permission, Refused, Settled } from '@cella/org-actions'
import type { Deps } from './index.ts'
import { done, type Done, type Slice } from './slice.ts'

// A domain event a plugin hooks: an entry of one of its host's public
// writes, settled, with the request its writer signed.
export interface Event {
  op: Permission
  entry: number
  request: unknown
}

// Runs one of the owner's published writes as the acting person: a write
// of its own, in a transaction of its own, citing the event it follows.
export type Call = (op: Permission, run: (deps: Deps) => Promise<Settled<unknown> | Pending | Refused>) => Promise<Done>

// An effect: the op of a host's public write, and what to do once an entry
// of it has settled.
export interface Hook {
  event: Permission
  run: (event: Event, call: Call) => Promise<void>
}

export const on = (event: Permission, run: Hook['run']): Hook => ({ event, run })

// A plugin's server side: its name, `<owner>-<host>`, and its effects.
export interface Plugin {
  name: string
  effects: Hook[]
}

// The effects every plugin hooks, by the op they hook.
export interface Registry {
  hooks(op: Permission): Hook[]
}

// A call this many causes from the write a person made is refused
// (architecture.md, "How a plugin acts").
export const DEEPEST = 3

// Wires the plugins the shell lists beside its slices, refusing, as the
// shell loads, a plugin not named by two feats the slices mount, two of
// one name, and an effect hooking an op its host does not declare public.
export function wire(slices: Slice[], plugins: readonly Plugin[]): Registry {
  const feats = new Set(slices.map((s) => s.name.split('/')[0]))
  const published = (feat: string) => new Set(slices.filter((s) => s.name.split('/')[0] === feat).flatMap((s) => s.public ?? []))
  const hooks = new Map<Permission, Hook[]>()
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
    for (const h of p.effects) {
      if (!open.has(h.event)) {
        throw new Error(`${p.name} hooks ${h.event}, which ${host} does not declare public; a plugin hooks only its host's public domain events`)
      }
      hooks.set(h.event, [...(hooks.get(h.event) ?? []), h])
    }
  }
  return { hooks: (op) => hooks.get(op) ?? [] }
}

// A write's deps that hear each entry it settles, its decision's and each
// effect's in its transaction, as its reactions are run; `events` reads
// them once it is done. An attempt `write` ran again, or an effect rolled
// back, may be heard and never settle, so `ensue` keeps only what its
// outcome names settled.
export function heard(deps: Deps): { deps: Deps; events: () => Event[] } {
  const events: Event[] = []
  const react = deps.react
  return {
    deps: {
      ...deps,
      react: async (op, request, d) => {
        if (d.effect) {
          events.push({ op, entry: d.effect.cause, request })
        }
        return react ? react(op, request, d) : []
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
  const seen = new Set<string>()
  const out: Done[] = []
  for (const e of events) {
    const key = `${e.op} ${e.entry}`
    if (!keep.has(key) || seen.has(key)) {
      continue
    }
    seen.add(key)
    for (const hook of registry.hooks(e.op)) {
      const call: Call = async (op, run) => {
        if (depth > DEEPEST) {
          const refused: Done = { op, state: 'failed', reason: `${op} would be ${depth} causes from the write a person made: a plugin's effect goes ${DEEPEST} deep at most`, then: [] }
          out.push(refused)
          return refused
        }
        const h = heard({ ...deps, cause: e.entry })
        let one: Done
        try {
          one = done(op, await run(h.deps))
        } catch (err) {
          one = { op, state: 'failed', reason: (err as Error).message, then: [] }
        }
        if (one.state === 'settled') {
          const after = await ensue(registry, one, h.events(), deps, depth + 1)
          if (after.length) {
            one.after = after
          }
        }
        out.push(one)
        return one
      }
      try {
        await hook.run(e, call)
      } catch (err) {
        out.push({ op: hook.event, state: 'failed', reason: (err as Error).message, then: [] })
      }
    }
  }
  return out
}
