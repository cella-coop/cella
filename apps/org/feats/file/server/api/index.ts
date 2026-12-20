// The feat's public write, the spec a graft composes to store a file in
// its own write, its reads, and its slice, which the shell mounts.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { upload } from './writes.ts'
import { content, file, files, listing } from '../drivers/pg/file.ts'
import * as forms from './forms.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { bodyActions, bodyMount, withBody } from './body.ts'

export { committed, request, saveBody, storing, upload, uploading } from './writes.ts'
export { content, file, files } from '../drivers/pg/file.ts'
export * as forms from './forms.ts'
export { against } from '../drivers/pg/replay.ts'

// What an upload reads: the file, which `store` reads by the name it is
// given.
const uploaded = { file: { kind: 'file', required: true } } as const satisfies FormFields

// The files the coop keeps, each one's bytes for whoever may open them,
// and a file of the coop's own uploaded from the collection's page.
export const slice: Slice = {
  name: 'file',
  queries: { ...contract, ...queries },
  collections: {
    files: {
      list: listing,
      item: withBody(async (db, id) => (await file(db, [id]))[0] ?? null),
      content,
      index: async (db) => (await files(db)).map((f) => ({ id: f.id, title: f.name, sub: `${f.id}, ${f.type}` })),
      body: bodyMount,
      actions: {
        ...bodyActions,
        upload: plural('file:file:upload', (form) => forms.store(form, 'file', 'none', null), upload, uploaded),
      },
    },
  },
}
