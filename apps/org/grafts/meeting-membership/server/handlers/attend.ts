import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps } from '@cella/org-db'
import { decide } from '@cella/org-models'
import type { actions } from '../../shared/models/actions.ts'
import { statuses, type Attend } from '../../shared/models/attendance.ts'
import { attendee, event, evolve, versions } from '../../shared/models/evolve.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions

// Marks a member present, excused or absent, the last mark winning, on
// the verdict date, as the actor: the meeting and the member's mark at it
// loaded, a meeting not there, or no longer scheduled, refused in the
// words of the graft's trigger before anything is written; the command
// read as its domain event, `marked`, by the actor on the verdict date,
// and evolved on the mark loaded; judged by meeting-membership's rules
// over the mark evolve leaves, in the rule's words, so `mark` is a
// member's own and `record` names a meeting; and appended. The guards,
// `meeting_membership.marks` and `meeting_membership.records`, and the
// trigger, which alone reads whether the member is active, judge it
// again as the notary settles it, the authority. The payload names the
// meeting's circle, which the guard reads the keep-minutes mandate's
// scope against.
function marking<O extends Action>(op: O) {
  return (input: Attend, deps: Deps, open: Open): Promise<Outcome<(typeof actions)[O], Attend & { circle?: string }>> => {
    if (!statuses.includes(input.status)) {
      throw new Error(`“${input.status}” is none of ${statuses.join(', ')}`)
    }
    return write(deps, {
      op,
      request: input,
      state: async (tx) => {
        const port = open(tx)
        const { meeting: m, mark: was, by } = await port.load(input.meeting, input.member)
        if (!m) {
          throw refusal(`no meeting ${input.meeting}`)
        }
        if (m.status !== 'scheduled') {
          throw refusal(`${m.id} was ${m.status} on ${m.settled}: who came is fixed`)
        }
        const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { ...input }, v: versions })!
        const next = evolve(new Map(was ? [[attendee(was), was]] : []), e).get(attendee(input))!
        const refused = decide(rules, op, { member: next.member, meeting: m.id, actor: by.actor })
        if (refused) {
          throw refusal(refused.refuse.reason, refused.refuse.fix)
        }
        await port.append(next)
        return { ...input, circle: m.circle }
      },
      payload: (v) => ({ ...v }),
    })
  }
}

export const mark = marking('meeting-membership:attendance:mark')
export const record = marking('meeting-membership:attendance:record')
