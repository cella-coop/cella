// Core blob's published writes, which a command calls inside its own
// transaction, each bound to the Blobs port's Postgres driver, so a
// caller never sees the port (architecture.md, "Ports and drivers"); and
// its three reads, each served only behind the read of the record
// holding the blob.
import type { Db } from '@cella/org-db'
import * as stores from '../handlers/store.ts'
import { postgres } from '../drivers/blobs.ts'
import type { Store } from '../models/blob.ts'

export { committed, request } from '../handlers/store.ts'
export { attachments, content, held } from '../drivers/blobs.ts'

export const storing = (tx: Db, input: Store, actor: string) => stores.storing(tx, input, actor, postgres)
export const attaching = (tx: Db, record: string, circle: string, input: Store, actor: string) =>
  stores.attaching(tx, record, circle, input, actor, postgres)
