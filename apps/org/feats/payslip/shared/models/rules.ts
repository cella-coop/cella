import { rule, type Day } from '@cella/org-models'

// Payslip's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/001-payslip.sql` are the
// authority, run by the notary; its pg driver lists them and compiles
// each rule to the `WHEN` its guard refuses under, and its conformance
// test holds the two equal, and refusing and allowing alike. A guard
// judges a write as it leaves the run, so a rule reads that, and who
// wrote it when. What a run's payslips hold against what its members are
// due, and its spread against the coop's terms, read several records:
// those rules are SQL's alone.

// What a run's guards judge: the run of the month the payload names, as
// the write leaves it, every field of it null where there is none.
export interface Running {
  // Its month, where the run is there.
  run: string | null
  generated: Day | null
  approved: Day | null
  approver: string | null
  paid: Day | null
  actor: string | null
  today: Day
}

const generate = 'payslip:run:generate'
const approve = 'payslip:run:approve'
const pay = 'payslip:run:pay'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Running>({
    on: generate,
    when: (s) => s.run.exists().and(s.generated.eq(s.today)),
    refuse: { reason: 'the write did not prepare the month\'s run', fix: 'Prepare the run of a month with salaried members.' },
  }),
  rule({
    on: generate,
    sqlOnly: 'several records: the month\'s salaried members, by payslip.due',
    refuse: { reason: 'the month has no salaried member', fix: 'Prepare a month whose members hold a salary.' },
  }),
  rule({
    on: generate,
    sqlOnly: 'several records: the currencies of the run\'s payslips',
    refuse: { reason: 'a run\'s payslips are in one currency', fix: 'Pay every salary of the month in one currency.' },
  }),
  rule({
    on: generate,
    sqlOnly: 'several records: the run\'s payslips against what its salaried members are due',
    refuse: { reason: 'the run\'s payslips are not what its salaried members are due', fix: 'Prepare the run again from its salaries.' },
  }),
  rule<Running>({
    on: [approve, pay],
    when: (s) => s.run.exists(),
    refuse: { reason: 'no run for the month', fix: 'Prepare the month\'s run first.' },
  }),
  rule<Running>({
    on: approve,
    when: (s) => s.approved.eq(s.today).and(s.approver.eq(s.actor)),
    refuse: { reason: 'the write did not approve the run, by its actor on its day', fix: 'Approve a prepared run.' },
  }),
  rule({
    on: approve,
    sqlOnly: 'several records: the run\'s highest and lowest gross against the coop\'s ratio, by payslip.spread',
    refuse: { reason: 'the run\'s pay spreads wider than the coop\'s ratio', fix: 'Keep its highest salary within the ratio of its lowest.' },
  }),
  rule<Running>({
    on: pay,
    when: (s) => s.paid.eq(s.today),
    refuse: { reason: 'the write did not pay the run on its day', fix: 'Pay an approved run.' },
  }),
]
