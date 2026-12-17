// joined: the grafts still reading a feat they join by its tables, each
// with the tables it reads, until the read path moves them to the feat's
// published queries, and a guard's to its guard query (architecture.md,
// "Permissions"; "Layers and state", L7). The SQL check refuses a graft's
// read of a joined feat's table that is not listed here, naming the
// published queries to read instead, and a listed table the graft no
// longer reads, so the list only shrinks. `feat-check` counts it.

export const pending = new Map([
  ['account-membership', ['account.account', 'account.terms', 'membership.member']],
  ['account-membership-payslip-transaction', ['account.terms', 'payslip.payslip', 'transaction.line']],
  ['account-membership-returns', ['account.account', 'membership.member', 'returns.statement', 'returns.terms']],
  ['account-membership-returns-transaction', ['account.account', 'membership.member', 'returns.distribution', 'returns.statement', 'transaction.line']],
  ['account-membership-transaction', ['account.account', 'account.terms', 'membership.member', 'transaction.entry', 'transaction.line']],
  ['account-returns', ['account.period', 'returns.distribution', 'returns.terms']],
  ['account-transaction', ['account.account', 'account.period', 'account.rubric', 'transaction.entry', 'transaction.line']],
  ['bill-transaction', ['bill.bill', 'transaction.entry', 'transaction.line']],
  ['contact-invoice', ['contact.contact', 'invoice.invoice', 'invoice.standing']],
  ['employment-membership', ['employment.worker', 'membership.member']],
  ['expense-file', ['expense.expense', 'file.file']],
  ['expense-membership', ['expense.expense']],
  // Its shared sums alone, `spent`, which read as their owner, every
  // reader's: Postgres reads a reader's query nested in them as their
  // reader, so they read the table until expense publishes what they sum.
  ['expense-project', ['expense.expense']],
  ['expense-transaction', ['expense.expense', 'transaction.entry', 'transaction.line']],
  // Its shared sums alone, `invoiced`, which read as their owner, every
  // reader's, as `spent` reads expense's.
  ['invoice-project', ['invoice.invoice']],
  ['invoice-transaction', ['invoice.invoice', 'invoice.payment', 'transaction.entry', 'transaction.line']],
  // Its share before an approval alone, `work_share`, which reads as its
  // owner, a worker's whoever reads the distribution.
  ['payslip-returns', ['returns.distribution']],
  ['payslip-transaction', ['payslip.payslip', 'payslip.run', 'transaction.entry', 'transaction.line']],
  // Its sums of a project's time alone, `burn` and its analytical
  // contract's, which read as their owner, every reader's, as `spent`
  // reads expense's.
  ['project-timesheet', ['timesheet.entry']],
  // Its share before an approval alone, `time_share`, as payslip-returns's
  // `work_share` reads it.
  ['returns-timesheet', ['returns.distribution']],
  ['returns-transaction', ['returns.distribution', 'returns.share', 'transaction.entry', 'transaction.line']],
])
