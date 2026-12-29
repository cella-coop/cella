import type { Deps } from '@cella/org-db'
import { recordRun as recording } from '../handlers/record.ts'
import { saveBody as saving } from '../handlers/body.ts'
import { postgres } from '../drivers/pg/runs.ts'
import type { Recording } from '../../shared/models/run.ts'
import type { BodySave } from '../../shared/models/body.ts'

// The feat's writes, each handler bound to the Runs port's pg driver, so
// the shell, the root's import and a test call them by name and never
// see the port (architecture/package.md, "Ports and drivers, laid out"). Each command takes
// a list of items and answers what applied and what was refused
// (architecture/record-changes.md, "Plural calls"), atomic as its label declares.

type Asked = { atomic?: boolean }

export const recordRun = (items: Recording[], deps: Deps, o: Asked = {}) => recording(items, deps, postgres, o)
export const saveBody = (items: BodySave[], deps: Deps, o: Asked = {}) => saving(items, deps, postgres, o)
