import type { Analytics } from '@cella/org-analytics'
import type { Deps } from '@cella/org-db'
import * as saves from '../handlers/save.ts'
import { saveBody as savingBody } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/reports.ts'
import type { Save } from '../../shared/models/report.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Reports port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers"). `save` is handed the
// analytics port too, whose catalog it checks a definition against.

export const saving = (input: Save, actor: string) => saves.saving(input, actor, postgres)
export const save = (port: Analytics, input: Save, deps: Deps) => saves.save(port, input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => savingBody(input, deps, postgres)
