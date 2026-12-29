import { refusal, type Db } from '@cella/org-db'
import { decide, words, type Declared } from '@cella/org-models'
import { event, evolve, versions, type Commitment, type Event, type Evolved, type MotionRow } from '../../shared/models/evolve.ts'
import { known } from '../../shared/models/rules.ts'
import type { By, Motions, Open } from '../ports/index.ts'

// Each of motion's handlers is a load, a decide, an evolve and an append
// (architecture/code.md, "Handlers"), a handler naming a motion loading it as
// its reader, before its transaction; the guards and the triggers still
// judge the write as the notary settles it, the authority, and judge
// alone what reads several records or authority.

// A personal value as the notary commits to it as it settles; evolve
// reads only that it is there.
export const pending: Commitment = { $commit: '' }

// The command read as the domain event its entry will be, by the actor
// on the verdict date.
export const happened = (op: string, payload: Record<string, unknown>, by: By): Event =>
  event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions }) as Event

// The state evolve leaves of the event on what was loaded, its refusal a
// write's, in evolve's words.
export const evolved = (s: Evolved, e: Event): Evolved => {
  try {
    return evolve(s, e)
  } catch (err) {
    throw refusal((err as Error).message.replace(/^motion: entry 0 /, ''))
  }
}

// Judges what evolve left by one guard's rules, so a write they refuse is
// refused before anything is written, in the rule's words.
export const decided = (rules: readonly Declared[], op: string, state: Parameters<typeof decide>[2]): void => {
  const refused = decide(rules, op, state)
  if (refused) {
    throw refusing(refused, state)
  }
}

// A refusal in a rule's words, its reason and its fix, each `{field}`
// the value `state` holds, as its guard says them.
export const refusing = (rule: Declared, state: Parameters<typeof words>[1]): Error => {
  const { reason, fix } = words(rule, state)
  return refusal(reason, fix)
}

// The motion a command names, open, as the load found it: none or one
// closed refused in the words of the trigger that would refuse it.
export const opened = (s: Evolved, motion: string): MotionRow => {
  const m = s.motions.get(motion)
  if (!m) {
    throw refusing(known, { which: motion })
  }
  if (m.closed !== null) {
    throw refusal(`${motion} is closed`)
  }
  return m
}

// An append over a motion another write closed since it was loaded.
export const moved = (motion: string): Error => refusal(`${motion} moved on since it was read`)

// A motion as its reader loads it, before the write's transaction, with
// the message `reply` names on it: one not there, or one they cannot
// read, refused in the same words, so a refusal never tells that a motion
// exists.
export const loading = (motion: string, open: Open, reply?: number | null) => async (db: Db): Promise<Evolved> => {
  const s = await open(db).load(motion, reply)
  if (!s) {
    throw refusing(known, { which: motion })
  }
  return s
}

// What a write decides on: the motion as it was loaded, with the coop's
// procedures, the write's receipt and who writes when, read inside its
// transaction.
export const reading = async (motions: Motions, s: Evolved): Promise<{ state: Evolved; receipt: number; by: By }> => {
  const { procedures, receipt, by } = await motions.reading()
  return { state: { ...s, procedures }, receipt, by }
}
