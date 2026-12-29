// Replay equality after every scenario (architecture/getting-there.md, "Replay
// equality"): `cella test e2e` runs this once it has folded a scenario's
// log, `node replayed.ts <db> <fold>`, and fails the scenario where
// core's circles', expense's, bill's, membership's, task's, meeting's, invoice's, timesheet's, payslip's, contact's, document's, project's, employment's, motion's, account's, returns', transaction's, file's, import's, report's, field's, blob's or person's state, or expense-file's, expense-project's, expense-transaction's, bill-transaction's, invoice-transaction's, payslip-transaction's, returns-transaction's, account-membership-transaction's, account-transaction's, account-membership-payslip-transaction's, account-membership-returns-transaction's, project-task's, project-timesheet's, payslip-timesheet's, membership-task's, contact-invoice's, contact-project's, invoice-project's, membership-project's, membership-motion's, document-membership's, document-motion's, employment-membership's, motion-returns', document-meeting's, meeting-membership's, meeting-motion's or core's circle-policy's, evolved from
// the log by its model, differs from the fold, row for row, naming
// each difference. It fails it, too, where a settled entry of an op
// the guard of enabling judges names no circle, or an applied item of a
// plural entry's does (`cella.items`), and its feat does not
// register it the root's by design (`circle.rootward`): every powered
// write of such a feat names its record's circle (architecture/commands.md,
// "Commands"), so a handler that forgets is found by its first real write.
// Given the database alone, `node replayed.ts <db>`, it reads only what
// needs no fold, the circles the log's writes name, as `cella test e2e`
// does for a scenario whose file says why its log cannot fold
// (`// unfolded:`), before it tries the fold all the same.
import pg from 'pg'
import { evolved } from './fold.ts'

const [db, into] = process.argv.slice(2)
if (!db) {
  console.error('replayed: name the scenario\'s database, and its fold')
  process.exit(2)
}
// The ops of the scenario's settled entries that name no circle where
// they must, each once, in order.
const unnamed = async (): Promise<string[]> => {
  const source = new pg.Client({ database: db })
  await source.connect()
  try {
    const { rows } = await source.query<{ op: string }>(
      `SELECT DISTINCT l.op FROM cella.log l
       WHERE l.settled AND EXISTS (SELECT FROM cella.items(l.form) i WHERE i ->> 'circle' IS NULL)
         AND EXISTS (SELECT FROM circle.concerns(l.op))
         AND NOT EXISTS (SELECT FROM circle.rootward r WHERE r.op = l.op)
       ORDER BY l.op`,
    )
    return rows.map((r) => r.op)
  } finally {
    await source.end()
  }
}
const uncircled = await unnamed()
if (uncircled.length > 0) {
  console.error(`${db}'s log holds writes naming no circle, of ops not registered the root's by design: ${uncircled.join(', ')}; each handler names its record's circle, read from the record`)
  process.exit(1)
}
if (!into) {
  console.log(`${db}'s log names a circle in every write that must`)
  process.exit(0)
}
const { circles, roles, seats, expenses, bills, memberships, tasks, meetings, agenda, invoices, entries, months, runs, contacts, documents, projects, workers, motions, accounts, distributions, journal, files, imports, reports, fields, fills, blobs, attachments, people, devices, policies, receipts, rebills, postings, billPostings, invoicePostings, payslipPostings, distributionPostings, capital, carries, instalments, credits, replaced, readings, minutes, marks, tablings, adoptions, candidacies, approvals, mandates, copies, filings, bookings, timed, assignments, billings, commissions, charges, shares, placed, differ } = await evolved(db, into)
if (differ.length > 0) {
  console.error(`the state evolved from ${db}'s log differs from its fold ${into}:\n${differ.join('\n')}`)
  process.exit(1)
}
console.log(`replayed ${circles} circles, ${roles} roles, ${seats} seats, ${expenses} expenses, ${bills} bills, ${memberships} memberships, ${tasks} tasks, ${meetings} meetings, ${agenda} agenda items, ${invoices} invoices, ${entries} timesheet entries, ${months} timesheet months, ${runs} payslip runs, ${contacts} contacts, ${documents} documents, ${projects} projects, ${workers} workers, ${motions} motions, ${accounts} accounts, ${distributions} distributions, ${journal} journal entries, ${files} files, ${imports} imports, ${reports} reports, ${fields} fields, ${fills} fills, ${blobs} blobs, ${attachments} attachments, ${people} people, ${devices} devices, ${policies} policies, ${receipts} receipts, ${rebills} rebills, ${postings} postings, ${billPostings} bill postings, ${invoicePostings} invoice postings, ${payslipPostings} payslip postings, ${distributionPostings} distribution postings, ${capital} capital records, ${carries} carries, ${instalments} instalment records, ${credits} credits, ${replaced} replaced rows, ${readings} readings, ${adoptions} adoptions, ${candidacies} candidacies, ${approvals} approvals, ${minutes} minutes, ${marks} marks, ${tablings} tablings, ${mandates} mandates, ${copies} copies, ${filings} filings, ${bookings} bookings, ${timed} timed payslips, ${assignments} assignments, ${billings} billings, ${commissions} commissions, ${charges} charges, ${shares} budget shares and ${placed} sets of project members of ${db}'s log, equal to its fold row for row`)
