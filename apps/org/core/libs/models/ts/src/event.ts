// A domain event's versions over time (architecture/record-changes.md, "Domain events
// over time"): every domain event carries a version, and every version
// ever written is frozen. A slice declares its events' versions beside
// its `Event`, and its upcasters, one pure function per step, so evolve
// sees only the latest shape.

// A slice's `versions`: one number for each `type` its events take, so
// the compiler refuses an event left out.
export type Versions<E extends { type: string }> = { readonly [K in E['type']]: number }

// One step of an event's chain, from one version's event to the next's.
export type Upcaster = (event: Readonly<Record<string, unknown>>) => Record<string, unknown>

// A slice's `upcasters`: for each `type` that has gone past v1, its steps
// in order, the first from v1 to v2.
export type Upcasters<E extends { type: string }> = { readonly [K in E['type']]?: readonly Upcaster[] }

// An event written at version `from`, run through each step of its chain
// to the latest its slice declares; refused where `from` is past the
// latest, or a step of the chain is missing.
export function upcast<E extends { type: string }>(
  versions: Versions<E>,
  upcasters: Upcasters<E>,
  event: E | (Readonly<Record<string, unknown>> & { type: E['type'] }),
  from: number,
): E {
  const type: E['type'] = event.type
  const latest = versions[type]
  if (!Number.isInteger(from) || from < 1 || from > latest) {
    throw new Error(`upcast: ${type} was written at version ${from}, but its latest is ${latest}: a version runs from 1 to the latest its slice declares`)
  }
  const steps = upcasters[type] ?? []
  let out: Record<string, unknown> = { ...event }
  for (let v = from; v < latest; v++) {
    const step = steps[v - 1]
    if (!step) {
      throw new Error(`upcast: ${type} has no step from version ${v} to ${v + 1}: add it to its slice's upcasters`)
    }
    out = { ...step(out), type }
  }
  return out as unknown as E
}

// An event as the log wrote it: the version it was written at, and the
// event in that version's shape.
export interface Written<E extends { type: string }> {
  v: number
  event: Readonly<Record<string, unknown>> & { type: E['type'] }
}

// A slice's chain, as conformance replays it: its versions and upcasters,
// and how its evolve folds events of the latest shape, in order, into the
// state they make, refusing as evolve refuses.
export interface Chain<E extends { type: string }, S> {
  versions: Versions<E>
  upcasters: Upcasters<E>
  fold: (events: readonly E[]) => S
}

// A fixture log replayed through a slice's chain (architecture/record-changes.md,
// "Domain events over time"): each event run by `upcast` from the version
// it was written at to the latest, then all folded by evolve, and the
// state they make returned. Refused where the log leaves out an event at
// some version from 1 to its latest, holds an event its slice declares no
// version of, where a chain is broken, and where the events, upcast, no
// longer fold.
export function replays<E extends { type: string }, S>(chain: Chain<E, S>, log: readonly Written<E>[]): S {
  const held = new Set(log.map((w) => `${w.event.type}@${w.v}`))
  const missing: string[] = []
  for (const [type, latest] of Object.entries(chain.versions) as [string, number][]) {
    for (let v = 1; v <= latest; v++) {
      if (!held.has(`${type}@${v}`)) {
        missing.push(`${type} at v${v}`)
      }
    }
  }
  if (missing.length) {
    throw new Error(`replays: the fixture log holds no ${missing.join(', ')}: it holds each domain event at every version, from 1 to its latest`)
  }
  const events = log.map((w, i) => {
    if (!(w.event.type in chain.versions)) {
      throw new Error(`replays: event ${i + 1} of the fixture log is ${w.event.type}, of which its slice declares no version`)
    }
    try {
      return upcast(chain.versions, chain.upcasters, w.event, w.v)
    } catch (e) {
      throw new Error(`replays: event ${i + 1} of the fixture log, ${w.event.type} at v${w.v}, does not upcast: ${(e as Error).message}`)
    }
  })
  try {
    return chain.fold(events)
  } catch (e) {
    throw new Error(`replays: the fixture log, upcast to the latest, no longer folds: ${(e as Error).message}`)
  }
}
