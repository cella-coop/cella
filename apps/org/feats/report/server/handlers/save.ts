import { check, type Analytics } from '@cella/org-analytics'
import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps, type Write } from '@cella/org-db'
import { day, decide } from '@cella/org-models'
import type { actions } from '../../shared/models/actions.ts'
import { breaks, event, step, type Evolved } from '../../shared/models/evolve.ts'
import { ordered, type Save, type Stored } from '../../shared/models/report.ts'
import { rules, type Saving } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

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
  })!

// A value's JSON type, as `json_typeof` names it; none for no value.
const typed = (v: unknown): string | null =>
  v === undefined ? null : v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'object' ? 'object' : typeof v

// Judges the report evolve leaves, before anything is written: one
// breaking what `report.report` holds is refused in words that say how to
// fix it, and the save by report's rules, in the rule's, over the report
// as the write leaves it, by the actor on the verdict date. That what it
// reads from is no empty object is SQL's alone, its guard's.
const decided = (r: Evolved, drawn: boolean, actor: string, today: string): Evolved => {
  const broken = breaks(r)
  if (broken) {
    throw refusal(broken)
  }
  const judged: Saving = {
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
    throw refusal(`${refused.refuse.reason}. ${refused.refuse.fix}`)
  }
  return r
}

// Saves the actor's custom report on the verdict date, or saves it again
// over their own. It is a load, a decide, an evolve and an append
// (architecture.md, "Handlers"): it loads the report the id names,
// evolves the save over it, judges what evolve leaves, so a built-in
// report or another member's is refused before anything is written, and
// appends it only where no report holds the id still or, saved again,
// only where it is still at the version it was loaded at. The guard still
// judges the write as the notary settles it, the authority. The payload
// names the report's circle, read from its row as the append leaves it,
// which the guards read.
export const saving = (input: Save, actor: string, open: Open): Write<Stored> => ({
  op,
  request: { id: input.id, title: input.title, caption: input.caption, definition: input.definition },
  state: async (tx) => {
    const port = open(tx)
    const { loaded, drawn, today } = await port.load(input.id)
    const next = decided(step(loaded?.report ?? null, happened(input, actor, today)), drawn, actor, today)
    const circle = await port.append(next, loaded)
    if (!circle) {
      throw refusal(`${input.id} was saved by another write since it was read: read it again and save it`)
    }
    return { report: input.id, circle }
  },
  payload: (v) => ({ report: v.report, title: input.title, caption: input.caption, definition: input.definition, ...(v.circle ? { circle: v.circle } : {}) }),
})

// Saves a custom report once the port's catalog allows its definition: one
// the port would refuse is refused with every reason, and never saved. It
// is saved naming its columns' order, as given or as written, so no fold
// of it reorders them; an order that is not exactly the columns it shows
// is refused.
export async function save(port: Analytics, input: Save, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Stored>> {
  const { chart, columns: named, ...report } = input.definition
  const reasons = check(report, await port.catalog(), true)
  const shown = ordered(report)
  if (named && (named.length !== shown.length || new Set(named).size !== named.length || named.some((c) => !shown.includes(c)))) {
    reasons.push(`columns ${named.join(', ')}: a report orders exactly the fields it shows and its measures, each once`)
  }
  for (const [what, field] of chart ? Object.entries(chart) : []) {
    if (!shown.includes(field)) {
      reasons.push(`chart ${what} ${field}: a chart reads a field or a measure the report shows`)
    }
  }
  if (reasons.length) {
    throw new Error(`the analytics port refuses this report: ${reasons.join('; ')}`)
  }
  return write(deps, saving({ ...input, definition: { ...input.definition, columns: named ?? shown } }, deps.actor, open))
}
