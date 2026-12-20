import { refusal, type Db } from '@cella/org-db'
import type { OpenPlaces } from '../ports/index.ts'

// The project a placing or a share names, as its reader loads it, before
// the write's transaction: one not there, or one they cannot read,
// refused in the same words as the command refuses one not there, a
// placing's guard's or a share's trigger's, `missing`, so a refusal never
// tells that a project exists.
export const loading =
  (project: string, open: OpenPlaces, missing: { reason: string; fix?: string } = { reason: `no project ${project}` }) =>
  async (db: Db): Promise<void> => {
    if (!(await open(db).reads(project))) {
      throw refusal(missing.reason, missing.fix)
    }
  }
