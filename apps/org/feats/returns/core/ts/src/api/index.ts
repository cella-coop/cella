// The feat's public writes, POST /api/returns/<op> once the server
// exists, the write spec a graft composes, its reads, and its slice, which
// the shell mounts.
import { action, today, type Slice } from '@cella/org-db'
import { approve, draft } from '../handlers/index.ts'
import { distribution, distributions, years } from '../drivers/distribution.ts'
import { basis, bases } from '../drivers/terms.ts'
import { parts, statement, statements } from '../drivers/statement.ts'
import * as forms from './forms.ts'
import { contract } from './contract.ts'
import { bodyActionsDistribution, bodyMountDistribution, withBodyDistribution } from './body-distribution.ts'
import { bodyActionsTerms, bodyMountTerms, withBodyTerms } from './body-terms.ts'

export { adopt, approve, distributing, draft } from '../handlers/index.ts'
export { distribution, distributions } from '../drivers/distribution.ts'
export { basis, bases } from '../drivers/terms.ts'
export { statement, statements } from '../drivers/statement.ts'
export { saveBodyDistribution } from '../handlers/body-distribution.ts'
export { saveBodyTerms } from '../handlers/body-terms.ts'

// Each year's distribution and its split, the statutes' terms for the
// work share and each worker's statement; drafting a split, which finance
// prepares, and approving it, which cites the assembly's motion. Terms
// are copied from the rule a motion adopts, by `adopt`, which
// motion-returns carries. Distributing a split posts it, so its
// write is returns-transaction's.
export const slice: Slice = {
  name: 'returns',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['returns:distribution:approve', 'returns:distribution:distribute', 'returns:part:employ', 'returns:terms:adopt'],
  queries: contract,
  collections: {
    distributions: {
      list: years,
      item: withBodyDistribution(distribution),
      index: async (db) => (await distributions(db)).map((d) => ({ id: d.id, title: `${d.year} distribution`, sub: d.distributed ? 'distributed' : d.approved ? 'approved' : 'draft' })),
      // The year a new draft is for unless finance says otherwise: the last.
      about: async (db) => ({ year: Number((await today(db)).slice(0, 4)) - 1 }),
      body: bodyMountDistribution,
      actions: {
        ...bodyActionsDistribution,
        draft: action('returns:distribution:draft', (form) => forms.draft(form), draft),
        approve: action('returns:distribution:approve', (form, id) => ({ distribution: id ?? '', motion: form.get('motion') }), approve),
      },
    },
    bases: {
      list: bases,
      item: withBodyTerms(basis),
      body: bodyMountTerms,
      actions: {
        ...bodyActionsTerms,
      },
    },
    // `statements` has no body: `returns.statement` is a view grouping
    // `returns.part`'s rows, kept by the distribution's approval
    // (`returns.part_fixed`), with no row of its own a column could be
    // added to.
    statements: {
      list: parts,
      item: statement,
      index: async (db) => (await statements(db)).map((s) => ({ id: s.id, title: `${s.year} statement`, sub: s.worker })),
    },
  },
}
