import type { Guard } from '@cella/org-db'

// Every guard invoice-transaction registers, each SQL's alone: whether
// an issue or a void is in the books reads several records, the
// invoice's posting for the event, its entry's date and its lines against
// those the event posts, and each guard returns
// `invoice_transaction.unposted`, no `SELECT CASE`.
export const guards: Guard[] = [
  {
    fn: 'invoice_transaction.issued',
    sqlOnly: 'several records: the issue\'s posting, the entry the payload names, its entry\'s date and its lines against those the issue posts, by invoice_transaction.unposted; no SELECT CASE',
  },
  {
    fn: 'invoice_transaction.voided',
    sqlOnly: 'several records: the void\'s posting, the entry the payload names, its entry\'s date and its lines against those the void posts, by invoice_transaction.unposted; no SELECT CASE',
  },
]
