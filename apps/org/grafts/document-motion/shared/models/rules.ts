import { rule } from '@cella/org-models'

// Document-motion's rules, declared once as data (architecture.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/` are the authority, run
// by the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the records, so a rule reads those and the payload. What each
// of a proposal's actions and each of a message's links names reads
// several records: those guards are SQL's alone.

// What `document_motion.adopts` judges: the motion the payload cites, its
// action asking to adopt the document the payload names, and the version
// the payload names of it, every field null where there is none.
export interface Judged {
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
    refuse: { reason: 'no such motion', fix: 'Cite a motion the coop holds.' },
  }),
  rule<Judged>({
    on: adopt,
    when: (s) => s.asking.exists(),
    refuse: { reason: 'the cited motion does not adopt the document', fix: 'Cite the motion that asks to adopt it.' },
  }),
  rule<Judged>({
    on: adopt,
    when: (s) => s.version.exists(),
    refuse: { reason: 'the document has no such version', fix: 'Name a version of the document.' },
  }),
  rule<Judged>({
    on: adopt,
    when: (s) => s.hash.eq(s.asked),
    refuse: { reason: 'the version does not hash as the motion names it', fix: 'Adopt a version holding the content the members voted on.' },
  }),
]
