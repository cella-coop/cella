// The graft's write, which is the meeting feat's beginning of the minutes
// with the document they are written in, its reads, and its slice, which
// the shell mounts.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { minute } from './writes.ts'
import { onDocument, onMeeting } from '../drivers/pg/minutes.ts'
import { contract } from './contract.ts'

export { minute } from './writes.ts'
export { onDocument, onMeeting, summaries } from '../drivers/pg/minutes.ts'
export { against } from '../drivers/pg/replay.ts'

// Beginning the minutes reads no field: its record is the meeting.
const recorded = {} as const satisfies FormFields

// A meeting's minutes and beginning them, which replaces the meeting
// feat's own; on a document's page, the meeting it minutes.
export const slice: Slice = {
  name: 'document-meeting',
  queries: contract,
  extends: {
    meetings: {
      item: async (db, meeting) => (await onMeeting(db, [meeting]))[0],
      actions: {
        minute: plural('meeting:meeting:minute', (_, id) => ({ meeting: id ?? '' }), minute, recorded),
      },
    },
    documents: {
      item: async (db, document) => (await onDocument(db, [document]))[0],
    },
  },
}
