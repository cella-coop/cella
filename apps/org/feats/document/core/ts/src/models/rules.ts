import { rule, type Day } from '@cella/org-models'

// Document's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `core/sql/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the document, so a rule reads that and the payload. Whether the
// motion changed the circle's policies, and whether the version reads
// those in force, read several records: those rules are SQL's alone.

// What `document.generates` judges: the generated document the payload
// names, the version it names and that version's generation of the
// motion, every field of each null where there is none.
export interface Generating {
  // The document, where it is generated.
  generated: string | null
  // A version other than the one it replaces that cites the motion, where
  // the one it replaces does not.
  cited: string | null
  // The version, where the document holds it.
  version: string | null
  // The day its generation of the motion reads, where it cites it.
  day: Day | null
  // The day it must read: the later of the payload's day and the one the
  // version it replaces reads (`document.reads`).
  reads: Day | null
}

// What `document.handmade` judges: the document the payload names, where
// it is generated.
export interface Handmade {
  generated: string | null
}

const generate = 'document:document:generate'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Generating>({
    on: generate,
    when: (s) => s.generated.exists(),
    refuse: { reason: 'the document is not generated from policies', fix: 'Generate a document its circle\'s policies make.' },
  }),
  rule<Generating>({
    on: generate,
    when: (s) => s.cited.exists().not(),
    refuse: { reason: 'another version cites the motion, and a later one is adopted since', fix: 'Generate from the motion that changed the policies after it.' },
  }),
  rule({
    on: generate,
    sqlOnly: 'several records: the circle\'s policies the motion adopted or ended on the day',
    refuse: { reason: 'the motion adopts or ends no policy of the circle on the day', fix: 'Name the motion that changed its policies that day.' },
  }),
  rule<Generating>({
    on: generate,
    when: (s) => s.version.exists(),
    refuse: { reason: 'the document has no such version', fix: 'Name the version the write saved.' },
  }),
  rule<Generating>({
    on: generate,
    when: (s) => s.day.exists(),
    refuse: { reason: 'the version cites no motion', fix: 'Cite the motion and the day the version reads.' },
  }),
  rule<Generating>({
    on: generate,
    when: (s) => s.day.ge(s.reads),
    refuse: { reason: 'a generation never goes back', fix: 'Read the day the version it replaces reads, or later.' },
  }),
  rule<Generating>({
    on: generate,
    when: (s) => s.day.le(s.reads),
    refuse: { reason: 'the version reads a later day than its motion\'s', fix: 'Read the later of the motion\'s day and the one the version it replaces reads.' },
  }),
  rule({
    on: generate,
    sqlOnly: 'several records: the circle\'s policies in force on the day against the lines the version reads',
    refuse: { reason: 'the version does not read the policies in force', fix: 'Generate it again from the policies in force.' },
  }),
  rule<Handmade>({
    on: ['document:document:edit', 'document:document:version', 'document:document:adopt'],
    when: (s) => s.generated.exists().not(),
    refuse: { reason: 'a generated document changes only as its circle\'s policies do', fix: 'Change the policies, by a motion.' },
  }),
]
