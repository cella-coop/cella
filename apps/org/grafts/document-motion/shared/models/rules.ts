import { rule } from '@cella/org-models'

// Document-motion's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/` are the authority, run
// by the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the records, so a rule reads those and the payload. What each
// of a proposal's actions and each of a message's links names reads
// several records: those guards are SQL's alone.
// Each rule refuses in the words its guard says, its reason and its fix,
// each `{field}` the value it read.

// What `document_motion.adopts` judges: the motion the payload cites, its
// action asking to adopt the document the payload names, and the version
// the payload names of it, every field null where there is none.
export interface Judged {
  // The motion, the document and the version, as the payload names them.
  cited: string | null
  document: string | null
  named: string | null
  id: string | null
  // The motion's, where its action asks to adopt the document.
  asking: string | null
  version: string | null
  // The hash the action names the content by, and the version's.
  asked: string | null
  hash: string | null
}

const adopt = 'document:document:adopt'

// In the order the guard tries them: the first that refuses says why.
export const rules = [
  rule<Judged>({
    on: adopt,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no motion {cited}', fix: 'Cite a motion the coop holds.' },
  }),
  rule<Judged>({
    on: adopt,
    when: (s) => s.asking.exists(),
    refuse: { reason: '{id} does not adopt {document}', fix: 'Cite the motion that asks to adopt it.' },
  }),
  rule<Judged>({
    on: adopt,
    when: (s) => s.version.exists(),
    refuse: { reason: '{document} has no version {named}', fix: 'Name a version of the document.' },
  }),
  rule<Judged>({
    on: adopt,
    when: (s) => s.hash.eq(s.asked),
    refuse: { reason: '{version} does not hash as {id} names it', fix: 'Adopt a version holding the content the members voted on.' },
  }),
]
