import type { Analytics } from '@cella/org-analytics'
import type { Deps } from '@cella/org-db'
import * as saves from '../handlers/save.ts'
import { saveBody as savingBody } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/reports.ts'
import type { Save } from '../../shared/models/report.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Reports port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Each command takes a list
// of items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), atomic as its label declares; `saving` is one save's
// write. `save` is handed the analytics port too, whose catalog it checks
// each definition against.

type Asked = { atomic?: boolean }

export const saving = (input: Save, actor: string) => saves.saving(input, actor, postgres)
export const save = (items: Save[], deps: Deps, port: Analytics, o: Asked = {}) => saves.save(items, deps, port, postgres, o)
export const saveBody = (items: BodySave[], deps: Deps, o: Asked = {}) => savingBody(items, deps, postgres, o)
