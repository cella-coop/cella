// Replay equality after every scenario (architecture.md, "Replay
// equality"): `cella test e2e` runs this once it has folded a scenario's
// log, `node replayed.ts <db> <fold>`, and fails the scenario where
// expense's, bill's, membership's, proposal's, task's, invoice's, timesheet's, payslip's, contact's, document's, project's, employment's, motion's, account's, returns', transaction's, file's, import's or report's state, evolved from
// the log by its model, differs from the fold, row for row, naming
// each difference.
import { evolved } from './fold.ts'

const [db, into] = process.argv.slice(2)
if (!db || !into) {
  console.error('replayed: name the scenario\'s database and its fold')
  process.exit(2)
}
const { expenses, bills, memberships, proposals, tasks, invoices, entries, months, runs, contacts, documents, projects, workers, motions, accounts, distributions, journal, files, imports, reports, differ } = await evolved(db, into)
if (differ.length > 0) {
  console.error(`the state evolved from ${db}'s log differs from its fold ${into}:\n${differ.join('\n')}`)
  process.exit(1)
}
console.log(`replayed ${expenses} expenses, ${bills} bills, ${memberships} memberships, ${proposals} proposals, ${tasks} tasks, ${invoices} invoices, ${entries} timesheet entries, ${months} timesheet months, ${runs} payslip runs, ${contacts} contacts, ${documents} documents, ${projects} projects, ${workers} workers, ${motions} motions, ${accounts} accounts, ${distributions} distributions, ${journal} journal entries, ${files} files, ${imports} imports and ${reports} reports of ${db}'s log, equal to its fold row for row`)
