import type { Db, Deps } from '@cella/org-db'
import * as freezes from '../handlers/freeze.ts'
import * as opens from '../handlers/open.ts'
import { openPeriod as starting } from '../handlers/period.ts'
import { adoptTerms as adopting } from '../handlers/adopt.ts'
import { closePeriod as closing } from '../handlers/close.ts'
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
// port (architecture/package.md, "Ports and drivers, laid out"). `freezing`, `opening` and
// `holding` run inside another write's transaction, as a graft composes
// them. Each command takes a list of items and answers what applied and
// what was refused (architecture/record-changes.md, "Plural calls"), atomic as its
// label declares.

export const freezing = (tx: Db, holder: string) => freezes.freezing(tx, holder, postgres)
export const opening = (tx: Db, accounts: Open[]) => opens.opening(tx, accounts, postgres)
export const holding = (tx: Db, input: Hold) => opens.holding(tx, input, postgres)

type Asked = { atomic?: boolean }

export const openPeriod = (items: OpenPeriod[], deps: Deps, o: Asked = {}) => starting(items, deps, postgres, o)
export const closePeriod = (items: Close[], deps: Deps, o: Asked = {}) => closing(items, deps, postgres, o)
export const adoptTerms = (items: Adopt[], deps: Deps, o: Asked = {}) => adopting(items, deps, postgres, o)
export const freeze = (items: Freeze[], deps: Deps, o: Asked = {}) => freezes.freeze(items, deps, postgres, o)
export const freezeOwn = (items: { holder: string }[], deps: Deps, o: Asked = {}) => freezes.freezeOwn(items, deps, postgres, o)
export const saveBodyAccount = (items: BodySaveAccount[], deps: Deps, o: Asked = {}) => savingAccount(items, deps, postgres, o)
export const saveBodyPeriod = (items: BodySavePeriod[], deps: Deps, o: Asked = {}) => savingPeriod(items, deps, postgres, o)
export const saveBodyTerms = (items: BodySaveTerms[], deps: Deps, o: Asked = {}) => savingTerms(items, deps, postgres, o)
