import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { BodySave, BodySaved } from '../../shared/models/body.ts'
import type { Evolved } from '../../shared/models/evolve.ts'
import type { OpenProjects } from '../ports/index.ts'
import { loading } from './project.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// Saves a project's body: the merged snapshot an editor's browser signs, with
// who contributed since the last save, each of whom the feat's guard asks
// holds `discuss` in the project's circle, as the saver must. The project
// is loaded as its saver reads it first, one they cannot read refused as
// one not there. The payload names the circle the handler read, which the
// power's guard reads. Its `base`, the hash of the saved body the browser
// merged, goes in the payload with `replaced`, the hash of the body it
// replaces, read under the row's lock; the feat's guard refuses the save
// where they differ, so a stale snapshot never erases another editor's
// save. A snapshot with no canonical form is refused by the column. It
// reaches the database only through the Projects port.
const saving = (input: BodySave, open: OpenProjects): Write<BodySaved, Evolved> => {
  let snapshot: unknown = null
  let replaced = ''
  return {
    op: 'project:body:save' satisfies Command,
    request: input,
    load: loading(input.project, open, { missing: `no project ${input.project}` }),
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
  }
}

// Saves projects' bodies, a call of saves, whole or not (architecture/record-changes.md,
// "Plural calls").
export async function saveBody(items: readonly BodySave[], deps: Deps, open: OpenProjects, o: Asked = {}): Promise<Called<BodySaved>> {
  return call(deps, 'project:body:save', atomic(actions['project:body:save'], o.atomic), items.map((i) => saving(i, open)))
}
