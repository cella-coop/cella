// Core's graft joining the circles to the policy register: a mandate's
// grant and revocation as its policy is adopted and ends, which the motion
// feat's writes extend, each handler bound to the Mandates port's pg
// driver; its replay equality, `against`; and its slice, which gives a
// mandate's page its policy's sentence and the motion that adopted it.
import type { Db, Slice } from '@cella/org-db'
import * as mandates from '../handlers/mandate.ts'
import { postgres, worded } from '../drivers/pg/mandate.ts'

export const granting = (tx: Db, policy: string) => mandates.granting(tx, policy, postgres)
export const revoking = (tx: Db, policy: string) => mandates.revoking(tx, policy, postgres)
export { worded }
export { against } from '../drivers/pg/replay.ts'

export const slice: Slice = {
  name: 'circle-policy',
  extends: {
    mandates: {
      item: async (db, id) => (await worded(db, [id]))[0],
    },
  },
}
