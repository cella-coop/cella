// Replay equality after every scenario (architecture.md, "Replay
// equality"): `cella test e2e` runs this once it has folded a scenario's
// log, `node replayed.ts <db> <fold>`, and fails the scenario where
// expense's, bill's or membership's state, evolved from the log by its
// model, differs from the fold, row for row, naming each difference.
import { evolved } from './fold.ts'

const [db, into] = process.argv.slice(2)
if (!db || !into) {
  console.error('replayed: name the scenario\'s database and its fold')
  process.exit(2)
}
const { expenses, bills, memberships, differ } = await evolved(db, into)
if (differ.length > 0) {
  console.error(`the state evolved from ${db}'s log differs from its fold ${into}:\n${differ.join('\n')}`)
  process.exit(1)
}
console.log(`replayed ${expenses} expenses, ${bills} bills and ${memberships} memberships of ${db}'s log, equal to its fold row for row`)
