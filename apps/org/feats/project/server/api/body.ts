import { plural, type Body, type Db, type Form } from '@cella/org-db'
import { b64, saved } from '@cella/org-body/models'
import type { BodySave } from '../../shared/models/body.ts'
import { saveBody } from './writes.ts'
import { bodied, bodyCircle, savedBody } from '../drivers/pg/body.ts'

// A project's body, written by `cella scaffold body project`: the save its
// page's editor posts, the mount handing core body's session the project's
// bodies and that save, and its page's item with its body.

// An editor's save, as its browser posts it: the merged snapshot in
// base64 in `snapshot`, the hash of the saved body it merged in `base`,
// and one `contributor` an address: core body's fields, `saved`.
export function saving(form: Form, id: string): BodySave {
  const snapshot = form.get('snapshot')
  if (!snapshot) {
    throw new Error('a save carries the body’s snapshot')
  }
  return { project: id, snapshot: b64.decode(snapshot), base: form.get('base'), contributors: form.all('contributor') }
}

export const bodyActions = {
  save: plural('project:body:save', (form, id) => saving(form, id ?? ''), saveBody, saved),
}

export const bodyMount: Body = { circle: bodyCircle, saved: savedBody, save: 'save' }

export const withBody =
  <T extends object>(read: (db: Db, id: string, query?: URLSearchParams) => Promise<T | null>) =>
  async (db: Db, id: string, query?: URLSearchParams): Promise<(T & Awaited<ReturnType<typeof bodied>>) | null> => {
    const item = await read(db, id, query)
    return item && { ...item, ...(await bodied(db, id)) }
  }
