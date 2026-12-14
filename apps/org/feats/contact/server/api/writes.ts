import type { Deps } from '@cella/org-db'
import * as contacts from '../handlers/contact.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/contacts.ts'
import type { Add, Archive, Erase, Update } from '../../shared/models/contact.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Contacts port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers").

export const add = (input: Add, deps: Deps) => contacts.add(input, deps, postgres)
export const update = (input: Update, deps: Deps) => contacts.update(input, deps, postgres)
export const archive = (input: Archive, deps: Deps) => contacts.archive(input, deps, postgres)
export const erase = (input: Erase, deps: Deps) => contacts.erase(input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => saving(input, deps, postgres)
