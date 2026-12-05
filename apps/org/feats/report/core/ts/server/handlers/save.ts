import { check, type Analytics } from '@cella/org-analytics'
import type { Outcome } from '@cella/org-actions'
import { write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Save, Stored } from '../../shared/models/report.ts'
import type { Open } from '../ports/index.ts'

const op = 'report:report:save' satisfies keyof typeof actions

// Saves the actor's custom report on the verdict date, or saves it again
// over their own; a built-in report or another member's keeps its row,
// which the guard refuses.
export const saving = (input: Save, actor: string, open: Open): Write<Stored> => ({
  op,
  request: { id: input.id, title: input.title, caption: input.caption, definition: input.definition },
  state: async (tx) => {
    await open(tx).save(input, actor)
    return { report: input.id }
  },
  payload: (v) => ({ ...v, title: input.title, caption: input.caption, definition: input.definition }),
})

// Saves a custom report once the port's catalog allows its definition: one
// the port would refuse is refused with every reason, and never saved.
export async function save(port: Analytics, input: Save, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Stored>> {
  const { chart, ...report } = input.definition
  const reasons = check(report, await port.catalog(), true)
  const shown = [...(report.fields ?? []), ...Object.keys(report.measures ?? {})]
  for (const [what, field] of chart ? Object.entries(chart) : []) {
    if (!shown.includes(field)) {
      reasons.push(`chart ${what} ${field}: a chart reads a field or a measure the report shows`)
    }
  }
  if (reasons.length) {
    throw new Error(`the analytics port refuses this report: ${reasons.join('; ')}`)
  }
  return write(deps, saving(input, deps.actor, open))
}
