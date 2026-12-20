import { plural, type Body, type Db, type Form } from '@cella/org-db'
import { b64, saved } from '@cella/org-body/models'
import type { BodySavePeriod } from '../../shared/models/body-period.ts'
import { saveBodyPeriod } from './writes.ts'
import { bodiedPeriod, bodyCirclePeriod, savedBodyPeriod } from '../drivers/pg/body-period.ts'

// A record's body: the save its page's editor posts, the mount handing
// core body's session the record's bodies and that save, and its page's
// item with its body. A save's fields are core body's, `saved`: its
// snapshot, the version it was edited from and who wrote it.

export function savingPeriod(form: Form, id: string): BodySavePeriod {
  const snapshot = form.get('snapshot')
  if (!snapshot) {
    throw new Error('a save carries the body’s snapshot')
  }
  return { period: id, snapshot: b64.decode(snapshot), base: form.get('base'), contributors: form.all('contributor') }
}

export const bodyActionsPeriod = {
  save: plural('account:body:save-period', (form, id) => savingPeriod(form, id ?? ''), saveBodyPeriod, saved),
}

export const bodyMountPeriod: Body = { circle: bodyCirclePeriod, saved: savedBodyPeriod, save: 'save' }

export const withBodyPeriod =
  <T extends object>(read: (db: Db, id: string, query?: URLSearchParams) => Promise<T | null>) =>
  async (db: Db, id: string, query?: URLSearchParams): Promise<(T & Awaited<ReturnType<typeof bodiedPeriod>>) | null> => {
    const item = await read(db, id, query)
    return item && { ...item, ...(await bodiedPeriod(db, id)) }
  }
