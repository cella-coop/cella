import { rule, type Day, type Declared } from '@cella/org-models'

// Document's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the document, so a rule reads that and the payload. Whether the
// motion changed the circle's policies, and whether the version reads
// those in force, read several records: those rules are SQL's alone.
// Each rule refuses in the words its guard says, its reason and its fix,
// each `{field}` the value it read.

// What `document.generates` judges: the generated document the payload
// names, the version it names and that version's generation of the
// motion, every field of each null where there is none.
export interface Generating {
  // The document, as the payload names it.
  document: string | null
  // The motion, as the payload names it.
  motion: string | null
  // The version, as the payload names it.
  asked: string | null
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

// What `document.adopts` judges: the write's adoption, the one at its
// receipt of the document and version the payload names, and that
// version, every field of each null where there is none.
export interface Adopting {
  // The document and the version, as the payload names them.
  document: string | null
  asked: string | null
  // The adoption's receipt, where the write adopted the version.
  receipt: number | null
  // The version it adopts, where the document holds it.
  version: string | null
}

const generate = 'document:document:generate'
const adopt = 'document:document:adopt'

// Three guards judge generate or adopt: `generates`, `handmade` and
// `adopts`, each naming its own rules, in the order it tries them: the
// first that refuses says why.
export const generates: Declared[] = [
  rule<Generating>({
    on: generate,
    when: (s) => s.generated.exists(),
    refuse: { reason: '{document} is not generated from policies', fix: 'Generate a document its circle\'s policies make.' },
  }),
  rule<Generating>({
    on: generate,
    when: (s) => s.cited.exists().not(),
    refuse: { reason: '{cited} cites {motion}, and a later version is adopted since', fix: 'Generate from the motion that changed the policies after it.' },
  }),
  rule({
    on: generate,
    sqlOnly: 'several records: the circle\'s policies the motion adopted or ended on the day',
    refuse: { reason: '{motion} adopts or ends no policy of the document\'s circle on the day', fix: 'Name the motion that changed its policies that day.' },
  }),
  rule<Generating>({
    on: generate,
    when: (s) => s.version.exists(),
    refuse: { reason: '{document} has no version {asked}', fix: 'Name the version the write saved.' },
  }),
  rule<Generating>({
    on: generate,
    when: (s) => s.day.exists(),
    refuse: { reason: '{version} cites no motion', fix: 'Cite the motion and the day the version reads.' },
  }),
  rule<Generating>({
    on: generate,
    when: (s) => s.day.ge(s.reads),
    refuse: { reason: '{version} reads {day}, earlier than {reads}: a generation never goes back', fix: 'Read the day the version it replaces reads, or later.' },
  }),
  rule<Generating>({
    on: generate,
    when: (s) => s.day.le(s.reads),
    refuse: { reason: '{version} reads {day}, a later day than {reads}', fix: 'Read the later of the motion\'s day and the one the version it replaces reads.' },
  }),
  rule({
    on: generate,
    sqlOnly: 'several records: the circle\'s policies in force on the day against the lines the version reads',
    refuse: { reason: '{version} does not read the policies in force', fix: 'Generate it again from the policies in force.' },
  }),
]

export const handmade: Declared[] = [
  rule<Handmade>({
    on: ['document:document:edit', 'document:document:version', adopt],
    when: (s) => s.generated.exists().not(),
    refuse: { reason: '{generated} is generated, and changes only as its circle\'s policies do', fix: 'Change the policies, by a motion.' },
  }),
]

// `adopts`', on adopt and generate: the write adopted a version the
// document holds; that it adopted from the binding version, and a later
// one, read the adoptions before it.
export const adopts: Declared[] = [
  rule<Adopting>({
    on: [adopt, generate],
    when: (s) => s.receipt.exists(),
    refuse: { reason: 'the write adopts no version at its receipt', fix: 'Adopt the version the write names.' },
  }),
  rule<Adopting>({
    on: [adopt, generate],
    when: (s) => s.version.exists(),
    refuse: { reason: '{document} has no version {asked} to adopt', fix: 'Adopt a version the document holds.' },
  }),
  rule({
    on: [adopt, generate],
    sqlOnly: 'several records and concurrency: the base against the latest adoption before it, so two adoptions from one base cannot both settle',
    refuse: { reason: '{document} moved: its adopted version is not the base', fix: 'Adopt again from the version now binding.' },
  }),
  rule({
    on: [adopt, generate],
    sqlOnly: 'several records: the version against the one the latest adoption before it made binding',
    refuse: { reason: '{asked} is not later than the version adopted', fix: 'Adopt a later version.' },
  }),
]

// Every rule of document's guards.
export const rules: Declared[] = [...generates, ...handmade, ...adopts]
