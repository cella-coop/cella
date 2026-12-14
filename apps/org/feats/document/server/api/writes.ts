import type { Db, Deps } from '@cella/org-db'
import { adopt as adopting } from '../handlers/adopt.ts'
import { comment as commenting } from '../handlers/comment.ts'
import { create as creatingOne, creating as making } from '../handlers/create.ts'
import { edit as editing } from '../handlers/edit.ts'
import { generate as generatingOne, generating as remaking } from '../handlers/generate.ts'
import { version as saving } from '../handlers/version.ts'
import { draft as drafting, merged as merging } from '../handlers/loro.ts'
import { postgres } from '../drivers/pg/documents.ts'
import type { Adopt, Comment, Create, Edit, Generate, Save } from '../../shared/models/document.ts'

// The feat's writes, each handler bound to the Documents port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers"); and the draft's readers,
// bound to it on the database they are handed.

export const create = (input: Create, deps: Deps) => creatingOne(input, deps, postgres)
export const creating = (input: Create, author: string) => making(input, author, postgres)
export const edit = (input: Edit, deps: Deps) => editing(input, deps, postgres)
export const version = (input: Save, deps: Deps) => saving(input, deps, postgres)
export const comment = (input: Comment, deps: Deps) => commenting(input, deps, postgres)
export const adopt = (input: Adopt, deps: Deps) => adopting(input, deps, postgres)
export const generate = (input: Generate, deps: Deps) => generatingOne(input, deps, postgres)
export const generating = (input: Generate, author: string) => remaking(input, author, postgres)

export const merged = (db: Db, document: string) => merging(postgres(db), document)
export const draft = (db: Db, document: string) => drafting(postgres(db), document)
