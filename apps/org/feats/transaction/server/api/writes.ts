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
// port (architecture/package.md, "Ports and drivers, laid out"). `record` and `codes` run
// inside another write's transaction, as a graft that posts composes
// them, and `posting`, `paying` and `adjusting` are the writes' specs,
// one item's write each. Each command takes a list of items and answers
// what applied and what was refused (architecture/record-changes.md, "Plural calls"),
// atomic as its label declares, or as its caller asks where the label
// leaves it to them.

export const record = (tx: Db, entry: Entry) => recording.record(tx, entry, undefined, postgres)
export const codes = <R extends Role>(db: Db, roles: readonly R[]) => recording.codes(db, roles, postgres)
export { logged } from '../handlers/record.ts'

export const posting = (input: Entry) => posts.posting(input, postgres)
export const paying = (input: Pay) => payments.paying(input, postgres)
export const adjusting = (input: Adjust) => corrections.adjusting(input, postgres)

type Asked = { atomic?: boolean }

export const post = (items: Entry[], deps: Deps, o: Asked = {}) => posts.post(items, deps, postgres, o)
export const pay = (items: Pay[], deps: Deps, o: Asked = {}) => payments.pay(items, deps, postgres, o)
export const adjust = (items: Adjust[], deps: Deps, o: Asked = {}) => corrections.adjust(items, deps, postgres, o)
export const saveBody = (items: BodySave[], deps: Deps, o: Asked = {}) => saving(items, deps, postgres, o)
