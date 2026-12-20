import { plural, type Body, type Db, type Form } from '@cella/org-db'
import { b64, saved } from '@cella/org-body/models'
import type { BodySaveTerms } from '../../shared/models/body-terms.ts'
import { saveBodyTerms } from './writes.ts'
import { bodiedTerms, bodyCircleTerms, savedBodyTerms } from '../drivers/pg/body-terms.ts'

// A record's body: the save its page's editor posts, the mount handing
// core body's session the record's bodies and that save, and its page's
// item with its body. A save's fields are core body's, `saved`: its
// snapshot, the version it was edited from and who wrote it.

export function savingTerms(form: Form, id: string): BodySaveTerms {
  const snapshot = form.get('snapshot')
  if (!snapshot) {
    throw new Error('a save carries the body’s snapshot')
  }
  return { terms: id, snapshot: b64.decode(snapshot), base: form.get('base'), contributors: form.all('contributor') }
}

export const bodyActionsTerms = {
  save: plural('account:body:save-terms', (form, id) => savingTerms(form, id ?? ''), saveBodyTerms, saved),
}

export const bodyMountTerms: Body = { circle: bodyCircleTerms, saved: savedBodyTerms, save: 'save' }

export const withBodyTerms =
  <T extends object>(read: (db: Db, id: string, query?: URLSearchParams) => Promise<T | null>) =>
  async (db: Db, id: string, query?: URLSearchParams): Promise<(T & Awaited<ReturnType<typeof bodiedTerms>>) | null> => {
    const item = await read(db, id, query)
    return item && { ...item, ...(await bodiedTerms(db, id)) }
  }
