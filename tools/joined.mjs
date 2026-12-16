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
  ['contact-invoice', ['contact.contact', 'contact.named', 'invoice.invoice', 'invoice.standing']],
  ['contact-project', ['contact.contact', 'project.project']],
  ['document-meeting', ['document.document', 'meeting.meeting']],
  ['document-membership', ['document.adopted', 'document.document', 'document.version', 'membership.member']],
  ['employment-membership', ['employment.worker', 'membership.member']],
  ['employment-payslip', ['employment.worker', 'payslip.payslip', 'payslip.salary']],
  ['employment-timesheet', ['employment.worker']],
  ['expense-file', ['expense.expense', 'file.file']],
  ['expense-invoice-project-timesheet', ['project.project']],
  ['expense-membership', ['expense.expense']],
  ['expense-project', ['expense.expense', 'project.project']],
  ['expense-transaction', ['expense.expense', 'transaction.entry', 'transaction.line']],
  ['invoice-project', ['invoice.invoice', 'project.project']],
  ['invoice-transaction', ['invoice.invoice', 'invoice.payment', 'transaction.entry', 'transaction.line']],
  ['meeting-membership', ['meeting.meeting', 'meeting.setting', 'membership.member']],
  ['meeting-motion', ['meeting.item', 'motion.motion']],
  ['membership-project', ['membership.member', 'project.project']],
  ['membership-task', ['membership.member', 'task.task']],
  ['membership-timesheet', ['membership.member']],
  ['payslip-returns', ['payslip.salary', 'returns.distribution', 'returns.part']],
  ['payslip-timesheet', ['payslip.payslip', 'timesheet.entry', 'timesheet.sheet']],
  ['payslip-transaction', ['payslip.payslip', 'payslip.run', 'transaction.entry', 'transaction.line']],
  ['project-task', ['project.milestone', 'project.project', 'task.task']],
  ['project-timesheet', ['project.milestone', 'project.progress', 'project.project', 'timesheet.entry']],
  ['returns-timesheet', ['returns.distribution', 'returns.part', 'timesheet.entry', 'timesheet.period']],
  ['returns-transaction', ['returns.distribution', 'returns.share', 'transaction.entry', 'transaction.line']],
])
