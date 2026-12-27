import { rule, type Day } from '@cella/org-models'

// Report's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guard in `server/drivers/pg/001-report.sql` is the
// authority, run by the notary; its pg driver lists it and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike. A guard judges a
// write as it leaves the report, so a rule reads that and who wrote it
// when. Each rule refuses in the words its guard says, its reason and its
// fix, a `{field}` in them the value read, and never names the owner
// (architecture/record-changes.md, "Conformance").

// What `report.saves` judges: the report the payload names, as the write
// leaves it, every field of it but `named` null where there is none.
export interface Saving {
  // The report the payload names, by the id it names.
  named: string | null
  // Its id, where it is one the feat draws itself.
  drawn: string | null
  // Its id, where it is a member's own.
  id: string | null
  owner: string | null
  saved: Day | null
  // The JSON type of what its definition reads from, its `from`; `from`
  // itself is JSON its guard compares as `jsonb`, by a sqlOnly rule.
  reads: string | null
  actor: string | null
  today: Day
}

const save = 'report:report:save'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Saving>({
    on: save,
    when: (s) => s.drawn.exists().not(),
    refuse: { reason: '{drawn} is a report the feat draws itself, saved by no one', fix: 'Save a report of your own.' },
  }),
  rule<Saving>({
    on: save,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no report {named}', fix: 'Name the report the write saved.' },
  }),
  rule<Saving>({
    on: save,
    when: (s) => s.owner.eq(s.actor),
    refuse: { reason: '{id} is another member\'s report, not the actor\'s', fix: 'Save it under another id.' },
  }),
  rule<Saving>({
    on: save,
    when: (s) => s.saved.eq(s.today),
    refuse: { reason: '{id} was not saved by this write', fix: 'Save it today.' },
  }),
  rule<Saving>({
    on: save,
    when: (s) => s.reads.eq('object'),
    refuse: { reason: '{id} reads no view', fix: 'Read at least one view.' },
  }),
  // What it reads from is no empty object, `{}`, as jsonb.
  rule({
    on: save,
    sqlOnly: 'compares jsonb, which the builder has no term for: one JSON has many texts',
    refuse: { reason: '{id} reads no view', fix: 'Read at least one view.' },
  }),
]
