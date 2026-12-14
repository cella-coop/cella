import type { Db, Deps } from '@cella/org-db'
import * as uploads from '../handlers/upload.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/files.ts'
import type { Store } from '../../shared/models/file.ts'
import type { BodySave } from '../../shared/models/body.ts'

export { committed, request } from '../handlers/upload.ts'

// The feat's writes, each handler bound to the Files port's pg driver, so
// the shell, a graft and a test call them by name and never see the port
// (architecture.md, "Ports and drivers"); and `storing`, the spec a graft
// composes to store a file in its own write, bound to it on the
// transaction it is handed.

export const storing = (tx: Db, input: Store, actor: string) => uploads.storing(tx, input, actor, postgres)
export const uploading = (input: Store, actor: string) => uploads.uploading(input, actor, postgres)
export const upload = (input: Store, deps: Deps) => uploads.upload(input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => saving(input, deps, postgres)
