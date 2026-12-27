import { rule } from '@cella/org-models'

// Expense-file's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guard in `server/drivers/pg/001-expense-file.sql` is the
// authority, run by the notary; its pg driver lists it and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike. A capture that
// carries no receipt attaches nothing: that is each rule's other way to
// hold. That the file was uploaded by this write, of its class, about the
// member, is the file feat's own check, which the guard calls: that rule
// is SQL's alone. Each rule refuses in the words its guard says, its
// reason and its fix, each `{field}` the value it read.

// What an attachment's guard judges: the command, the file the payload
// names, the expense it names, as it names it and as it is, and that file
// attached to it, as the write leaves them, each null where there is
// none, and what the file feat's check says of the file, null where it
// lets it stand.
export interface Attaching {
  action: string | null
  file: string | null
  named: string | null
  id: string | null
  member: string | null
  status: 'draft' | 'submitted' | 'approved' | 'refused' | 'reimbursed' | null
  attached: string | null
  stored: string | null
  actor: string | null
}

const attach = 'expense-file:expense:attach'
const capture = 'expense:expense:capture'

// The expense is there; a receipt for an expense not there is refused in
// the same words before anything is stored.
export const known = rule<Attaching>({
  on: [attach, capture],
  when: (s) => s.file.exists().not().and(s.action.eq('expense:expense:capture')).or(s.id.exists()),
  refuse: { reason: 'no expense {named}', fix: 'Name an expense the coop holds.' },
})

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  known,
  rule<Attaching>({
    on: [attach, capture],
    when: (s) => s.file.exists().not().and(s.action.eq('expense:expense:capture')).or(s.member.eq(s.actor)),
    refuse: { reason: '{id} is another member\'s expense, and a receipt is attached only to one\'s own', fix: 'Attach it to an expense of your own.' },
  }),
  rule<Attaching>({
    on: [attach, capture],
    when: (s) => s.file.exists().not().and(s.action.eq('expense:expense:capture')).or(s.status.in(['refused', 'reimbursed']).not()),
    refuse: { reason: '{id} is {status}', fix: 'Attach it to an expense still open.' },
  }),
  rule<Attaching>({
    on: [attach, capture],
    when: (s) => s.file.exists().not().and(s.action.eq('expense:expense:capture')).or(s.attached.exists()),
    refuse: { reason: '{file} is not attached to {id}', fix: 'Attach it with this write.' },
  }),
  rule({
    on: [attach, capture],
    sqlOnly: 'the file feat\'s check, file.stored, its last: the file was uploaded by this write, of class expense-receipt, about the expense\'s member',
    refuse: { reason: 'the file is not the member\'s receipt: {stored}', fix: 'Upload the receipt with this write, about yourself.' },
  }),
]
