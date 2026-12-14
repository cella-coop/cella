// A domain event's versions over time (architecture.md, "Domain events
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
