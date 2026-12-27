import { rule, type Day } from '@cella/org-models'

// Payslip's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/001-payslip.sql` are the
// authority, run by the notary; its pg driver lists them and compiles
// each rule to the `WHEN` its guard refuses under, and its conformance
// test holds the two equal, and refusing and allowing alike. A guard
// judges a write as it leaves the run, so a rule reads that, and who
// wrote it when. What a run's payslips hold against what its members are
// due, and its spread against the coop's terms, read several records:
// those rules are SQL's alone. Each rule refuses in the words its guard
// says, its reason and its fix, a `{field}` in them the value read, and
// never names a member (architecture/record-changes.md, "Conformance").

// What a run's guards judge: the run of the month the payload names, as
// the write leaves it, every field of it null where there is none.
export interface Running {
  // The month the payload names.
  month: string | null
  // Its month, where the run is there.
  run: string | null
  generated: Day | null
  approved: Day | null
  approver: string | null
  paid: Day | null
  actor: string | null
  today: Day
  // What the rules SQL alone judges read, to say why they refuse: the
  // currencies of the run's payslips, joined by `and`, and its highest
  // and lowest gross, in cents, with the coop's ratio between them.
  currencies: string | null
  top: string | null
  bottom: string | null
  ratio: string | null
}

const generate = 'payslip:run:generate'
const approve = 'payslip:run:approve'
const pay = 'payslip:run:pay'

// The month a generation names has salaried members, and the run an
// approval or a payment names is there: its handlers refuse a generation
// of a month with none, and an approval or a payment of no run, in these
// words before evolve.
export const salaried = rule({
  on: generate,
  sqlOnly: 'several records: the month\'s salaried members, by payslip.due',
  refuse: { reason: '{month} has no salaried member', fix: 'Prepare a month whose members hold a salary.' },
})

export const prepared = rule<Running>({
  on: [approve, pay],
  when: (s) => s.run.exists(),
  refuse: { reason: 'no run for {month}', fix: 'Prepare the month\'s run first.' },
})

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Running>({
    on: generate,
    when: (s) => s.run.exists().and(s.generated.eq(s.today)),
    refuse: { reason: '{month}\'s run was not prepared by this write', fix: 'Prepare the run of a month with salaried members.' },
  }),
  salaried,
  rule({
    on: generate,
    sqlOnly: 'several records: the currencies of the run\'s payslips',
    refuse: {
      reason: '{month}\'s payslips are in {currencies}: a run sums its pay in one currency, and foreign exchange is not yet supported',
      fix: 'Pay every salary of the month in one currency.',
    },
  }),
  rule({
    on: generate,
    sqlOnly: 'several records: the run\'s payslips against what its salaried members are due',
    refuse: { reason: '{month}\'s payslips are not what its salaried members are due', fix: 'Prepare the run again from its salaries.' },
  }),
  prepared,
  rule<Running>({
    on: approve,
    when: (s) => s.approved.eq(s.today).and(s.approver.eq(s.actor)),
    refuse: { reason: '{month}\'s run was not approved by this write', fix: 'Approve a prepared run.' },
  }),
  rule({
    on: approve,
    sqlOnly: 'several records: the run\'s highest and lowest gross against the coop\'s ratio, by payslip.spread',
    refuse: {
      reason: '{month}\'s highest salary, {top} cents, is more than {ratio} times its lowest, {bottom} cents',
      fix: 'Keep its highest salary within the ratio of its lowest.',
    },
  }),
  rule<Running>({
    on: pay,
    when: (s) => s.paid.eq(s.today),
    refuse: { reason: '{month}\'s run was not paid by this write', fix: 'Pay an approved run.' },
  }),
]
