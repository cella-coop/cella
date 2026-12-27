import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { event, evolve, versions, type Evolved } from '../../shared/models/evolve.ts'
import { rules, type Judged } from '../../shared/models/rules.ts'
import type { Recorded, Recording } from '../../shared/models/run.ts'
import type { Open } from '../ports/index.ts'

const op = 'import:run:record' satisfies keyof typeof actions

// A record is a load, a decide, an evolve and an append (architecture/code.md,
// "Handlers"); the guard still judges the write as the notary settles it,
// the authority.

// What import's rules judge of a run as evolve leaves it: the payload
// names the run as it came out, recorded by the actor on the verdict
// date.
const judged = (r: Evolved, actor: string, today: string): Judged => ({
  named: r.id,
  id: r.id,
  actor: r.actor,
  day: day(r.day),
  kind: r.kind,
  dry: r.dry,
  settled: r.settled,
  refused: r.refused,
  namedKind: r.kind,
  namedDry: r.dry,
  namedSettled: r.settled,
  namedRefused: r.refused,
  writer: actor,
  today: day(today),
})

// One run's record: what an import, or a dry run of one, came to, as the importer
// on the verdict date: a line settled or pending counts as settled, and
// any other as refused. Load: its number reserved and its circle the
// root's. Decide: the record read as the event its entry will be, the run
// evolved from none and judged by import's rules, so a write they refuse
// is refused before the run is written, in the rule's words, its reason
// and its fix with the values it read. Append: the run inserted. It
// reaches the database only through the Runs port, which `open` opens on
// the write's transaction; the api hands it the pg driver. The payload
// names the run's circle, as its insert wrote it, which the guards read.
const recording = (input: Recording, actor: string, open: Open): Write<Recorded> => {
  const settled = input.lines.filter((l) => l.state === 'settled' || l.state === 'pending').length
  const refused = input.lines.length - settled
  return {
    op,
    request: { kind: input.kind, name: input.name, dry: input.dry, lines: input.lines.length },
    state: async (tx) => {
      const port = open(tx)
      const { run, circle, today } = await port.claim()
      const recorded: Recorded = { run, kind: input.kind, dry: input.dry, settled, refused, circle }
      const e = event({ n: 0, op, actor, date: today, payload: { ...recorded, name: input.name, lines: input.lines }, v: versions })!
      const next = evolve(null, e)
      const state = judged(next, actor, today)
      const no = decide(rules, op, state)
      if (no) {
        const { reason, fix } = words(no, state)
        throw refusal(reason, fix)
      }
      if (!(await port.append(next, circle))) {
        throw refusal(`${run} was not recorded`)
      }
      return recorded
    },
    // The file's name and each line, which name records by id, address or
    // title and never a person's name, so its entry folds to the run.
    payload: (v) => ({ ...v, name: input.name, lines: input.lines }),
  }
}

// Records runs, a call of records, each its own.
export async function recordRun(items: readonly Recording[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Recorded>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => recording(i, deps.actor, open)))
}
