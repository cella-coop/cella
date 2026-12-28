import type { Db } from '@cella/org-db'
import * as filing from '../handlers/file.ts'
import { postgres } from '../drivers/pg/entries.ts'
import type { Filing } from '../ports/index.ts'

// A VAT return's read and its filing, each bound to the Entries port's pg
// driver (index.md, "VAT return"); the Filing port is its caller's to
// open, on HMRC's grant, by the Making Tax Digital driver's `mtd`.
export const vatReturn = (db: Db, start: string, finish: string) => filing.vatReturn(db, start, finish, postgres)
export const file = (db: Db, asked: { vrn: string; periodKey: string }, port: Filing) => filing.file(db, asked, port, postgres)
export { hmrc, mtd, type Grant } from '../drivers/mtd/filing.ts'
