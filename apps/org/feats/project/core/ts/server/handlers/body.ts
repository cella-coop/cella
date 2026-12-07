import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'
import type { OpenProjects } from '../ports/index.ts'

type Action = keyof typeof actions

// Saves a project's body: the merged snapshot an editor's browser signs, with
// who contributed since the last save, each of whom the feat's guard asks
// holds `discuss` in the project's circle, as the saver must. The payload
// names the circle the handler read, which the power's guard reads. Its
// `base`, the hash of the saved body the browser merged, goes in the
// payload with `replaced`, the hash of the body it replaces, read under
// the row's lock; the feat's guard refuses the save where they differ,
// so a stale snapshot never erases another editor's save. A snapshot
// with no canonical form is refused by the column. It reaches the
// database only through the Projects port.
export async function saveBody(input: BodySave, deps: Deps, open: OpenProjects): Promise<Outcome<(typeof actions)['project:body:save'], BodySaved>> {
  let snapshot: unknown = null
  let replaced = ''
  return write(deps, {
    op: 'project:body:save' satisfies Action,
    request: input,
    state: async (tx) => {
      const projects = open(tx)
      replaced = await projects.lock(input.project)
      const saved = await projects.save(input.project, input.snapshot)
      if (!saved) {
        throw refusal(`no project ${input.project}`)
      }
      snapshot = saved.snapshot
      return { project: input.project, circle: saved.circle }
    },
    // The log keeps the snapshot, in hex or, where its body is personal, as
    // its commitment (`cella.body_logged`), which its fold sets the body by,
    // the base it was merged from and the hash of the body it replaced, and
    // who contributed to it since the last.
    payload: (v) => ({ ...v, snapshot, base: input.base, replaced, contributors: [...new Set(input.contributors)].sort() }),
  })
}
