// Core blob's command, its published writes, which a command calls inside
// its own transaction, each bound to the Blobs port's Postgres driver, so
// a caller never sees the port (architecture/package.md, "Ports and drivers, laid out"); and
// its three reads, each served only behind the read of the record holding
// the blob.
import type { Db, Deps, Form, Slice } from '@cella/org-db'
import * as stores from '../handlers/store.ts'
import * as attaches from '../handlers/attach.ts'
import { postgres } from '../drivers/pg/blobs.ts'
import type { Store } from '../../shared/models/blob.ts'
import type { Attach } from '../../shared/models/socket.ts'

export { committed, request } from '../handlers/store.ts'
export { attachments, content, held } from '../drivers/pg/blobs.ts'
export { against } from '../drivers/pg/replay.ts'

export const storing = (tx: Db, input: Store, actor: string) => stores.storing(tx, input, actor, postgres)
export const attaching = (tx: Db, record: string, circle: string, input: Store, actor: string) =>
  stores.attaching(tx, record, circle, input, actor, postgres)

// `blob:attachment:attach`, which the feat keeping a record serves on its
// page's attachments socket, as its own form's write: a list of items,
// answering what applied and what was refused (architecture/record-changes.md, "Plural
// calls"), by the name tools/calls.mjs gives its op, and `attach` the
// same function by the name a host feat serves.
export const attachAttachment = (items: Attach[], deps: Deps, o: { atomic?: boolean } = {}) => attaches.attachAttachment(items, deps, postgres, o)
export const attach = attachAttachment

// What a form on a record's attachments socket sends: the file in its
// field `field`, its name, type and bytes, to attach to `record`, the
// record's Ref.
export function attached(form: Form, field: string, record: string): Attach {
  const file = form.file(field)
  if (!file) {
    throw new Error('choose a file to attach')
  }
  return { record, file: { name: file.name, type: file.type.toLowerCase(), bytes: file.bytes } }
}

// Its slice, which no collection of its own mounts: its command, which
// the feats keeping records run on their pages, is public, and its
// request only expands (tools/public.mjs).
export const slice: Slice = { name: 'blob', public: ['blob:attachment:attach'] }
