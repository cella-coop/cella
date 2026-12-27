import { refusal, type Db } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import { empty, event, evolve, versions, type Charted, type Evolved, type Kept } from '../../shared/models/evolve.ts'
import { kept, rules, type Perioded } from '../../shared/models/rules.ts'
import type { Bodied, By, Open } from '../ports/index.ts'

// What account's handlers share as each loads, decides, evolves and
// appends (architecture/code.md, "Handlers"): the command read as the domain
// event its entry will be, the state the load read as evolve holds it,
// and the decide by account's rules over the state evolve leaves. The
// guards still judge the write as the notary settles it, the authority.

// The state evolve starts from: the accounts and periods the load read,
// and no terms but those named.
export const loaded = (parts: { accounts?: Charted[]; periods?: Kept[] }): Evolved => ({
  ...empty(),
  accounts: new Map((parts.accounts ?? []).map((a) => [a.code, a])),
  periods: new Map((parts.periods ?? []).map((p) => [p.month, p])),
})

// The state after the command, read as the event its entry will be, by
// the actor on the verdict date; the state as it was where the command
// is no event of account's.
export const evolved = (s: Evolved, op: string, payload: Record<string, unknown>, by: By): Evolved => {
  const e = event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions })
  return e ? evolve(s, e) : s
}

// Judges by account's rules what they read of the state evolve left, so
// a write they refuse is refused before anything is written, in the
// rule's words, filled with the values read, as its guard says them.
export const judged = <S extends object>(op: string, state: S): void => {
  const refused = decide(rules, op, state)
  if (refused) {
    const { reason, fix } = words(refused, state)
    throw refusal(reason, fix)
  }
}

// A month the books do not hold, refused before its payload is built in
// the words `account.closes` and `account.opens` say of it.
export const unheld = (month: string): Error => {
  const { reason, fix } = words(kept, { named: month })
  return refusal(reason, fix)
}

const months = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return y * 12 + m - 1
}

// The first day of the month after `month`, as `account.period_end`
// reads it.
const end = (month: string) => {
  const n = months(month) + 1
  return day(`${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}-01`)
}

// What a period's guards read of a month as evolve left the books, every
// field of it null where they hold no such month.
export const perioded = (s: Evolved, month: string, by: By): Perioded => {
  const p = s.periods.get(month)
  const all = [...s.periods.keys()].sort()
  return {
    named: month,
    month: p ? p.month : null,
    closed: p?.closed ? day(p.closed) : null,
    end: p ? end(p.month) : null,
    earlier: all.filter((m) => m < month && s.periods.get(m)!.closed === null).length,
    held: all.length,
    spanned: all.length === 0 ? 0 : months(all[all.length - 1]) - months(all[0]) + 1,
    today: day(by.today),
  }
}

// A record of the books as its reader loads it, before the write's
// transaction: none, or one they cannot read, refused by `refused`, the
// same for both, so a refusal never tells that a record exists.
export const there = (record: Bodied, key: string, open: Open, refused: () => Error) => async (db: Db): Promise<void> => {
  if ((await open(db).circle(record, key)) === null) {
    throw refused()
  }
}
