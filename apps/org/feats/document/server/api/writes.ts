import type { Db, Deps } from '@cella/org-db'
import { adopt as adopting } from '../handlers/adopt.ts'
import { comment as commenting } from '../handlers/comment.ts'
import { create as creatingAll, creating as making } from '../handlers/create.ts'
import { edit as editing } from '../handlers/edit.ts'
import { generate as generatingAll, generating as remaking } from '../handlers/generate.ts'
import { version as saving } from '../handlers/version.ts'
import { draft as drafting, merged as merging } from '../handlers/loro.ts'
import { postgres } from '../drivers/pg/documents.ts'
import type { Adopt, Comment, Create, Edit, Generate, Save } from '../../shared/models/document.ts'

// The feat's writes, each handler bound to the Documents port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"); and the draft's readers,
// bound to it on the database they are handed. Each command takes a list
// of items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), atomic as its label declares; each spec is one item's
// write, which a graft runs in its own.

type Asked = { atomic?: boolean }

export const create = (items: Create[], deps: Deps, o: Asked = {}) => creatingAll(items, deps, postgres, o)
export const creating = (input: Create, author: string) => making(input, author, postgres)
export const edit = (items: Edit[], deps: Deps, o: Asked = {}) => editing(items, deps, postgres, o)
export const version = (items: Save[], deps: Deps, o: Asked = {}) => saving(items, deps, postgres, o)
export const comment = (items: Comment[], deps: Deps, o: Asked = {}) => commenting(items, deps, postgres, o)
export const adopt = (items: Adopt[], deps: Deps, o: Asked = {}) => adopting(items, deps, postgres, o)
export const generate = (items: Generate[], deps: Deps, o: Asked = {}) => generatingAll(items, deps, postgres, o)
export const generating = (input: Generate, author: string) => remaking(input, author, postgres)

export const merged = (db: Db, document: string) => merging(postgres(db), document)
export const draft = (db: Db, document: string) => drafting(postgres(db), document)
