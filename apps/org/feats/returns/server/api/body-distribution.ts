import { plural, type Body, type Db, type Form } from '@cella/org-db'
import { b64, saved } from '@cella/org-body/models'
import type { BodySaveDistribution } from '../../shared/models/body-distribution.ts'
import { saveBodyDistribution } from './writes.ts'
import { bodiedDistribution, bodyCircleDistribution, savedBodyDistribution } from '../drivers/pg/body-distribution.ts'

// A record's body: the save its page's editor posts, the mount handing
// core body's session the record's bodies and that save, and its page's
// item with its body. A save's fields are core body's, `saved`: its
// snapshot, the version it was edited from and who wrote it.

export function savingDistribution(form: Form, id: string): BodySaveDistribution {
  const snapshot = form.get('snapshot')
  if (!snapshot) {
    throw new Error('a save carries the body’s snapshot')
  }
  return { distribution: id, snapshot: b64.decode(snapshot), base: form.get('base'), contributors: form.all('contributor') }
}

export const bodyActionsDistribution = {
  save: plural('returns:body:save-distribution', (form, id) => savingDistribution(form, id ?? ''), saveBodyDistribution, saved),
}

export const bodyMountDistribution: Body = { circle: bodyCircleDistribution, saved: savedBodyDistribution, save: 'save' }

export const withBodyDistribution =
  <T extends object>(read: (db: Db, id: string, query?: URLSearchParams) => Promise<T | null>) =>
  async (db: Db, id: string, query?: URLSearchParams): Promise<(T & Awaited<ReturnType<typeof bodiedDistribution>>) | null> => {
    const item = await read(db, id, query)
    return item && { ...item, ...(await bodiedDistribution(db, id)) }
  }
