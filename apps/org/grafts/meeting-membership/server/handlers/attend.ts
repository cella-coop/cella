import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { decide, words, type Declared } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { statuses, type Attend } from '../../shared/models/attendance.ts'
import { attendee, event, evolve, versions } from '../../shared/models/evolve.ts'
import { known, rules } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

type Command = keyof typeof actions

// A refusal in a rule's words, its reason and its fix, each `{field}`
// the value `state` holds, as its guard says them.
const refusing = (rule: Declared, state: Parameters<typeof words>[1]): Error => {
  const { reason, fix } = words(rule, state)
  return refusal(reason, fix)
}

// The meeting as its reader loads it, before the write's transaction: one
// not there, or one they cannot read, refused in the same words as the
// graft's trigger refuses one not there, so a refusal never tells that a
// meeting exists.
const loading = (meeting: string, open: Open) => async (db: Db): Promise<void> => {
  if (!(await open(db).reads(meeting))) {
    throw refusing(known, { named: meeting })
  }
}

// Marks a member present, excused or absent, the last mark winning, on
// the verdict date, as the actor: the meeting loaded as the actor reads
// it, before the write's transaction, one they cannot read refused as
// one not there; then the meeting and the member's mark at it loaded, a meeting not there, or no longer scheduled, refused in the
// words of the graft's trigger before anything is written; the command
// read as its domain event, `marked`, by the actor on the verdict date,
// and evolved on the mark loaded; judged by meeting-membership's rules
// over the mark evolve leaves, in the rule's words, so `record` names a
// meeting; and appended. The guard `meeting_membership.records`, core's
// guard on the power, which holds `mark` to the actor's own as the op
// registers whose record it concerns, and the trigger, which alone reads
// whether the member is active, judge it again as the notary settles
// it, the authority. The payload names the
// meeting's circle, which the guard reads the keep-minutes mandate's
// scope against. A call marks each item alone, every status checked
// before it is signed, each item loading the mark the items before it
// left.
function marking<O extends Command>(op: O) {
  const one = (input: Attend, open: Open): Write<Attend & { circle?: string }> => ({
    op,
    request: input,
    load: loading(input.meeting, open),
    state: async (tx) => {
      const port = open(tx)
      const { meeting: m, mark: was, by } = await port.load(input.meeting, input.member)
      if (!m) {
        throw refusing(known, { named: input.meeting })
      }
      if (m.status !== 'scheduled') {
        throw refusal(`${m.id} was ${m.status} on ${m.settled}: who came is fixed`)
      }
      const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { ...input }, v: versions })!
      const next = evolve(new Map(was ? [[attendee(was), was]] : []), e).get(attendee(input))!
      const state = { member: next.member, named: input.meeting, meeting: m.id, circle: m.circle, day: null, actor: by.actor }
      const refused = decide(rules, op, state)
      if (refused) {
        throw refusing(refused, state)
      }
      await port.append(next)
      return { ...input, circle: m.circle }
    },
    payload: (v) => ({ ...v }),
  })
  return (items: readonly Attend[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Attend & { circle?: string }>> => {
    for (const input of items) {
      if (!statuses.includes(input.status)) {
        throw new Error(`“${input.status}” is none of ${statuses.join(', ')}`)
      }
    }
    return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => one(i, open)))
  }
}

export const mark = marking('meeting-membership:attendance:mark')
export const record = marking('meeting-membership:attendance:record')
