import type { Deps } from '@cella/org-db'
import * as contacts from '../handlers/contact.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/contacts.ts'
import type { Add, Archive, Erase, Update } from '../../shared/models/contact.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Contacts port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Each command takes a list
// of items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), atomic as its label declares, or as its caller asks
// where the label leaves it to them, and refused before it is signed
// where they ask it of one that does not.

type Asked = { atomic?: boolean }

export const add = (items: Add[], deps: Deps, o: Asked = {}) => contacts.add(items, deps, postgres, o)
export const update = (items: Update[], deps: Deps, o: Asked = {}) => contacts.update(items, deps, postgres, o)
export const archive = (items: Archive[], deps: Deps, o: Asked = {}) => contacts.archive(items, deps, postgres, o)
export const erase = (items: Erase[], deps: Deps, o: Asked = {}) => contacts.erase(items, deps, postgres, o)
export const saveBody = (items: BodySave[], deps: Deps, o: Asked = {}) => saving(items, deps, postgres, o)
