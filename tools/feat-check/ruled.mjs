// Every guard comes from a rule, but those listed sqlOnly: a slice that
// registers one holds a conformance test, and that test holds its
// guards' words (tools/guards.mjs).

import { marked, unruled } from '../guards.mjs'

export default function ruled({ repo }) {
  const guarded = unruled(repo)
  return { errors: guarded.errors, tally: { ruled: guarded.ruled.length, gaps: guarded.ruled.reduce((n, s) => n + marked(repo, s.dir).length, 0) } }
}
