// The graft's writes, POST /api/meeting-membership/<op> once the server
// exists, its reads, and its slice, which the shell mounts.
import { plural, type Form, type FormFields, type Slice } from '@cella/org-db'
import { markAttendance, recordAttendance } from './writes.ts'
import { attended, marks, present } from '../drivers/pg/attendance.ts'
import { statuses, type Attend, type Status } from '../../shared/models/attendance.ts'
import { contract } from './contract.ts'

export { markAttendance, recordAttendance } from './writes.ts'
export { attended, marks, present } from '../drivers/pg/attendance.ts'
export { against } from '../drivers/pg/replay.ts'

const attend = (form: Form, meeting: string, member: string): Attend => ({ meeting, member, status: form.get('status') as Status })

// What marking attendance reads: the status, and for the minutes' keeper
// recording another's, the member.
const marked = { status: { kind: 'text', required: true, values: statuses } } as const satisfies FormFields
const recorded = { ...marked, member: { kind: 'text', required: true } } as const satisfies FormFields

// How many came to each meeting and who was marked, a member marking
// their own attendance and the minutes' keeper recording anyone's; on a
// member's page, the meetings they were marked at.
export const slice: Slice = {
  name: 'meeting-membership',
  queries: contract,
  extends: {
    meetings: {
      list: present,
      item: async (db, meeting) => (await marks(db, [meeting]))[0],
      actions: {
        attend: plural('meeting-membership:attendance:mark', (form, id, deps) => attend(form, id ?? '', deps.actor), markAttendance, marked),
        record: plural('meeting-membership:attendance:record', (form, id) => attend(form, id ?? '', form.get('member')), recordAttendance, recorded),
      },
    },
    people: {
      item: async (db, member) => (await attended(db, [member]))[0],
    },
  },
}
export * as circles from './circles.ts'
