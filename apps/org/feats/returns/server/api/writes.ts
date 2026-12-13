import type { Deps } from '@cella/org-db'
import { adopt as adopting } from '../handlers/adopt.ts'
import { approve as approving } from '../handlers/approve.ts'
import { distributing as distributes } from '../handlers/distribute.ts'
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
// port (architecture.md, "Ports and drivers"). `distributing` is the spec
// returns-transaction wraps with its entry.

export const distributing = (input: Distribute) => distributes(input, postgres)

export const adopt = (input: Adopt, deps: Deps) => adopting(input, deps, postgres)
export const draft = (input: Draft, deps: Deps) => drafting(input, deps, postgres)
export const approve = (input: Approve, deps: Deps) => approving(input, deps, postgres)
export const saveBodyDistribution = (input: BodySaveDistribution, deps: Deps) => savingDistribution(input, deps, postgres)
export const saveBodyTerms = (input: BodySaveTerms, deps: Deps) => savingTerms(input, deps, postgres)
