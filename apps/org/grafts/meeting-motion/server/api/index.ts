// The graft's write, which is the meeting feat's agenda item with the
// motion it tables, its reads, and its slice, which the shell mounts.
import { action, type Slice } from '@cella/org-db'
import { forms } from '@cella/org-meeting/api'
import { table } from './writes.ts'
import { onMeeting, sittings } from '../drivers/pg/tabled.ts'
import { contract } from './contract.ts'

export { table } from './writes.ts'
export { onMeeting, sittings } from '../drivers/pg/tabled.ts'
export { against } from '../drivers/pg/replay.ts'

// The motions a meeting's agenda tables and tabling one, and on a
// motion's page the meetings it is tabled at.
export const slice: Slice = {
  name: 'meeting-motion',
  queries: contract,
  extends: {
    meetings: {
      item: (db, meeting) => onMeeting(db, meeting),
      actions: {
        table: action('meeting:item:add', (form, id) => ({ ...forms.add(form, id ?? ''), motion: form.get('motion') }), table),
      },
    },
    motions: {
      item: (db, motion) => sittings(db, motion),
    },
  },
}
