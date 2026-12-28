import type { Db } from '@cella/org-db'
import * as drawing from '../handlers/accounts.ts'
import { postgres } from '../drivers/pg/entries.ts'
import { document, type Entity } from '../../shared/models/codecs/ixbrl.ts'

// The accounts' read and their iXBRL, each bound to the Entries port's pg
// driver (index.md, "Accounts"): the document of the entity its caller
// names.
export const accounts = (db: Db, start: string, finish: string) => drawing.accounts(db, start, finish, postgres)
export const ixbrl = async (db: Db, start: string, finish: string, entity: Entity) => document(await accounts(db, start, finish), entity)
