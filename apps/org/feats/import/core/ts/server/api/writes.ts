import type { Deps } from '@cella/org-db'
import * as runs from '../handlers/record.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/runs.ts'
import type { Recording } from '../../shared/models/run.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Runs port's pg driver, so
// the shell, the root's import and a test call them by name and never
// see the port (architecture.md, "Ports and drivers").

export const record = (input: Recording, deps: Deps) => runs.record(input, deps, postgres)
export const saveBody = (input: BodySave, deps: Deps) => saving(input, deps, postgres)
