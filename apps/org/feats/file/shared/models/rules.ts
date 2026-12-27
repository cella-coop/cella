import { rule, type Day } from '@cella/org-models'
import type { Class } from './file.ts'

// File's rules, declared once as data (architecture/record-changes.md, "Rules, enforced
// twice"). Its guard in `server/drivers/pg/001-file.sql` is the authority, run by
// the notary; its pg driver lists it and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the file, so a rule reads that, what the write says it stored,
// and who wrote it when. Each rule refuses in the words its guard says,
// its reason and its fix, a `{field}` in them the value read, and never
// names the person a file concerns (architecture/record-changes.md, "Conformance").

// What `file.uploads` judges, as `file.stored` does for each graft that
// attaches a file: the file the payload names, every field of it null
// where there is none, and the class and subject the write names.
export interface Storing {
  // The file the payload names, by the id it names.
  named: string | null
  id: string | null
  uploader: string | null
  uploaded: Day | null
  class: Class | null
  subject: string | null
  // Its bytes, as hex, where it holds them.
  bytes: string | null
  namedClass: Class | null
  namedSubject: string | null
  actor: string | null
  today: Day
}

const upload = 'file:file:upload'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Storing>({
    on: upload,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no file {named}', fix: 'Name the file the write uploaded.' },
  }),
  rule<Storing>({
    on: upload,
    when: (s) => s.uploader.eq(s.actor).and(s.uploaded.eq(s.today)),
    refuse: { reason: '{id} was not uploaded by this write', fix: 'Upload it as yourself.' },
  }),
  rule<Storing>({
    on: upload,
    when: (s) => s.class.eq(s.namedClass),
    refuse: { reason: '{id} is of class {class}, not {namedClass}', fix: 'Upload a file of the coop\'s own.' },
  }),
  rule<Storing>({
    on: upload,
    when: (s) => s.subject.eq(s.namedSubject),
    refuse: { reason: '{id} concerns another person than the write names', fix: 'Upload a file that concerns no one.' },
  }),
  rule<Storing>({
    on: upload,
    when: (s) => s.bytes.exists(),
    refuse: { reason: '{id} holds nothing', fix: 'Upload its bytes.' },
  }),
]
