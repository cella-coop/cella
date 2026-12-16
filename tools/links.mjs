// links: the grafts' link tables still keeping their circle, and core's
// policy `circle` with it, until each graft drops it and declares its
// ends (architecture.md, "Link tables"). A link table links records of
// the feats its graft joins and is no record of its own, so it reads
// where every end reads, by core's policy `ends`. The SQL check refuses a
// graft's table that is neither a link, a record of its own nor a
// registry, unless it is listed here, and a listed table that declares
// its ends or is no graft's table, so the list only shrinks. `feat-check`
// counts it.

export const pending = new Set([
  'bill_transaction.posting',
  'contact_invoice.billing',
  'contact_project.commission',
  'document_meeting.minutes',
  'document_membership.reading',
  'document_motion.adoption',
  'expense_file.receipt',
  'expense_project.rebill',
  'expense_transaction.posting',
  'invoice_project.charge',
  'invoice_transaction.posting',
  'meeting_membership.attendance',
  'meeting_motion.tabled',
  'membership_motion.replaced',
  'membership_project.lead',
  'membership_project.member',
  'membership_task.assignment',
  'motion_proposal.consideration',
  'motion_returns.approval',
  'payslip_transaction.posting',
  'project_task.filing',
  'project_timesheet.booking',
  'returns_transaction.distribution',
])
