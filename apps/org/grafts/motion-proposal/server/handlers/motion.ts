import { refusal, type Db } from '@cella/org-db'
import type { Open } from '../ports/index.ts'

// The motion a ballot or a consideration names, as its reader loads it,
// before the write's transaction: one not there, or one they cannot
// read, refused in the same words, so a refusal never tells that a motion
// exists.
export const loading = (motion: string, open: Open) => async (db: Db): Promise<void> => {
  if (!(await open(db).motion(motion))) {
    throw refusal(`no motion ${motion}`)
  }
}
