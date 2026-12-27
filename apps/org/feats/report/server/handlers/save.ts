import { check, type Analytics, type Catalog } from '@cella/org-analytics'
import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { breaks, event, step, versions, type Evolved } from '../../shared/models/evolve.ts'
import { ordered, type Save, type Stored } from '../../shared/models/report.ts'
import { rules, type Saving } from '../../shared/models/rules.ts'
import type { Loaded, Open } from '../ports/index.ts'

const op = 'report:report:save' satisfies keyof typeof actions

// The command read as the domain event its entry will be, by the actor on
// the verdict date.
const happened = (input: Save, actor: string, today: string) =>
  event({
    n: 0,
    op,
    actor,
    date: today,
    payload: { report: input.id, title: input.title, caption: input.caption, definition: input.definition },
    v: versions,
  })!

// A value's JSON type, as `json_typeof` names it; none for no value.
const typed = (v: unknown): string | null =>
  v === undefined ? null : v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'object' ? 'object' : typeof v

// Judges the report evolve leaves, before anything is written: one
// breaking what `report.report` holds is refused in words that say how to
// fix it, and the save by report's rules, in the rule's words, its reason
// and its fix with the values it read, over the report as the write
// leaves it, by the actor on the verdict date. That what it reads from is
// no empty object is SQL's alone, its guard's.
const decided = (r: Evolved, drawn: boolean, actor: string, today: string): Evolved => {
  const broken = breaks(r)
  if (broken) {
    throw refusal(broken)
  }
  const judged: Saving = {
    named: r.id,
    drawn: drawn ? r.id : null,
    id: r.id,
    owner: r.owner,
    saved: day(r.saved),
    reads: typed((r.definition as { from?: unknown } | null)?.from),
    actor,
    today: day(today),
  }
  const refused = decide(rules, op, judged)
  if (refused) {
    const { reason, fix } = words(refused, judged)
    throw refusal(reason, fix)
  }
  return r
}

// Saves the actor's custom report on the verdict date, or saves it again
// over their own. It is a load, a decide, an evolve and an append
// (architecture/code.md, "Handlers"): it loads the report the id names as its
// reader, before the write's transaction, one they cannot read loading as
// none, evolves the save over it, judges what evolve leaves, so a built-in
// report or another member's is refused before anything is written, and
// appends it only where no report holds the id still or, saved again,
// only where it is still at the version it was loaded at. The guard still
// judges the write as the notary settles it, the authority. The payload
// names the report's circle, read from its row as the append leaves it,
// which the guards read.
export const saving = (input: Save, actor: string, open: Open): Write<Stored, Loaded | null> => ({
  op,
  request: { id: input.id, title: input.title, caption: input.caption, definition: input.definition },
  load: (db) => open(db).load(input.id),
  state: async (tx, _, loaded) => {
    const port = open(tx)
    const { drawn, today } = await port.by(input.id)
    const next = decided(step(loaded?.report ?? null, happened(input, actor, today)), drawn, actor, today)
    const circle = await port.append(next, loaded)
    if (!circle) {
      throw refusal(`${input.id} was saved by another write since it was read: read it again and save it`)
    }
    return { report: input.id, circle }
  },
  payload: (v) => ({ report: v.report, title: input.title, caption: input.caption, definition: input.definition, ...(v.circle ? { circle: v.circle } : {}) }),
})

// What the port's catalog refuses of a custom report, every reason, and
// the report as it is saved, naming its columns' order, as given or as
// written, so no fold of it reorders them; an order that is not exactly
// the columns it shows is refused.
const checked = (input: Save, catalog: Catalog): { reasons: string[]; saved: Save } => {
  const { chart, columns: named, ...report } = input.definition
  const reasons = check(report, catalog, true)
  const shown = ordered(report)
  if (named && (named.length !== shown.length || new Set(named).size !== named.length || named.some((c) => !shown.includes(c)))) {
    reasons.push(`columns ${named.join(', ')}: a report orders exactly the fields it shows and its measures, each once`)
  }
  for (const [what, field] of chart ? Object.entries(chart) : []) {
    if (!shown.includes(field)) {
      reasons.push(`chart ${what} ${field}: a chart reads a field or a measure the report shows`)
    }
  }
  return { reasons, saved: { ...input, definition: { ...input.definition, columns: named ?? shown } } }
}

// Saves custom reports, a call of saves, each item alone as its label
// declares, once the port's catalog allows each definition: one the port
// would refuse is refused by its place with every reason, and never
// saved. The catalog is read once, before the call is signed.
export async function save(items: readonly Save[], deps: Deps, port: Analytics, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Stored>> {
  const catalog = await port.catalog()
  const specs = items.map((input): Write<Stored, Loaded | null> => {
    const { reasons, saved } = checked(input, catalog)
    const spec = saving(saved, deps.actor, open)
    return reasons.length
      ? { ...spec, state: async () => { throw refusal(`the analytics port refuses this report: ${reasons.join('; ')}`) } }
      : spec
  })
  return call(deps, op, atomic(actions[op], o.atomic), specs)
}
