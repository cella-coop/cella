// The graft's write, which is the meeting feat's agenda item with the
// motion it tables, its reads, and its slice, which the shell mounts.
import { plural, type Slice } from '@cella/org-db'
import { forms } from '@cella/org-meeting/api'
import { addItem } from './writes.ts'
import { onMeeting, sittings } from '../drivers/pg/tabled.ts'
import { contract } from './contract.ts'

export { addItem } from './writes.ts'
export { onMeeting, sittings } from '../drivers/pg/tabled.ts'
export { against } from '../drivers/pg/replay.ts'

// The motions a meeting's agenda tables and tabling one, and on a
// motion's page the meetings it is tabled at.
export const slice: Slice = {
  name: 'meeting-motion',
  queries: contract,
  extends: {
    meetings: {
      item: async (db, meeting) => (await onMeeting(db, [meeting]))[0],
      actions: {
        table: plural('meeting:item:add', (form, id) => ({ ...forms.add(form, id ?? ''), motion: form.get('motion') }), addItem),
      },
    },
    motions: {
      item: async (db, motion) => (await sittings(db, [motion]))[0],
    },
  },
}
