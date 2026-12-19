// The graft's write, POST /api/document-membership/<op> once the server
// exists, its reads, and its slice, which the shell mounts.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { readVersion } from './writes.ts'
import { texts } from '../drivers/pg/texts.ts'

export { readVersion } from './writes.ts'
export { texts } from '../drivers/pg/texts.ts'
export { against } from '../drivers/pg/replay.ts'

// Marking a text read reads the version read.
const read = { version: { kind: 'text', required: true } } as const satisfies FormFields

// On a member's page, the texts the coop adopted and whether they read
// each, and marking one read, their own.
export const slice: Slice = {
  name: 'document-membership',
  extends: {
    people: {
      item: async (db, id, actor) => (await texts(db, [id], actor))[0],
      actions: {
        read: plural('document-membership:version:read', (form, id) => ({ member: id ?? '', version: form.get('version') }), readVersion, read),
      },
    },
  },
}
