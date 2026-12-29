import { rule, type Day } from '@cella/org-models'

// Import's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guard in `server/drivers/pg/001-import.sql` is the
// authority, run by the notary; its pg driver lists it and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike. A guard judges a
// write as it leaves the run, so a rule reads that, the payload and who
// wrote it when. Each rule refuses in the words its guard says, its reason
// and its fix, a `{field}` in them the value read, and never names the
// importer (architecture/record-changes.md, "Conformance").

// What `import.records` judges: the run the payload names, every field
// of it null where there is none, and the run the payload says it is.
export interface Judged {
  // The run the payload names, by the id it names.
  named: string | null
  id: string | null
  actor: string | null
  day: Day | null
  kind: string | null
  dry: boolean | null
  settled: number | null
  refused: number | null
  namedKind: string | null
  namedDry: boolean | null
  namedSettled: number | null
  namedRefused: number | null
  writer: string | null
  today: Day
}

const record = 'import:run:record'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Judged>({
    on: record,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no run {named}', fix: 'Name the run the write recorded.' },
  }),
  rule<Judged>({
    on: record,
    when: (s) => s.actor.eq(s.writer).and(s.day.eq(s.today)),
    refuse: { reason: '{id} was not recorded by this write', fix: 'Record your own import today.' },
  }),
  rule<Judged>({
    on: record,
    when: (s) =>
      s.kind
        .eq(s.namedKind)
        .and(s.dry.eq(s.namedDry))
        .and(s.settled.eq(s.namedSettled))
        .and(s.refused.eq(s.namedRefused)),
    refuse: { reason: '{id} is not the run the write names', fix: 'Record the run as it came out.' },
  }),
]
