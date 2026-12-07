import type { Outcome } from '@cella/org-actions'
import { write, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Recorded, Recording } from '../../shared/models/run.ts'
import type { Open } from '../ports/index.ts'

const op = 'import:run:record' satisfies keyof typeof actions

// Records what an import, or a dry run of one, came to, as the importer
// on the verdict date: a line settled or pending counts as settled, and
// any other as refused. It reaches the database only through the Runs
// port, which `open` opens on the write's transaction; the api hands it
// the pg driver. The payload names the run's circle, as its insert
// wrote it, which the guards read.
export async function record(input: Recording, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[typeof op], Recorded>> {
  const settled = input.lines.filter((l) => l.state === 'settled' || l.state === 'pending').length
  const refused = input.lines.length - settled
  return write(deps, {
    op,
    request: { kind: input.kind, name: input.name, dry: input.dry, lines: input.lines.length },
    state: async (tx) => {
      const { id: run, circle } = await open(tx).record({ kind: input.kind, name: input.name, actor: deps.actor, dry: input.dry, settled, refused, lines: input.lines })
      return { run, kind: input.kind, dry: input.dry, settled, refused, circle }
    },
    // The file's name and each line, which name records by id, address or
    // title and never a person's name, so its entry folds to the run.
    payload: (v) => ({ ...v, name: input.name, lines: input.lines }),
  })
}
