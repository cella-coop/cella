import type { Db, Deps } from '@cella/org-db'
import * as freezes from '../handlers/freeze.ts'
import * as opens from '../handlers/open.ts'
import * as period from '../handlers/period.ts'
import { adopt as adopting } from '../handlers/adopt.ts'
import { close as closing } from '../handlers/close.ts'
import { saveBodyAccount as savingAccount } from '../handlers/body-account.ts'
import { saveBodyPeriod as savingPeriod } from '../handlers/body-period.ts'
import { saveBodyTerms as savingTerms } from '../handlers/body-terms.ts'
import { postgres } from '../drivers/pg/books.ts'
import type { Freeze, Hold, Open } from '../../shared/models/account.ts'
import type { Close, OpenPeriod } from '../../shared/models/period.ts'
import type { Adopt } from '../../shared/models/terms.ts'
import type { BodySaveAccount } from '../../shared/models/body-account.ts'
import type { BodySavePeriod } from '../../shared/models/body-period.ts'
import type { BodySaveTerms } from '../../shared/models/body-terms.ts'

// The feat's writes, each handler bound to the Books port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers"). `freezing`, `opening` and
// `holding` run inside another write's transaction, as a graft composes
// them.

export const freezing = (tx: Db, holder: string) => freezes.freezing(tx, holder, postgres)
export const opening = (tx: Db, accounts: Open[]) => opens.opening(tx, accounts, postgres)
export const holding = (tx: Db, input: Hold) => opens.holding(tx, input, postgres)

export const open = (input: OpenPeriod, deps: Deps) => period.open(input, deps, postgres)
export const close = (input: Close, deps: Deps) => closing(input, deps, postgres)
export const adopt = (input: Adopt, deps: Deps) => adopting(input, deps, postgres)
export const freeze = (input: Freeze, deps: Deps) => freezes.freeze(input, deps, postgres)
export const freezeOwn = (input: { holder: string }, deps: Deps) => freezes.freezeOwn(input, deps, postgres)
export const saveBodyAccount = (input: BodySaveAccount, deps: Deps) => savingAccount(input, deps, postgres)
export const saveBodyPeriod = (input: BodySavePeriod, deps: Deps) => savingPeriod(input, deps, postgres)
export const saveBodyTerms = (input: BodySaveTerms, deps: Deps) => savingTerms(input, deps, postgres)
