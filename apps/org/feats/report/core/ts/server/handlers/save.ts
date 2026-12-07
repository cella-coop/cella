import { check, type Analytics } from '@cella/org-analytics'
import type { Outcome } from '@cella/org-actions'
import { write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import { ordered, type Save, type Stored } from '../../shared/models/report.ts'
import type { Open } from '../ports/index.ts'

const op = 'report:report:save' satisfies keyof typeof actions

// Saves the actor's custom report on the verdict date, or saves it again
// over their own; a built-in report or another member's keeps its row,
// which the guard refuses. The payload names the report's circle, read
// from its row as the save leaves it, which the guards read.
export const saving = (input: Save, actor: string, open: Open): Write<Stored> => ({
  op,
  request: { id: input.id, title: input.title, caption: input.caption, definition: input.definition },
  state: async (tx) => {
    const circle = await open(tx).save(input, actor)
    return { report: input.id, ...(circle ? { circle } : {}) }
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
