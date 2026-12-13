import type { Db, Deps } from '@cella/org-db'
import * as recording from '../handlers/record.ts'
import * as posts from '../handlers/post.ts'
import * as payments from '../handlers/pay.ts'
import * as corrections from '../handlers/adjust.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/entries.ts'
import type { Role } from '../../shared/models/jurisdiction.ts'
import type { Adjust, Entry, Pay } from '../../shared/models/transaction.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Entries port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers"). `record` and `codes` run
// inside another write's transaction, as a graft that posts composes
// them, and `posting`, `paying` and `adjusting` are the writes' specs.

export const record = (tx: Db, entry: Entry, corrects?: string) => recording.record(tx, entry, corrects, postgres)
export const codes = <R extends Role>(db: Db, roles: readonly R[]) => recording.codes(db, roles, postgres)
export { logged } from '../handlers/record.ts'

export const posting = (input: Entry) => posts.posting(input, postgres)
export const paying = (input: Pay) => payments.paying(input, postgres)
export const adjusting = (input: Adjust) => corrections.adjusting(input, postgres)

export const post = (input: Entry, deps: Deps) => posts.post(input, deps, postgres)
export const pay = (input: Pay, deps: Deps) => payments.pay(input, deps, postgres)
export const adjust = (input: Adjust, deps: Deps) => corrections.adjust(input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => saving(input, deps, postgres)
