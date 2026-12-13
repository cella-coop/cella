import { rule } from '@cella/org-models'

// Expense-file's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guard in `server/drivers/pg/001-expense-file.sql` is the
// authority, run by the notary; its pg driver lists it and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike. A capture that
// carries no receipt attaches nothing: that is each rule's other way to
// hold. That the file was uploaded by this write, of its class, about the
// member, is the file feat's own check, which the guard calls: that rule
// is SQL's alone.

// What an attachment's guard judges: the command, the file the payload
// names, the expense it names and that file attached to it, as the write
// leaves them, each null where there is none.
export interface Attaching {
  action: string | null
  file: string | null
  id: string | null
  member: string | null
  status: 'draft' | 'submitted' | 'approved' | 'refused' | 'reimbursed' | null
  attached: string | null
  actor: string | null
}

const attach = 'expense-file:expense:attach'
const capture = 'expense:expense:capture'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Attaching>({
    on: [attach, capture],
    when: (s) => s.file.exists().not().and(s.action.eq('expense:expense:capture')).or(s.id.exists()),
    refuse: { reason: 'no such expense', fix: 'Name an expense the coop holds.' },
  }),
  rule<Attaching>({
    on: [attach, capture],
    when: (s) => s.file.exists().not().and(s.action.eq('expense:expense:capture')).or(s.member.eq(s.actor)),
    refuse: { reason: 'a receipt is attached only to one\'s own expense', fix: 'Attach it to an expense of your own.' },
  }),
  rule<Attaching>({
    on: [attach, capture],
    when: (s) => s.file.exists().not().and(s.action.eq('expense:expense:capture')).or(s.status.in(['refused', 'reimbursed']).not()),
    refuse: { reason: 'the expense is refused or reimbursed', fix: 'Attach it to an expense still open.' },
  }),
  rule<Attaching>({
    on: [attach, capture],
    when: (s) => s.file.exists().not().and(s.action.eq('expense:expense:capture')).or(s.attached.exists()),
    refuse: { reason: 'the file is not attached to the expense', fix: 'Attach it with this write.' },
  }),
  rule({
    on: [attach, capture],
    sqlOnly: 'the file feat\'s check, file.stored, its ELSE: the file was uploaded by this write, of class expense-receipt, about the expense\'s member',
    refuse: { reason: 'the file was not uploaded by this write as the member\'s receipt', fix: 'Upload the receipt with this write, about yourself.' },
  }),
]
