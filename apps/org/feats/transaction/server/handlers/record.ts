import { personal, plus, refusal, type Db } from '@cella/org-db'
import { decide, words } from '@cella/org-models'
import type { actions } from '../../shared/models/commands.ts'
import { evolve, following, type Event, type Evolved, type Journal } from '../../shared/models/evolve.ts'
import type { Role } from '../../shared/models/jurisdiction.ts'
import { rules } from '../../shared/models/rules.ts'
import type { Entry, Posted } from '../../shared/models/transaction.ts'
import type { OpenEntries } from '../ports/index.ts'

type Command = keyof typeof actions

// A posting is a load, a decide, an evolve and an append (architecture/code.md,
// "Handlers"); the journal's triggers, the guards and the account-
// transaction graft's checks still judge the write as the notary settles
// it, the authority.

// What the journal's triggers refuse, in their own words, before evolve,
// whose words are its own: a currency other than the base, lines with no
// amount and lines that do not balance, over two or more, every figure
// counted, a person's among them.
const triggered = (id: string, entry: Entry, base: string): void => {
  const currency = entry.currency ?? base
  if (currency !== base) {
    throw refusal(`an entry in ${currency} is refused: the journal is kept in the coop's base, ${base}, until foreign exchange is built: record it in ${base}`)
  }
  const withheld = entry.lines.filter((l) => l.cents === null || l.cents === undefined).length
  if (withheld > 0) {
    throw refusal(`${id} posts ${withheld} lines with no amount: only a fold leaves a person's line without its figure`)
  }
  const sum = (side: string) => entry.lines.reduce((t, l) => t + (l.side === side ? l.cents : 0), 0)
  if (entry.lines.length < 2 || sum('debit') !== sum('credit')) {
    throw refusal(`${id} does not balance: ${entry.lines.length} lines debit ${sum('debit')} and credit ${sum('credit')} cents`)
  }
}

// The entry as the domain event its write's entry in the log will be:
// posted under the journal's next id, a person's figure as the commitment
// the notary makes as it settles, which evolve reads only as there.
const happened = (id: string, entry: Entry, corrects: string | null, base: string): Event => ({
  type: 'posted',
  n: 0,
  entry: id,
  posting: {
    date: entry.date,
    label: entry.label,
    currency: entry.currency ?? base,
    lines: entry.lines.map((l) => (l.person ? { ...l, cents: { $commit: '' } } : { ...l })),
  },
  corrects,
})

// The entry evolve makes of the event on the journal loaded, its refusal
// a write's, in evolve's words.
const evolved = (journal: Journal, id: string, e: Event, base: string): Evolved => {
  try {
    return evolve(journal, e, base).entries.get(id) as Evolved
  } catch (err) {
    throw refusal((err as Error).message.replace(/^transaction: /, ''))
  }
}

// Judges what evolve left by transaction's rules, a payment's and a
// correction's; a graft's posting, under its own op, none of them. A
// write they refuse is refused in the rule's words, its reason and its
// fix with the values it read.
const decided = (op: Command | undefined, next: Evolved, entry: Entry, named: string | null): void => {
  if (!op) {
    return
  }
  const amount = plus(...entry.lines.filter((l) => l.side === 'debit').map((l) => l.cents))
  const state = { entry: next.id, id: next.id, amount, corrects: next.corrects, named }
  const refused = decide(rules, op, state)
  if (refused) {
    const { reason, fix } = words(refused, state)
    throw refusal(reason, fix)
  }
}

// An append over a journal another posting moved since its load, refused
// as Postgres refuses a serialization failure, so `write` rolls the write
// back and runs it again, whole, on the moved journal.
const moved = (id: string): Error =>
  Object.assign(new Error(`the journal moved on since it was read: ${id} is no longer its next entry`), { code: '40001' })

// An entry as its reader loads it, before the write's transaction: one
// not there, or one they cannot read, refused in the same words, so a
// refusal never tells that an entry exists.
export const loading = (entry: string, open: OpenEntries) => async (db: Db): Promise<Evolved> => {
  const e = await open(db).load(entry)
  if (!e) {
    throw refusal(`no entry ${entry}`)
  }
  return e
}

// Posts an entry and its lines inside a write's transaction: the journal's
// head read, the entry evolved on it under the journal's next id, with the
// entry it corrects, if any, as its reader loaded it, judged, and appended
// only where the journal's counter is still as read, its version. Whether
// its accounts and period take it is the account-transaction graft's. The
// writes that post, this feat's own and the grafts', share it, a graft's
// through transaction's published write; `op` names this feat's own, whose
// rules judge it. Its currency is the one the entry names, the coop's base
// where it names none, which it returns. It reaches the database only
// through the Entries port, opened on the write's transaction.
export async function record(tx: Db, entry: Entry, corrected: Evolved | undefined, open: OpenEntries, op?: Command): Promise<Posted> {
  const entries = open(tx)
  const { last, base } = await entries.head()
  const journal: Journal = { entries: new Map(corrected ? [[corrected.id, corrected]] : []), last, commitments: [] }
  const corrects = corrected?.id ?? null
  const id = following(journal.last)
  triggered(id, entry, base)
  const next = evolved(journal, id, happened(id, entry, corrects, base), base)
  decided(op, next, entry, corrects)
  const appended = await entries.append(next, journal.last, entry.lines.map((l) => l.cents))
  if (!appended) {
    throw moved(id)
  }
  return { entry: next.id, receipt: Number(appended.receipt), currency: next.currency }
}

// What the log keeps of an entry so its fold posts it again
// (`transaction.fold_record`): its date, its label, its currency and its
// lines, as the journal shows them, but a person's line, whose amount it commits to
// beside the person, so the vault keeps their figure and no entry shows
// it. A write that posts, this feat's or a graft's, carries it in its
// payload.
export const logged = (entry: Entry) => ({
  date: entry.date,
  label: entry.label,
  ...(entry.currency ? { currency: entry.currency } : {}),
  lines: entry.lines.map((l) => (l.person ? { ...l, cents: personal('transaction.line.amount', l.person, l.cents) } : { ...l })),
})

// What the log commits to for an entry this feat posts: the entry as
// `logged` keeps it, and `amount`, the sum of its debits, added exactly and
// refused past what a number holds, which is what a
// mandate's limit caps.
export const committed = (posted: Posted, entry: Entry) => ({
  entry: posted.entry,
  amount: plus(...entry.lines.filter((l) => l.side === 'debit').map((l) => l.cents)),
  ...logged({ ...entry, currency: posted.currency }),
})

// The codes the roles a posting names stand for in the jurisdiction's
// chart, read as `transaction.code` reads them, which refuses a role the
// data does not map (architecture/locales.md, "Account roles"), through the
// Entries port opened on the write's transaction or the reader's
// connection.
export async function codes<R extends Role>(db: Db, roles: readonly R[], open: OpenEntries): Promise<Record<R, string>> {
  const rows = await open(db).codes(roles)
  return Object.fromEntries(rows.map((r) => [r.role, r.code])) as Record<R, string>
}
