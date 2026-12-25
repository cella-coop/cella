// The graft's reads, its reaction and its slice, which the shell mounts:
// what a motion adopts, in full on the motion's page, the versions a new
// motion may propose to adopt and the motions on a document's page;
// and, once a motion adopts or ends a policy,
// the documents generated from its circle's policies generated anew.
import type { Slice } from '@cella/org-db'
import { onMotion, onDocument, pins, versions } from '../drivers/pg/adoption.ts'
import { changed } from './writes.ts'

export { asked, onMotion, onDocument, pins, versions } from '../drivers/pg/adoption.ts'
export { changed } from './writes.ts'
export { against } from '../drivers/pg/replay.ts'

export const slice: Slice = {
  name: 'document-motion',
  extends: {
    motions: {
      about: async (db) => ({ versions: await versions(db), pins: await pins(db) }),
      item: async (db, motion) => (await onMotion(db, [motion]))[0],
    },
    documents: { item: async (db, document) => (await onDocument(db, [document]))[0] },
  },
  on: {
    'motion:policy:adopt': changed,
    'motion:policy:end': changed,
  },
}
