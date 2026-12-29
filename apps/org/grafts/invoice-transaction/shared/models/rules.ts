import type { Declared } from '@cella/org-models'

// Invoice-transaction's rules (architecture/record-changes.md, "Rules, enforced twice"):
// none. Its guards in `server/drivers/pg/001-invoice-transaction.sql`, that an issue
// and a void are in the books, read the invoice's posting, its entry and
// its lines against the event's, several records, and are no `SELECT
// CASE`: its pg driver lists both SQL's alone, with why.
export const rules: readonly Declared[] = Object.freeze([])
