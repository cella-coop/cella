import type { Deps } from '@cella/org-db'
import { adopt as adopting } from '../handlers/adopt.ts'
import { approve as approving } from '../handlers/approve.ts'
import { distribute as distributes, distributing as distributingSpec } from '../handlers/distribute.ts'
import { draft as drafting } from '../handlers/draft.ts'
import { saveBodyDistribution as savingDistribution } from '../handlers/body-distribution.ts'
import { saveBodyTerms as savingTerms } from '../handlers/body-terms.ts'
import { postgres } from '../drivers/pg/returns.ts'
import type { Approve, Distribute, Draft } from '../../shared/models/distribution.ts'
import type { Adopt } from '../../shared/models/terms.ts'
import type { BodySaveDistribution } from '../../shared/models/body-distribution.ts'
import type { BodySaveTerms } from '../../shared/models/body-terms.ts'

// The feat's writes, each handler bound to the Returns port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Each command takes a list
// of items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), atomic as its label declares, named by its verb and
// its entity, the terms or the distribution; `distributing` is one
// distribution's write, the spec returns-transaction wraps with its entry.

export const distributing = (input: Distribute) => distributingSpec(input, postgres)

type Asked = { atomic?: boolean }

export const adoptTerms = (items: Adopt[], deps: Deps, o: Asked = {}) => adopting(items, deps, postgres, o)
export const draftDistribution = (items: Draft[], deps: Deps, o: Asked = {}) => drafting(items, deps, postgres, o)
export const approveDistribution = (items: Approve[], deps: Deps, o: Asked = {}) => approving(items, deps, postgres, o)
export const distributeDistribution = (items: Distribute[], deps: Deps, o: Asked = {}) => distributes(items, deps, postgres, o)
export const saveBodyDistribution = (items: BodySaveDistribution[], deps: Deps, o: Asked = {}) => savingDistribution(items, deps, postgres, o)
export const saveBodyTerms = (items: BodySaveTerms[], deps: Deps, o: Asked = {}) => savingTerms(items, deps, postgres, o)
