// The feat's public writes, POST /api/returns/<op> once the server
// exists, the write spec a graft composes, its reads, and its slice, which
// the shell mounts.
import { plural, today, type Slice } from '@cella/org-db'
import { approveDistribution, draftDistribution } from './writes.ts'
import { distribution, distributions, years } from '../drivers/pg/distribution.ts'
import { basis, bases } from '../drivers/pg/terms.ts'
import { parts, statement, statements } from '../drivers/pg/statement.ts'
import * as forms from './forms.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { bodyActionsDistribution, bodyMountDistribution, withBodyDistribution } from './body-distribution.ts'
import { bodyActionsTerms, bodyMountTerms, withBodyTerms } from './body-terms.ts'

export { adoptTerms, approveDistribution, distributeDistribution, distributing, draftDistribution, saveBodyDistribution, saveBodyTerms } from './writes.ts'
export { against } from '../drivers/pg/replay.ts'
export { distribution, distributions } from '../drivers/pg/distribution.ts'
export { basis, bases } from '../drivers/pg/terms.ts'
export { statement, statements } from '../drivers/pg/statement.ts'

// Each year's distribution and its split, the statutes' terms for the
// work share and each worker's statement; drafting a split, which finance
// prepares, and approving it, which cites the assembly's motion. Terms
// are copied from the rule a motion adopts, by `adoptTerms`, which
// motion-returns carries. Distributing a split posts it, so its
// write is returns-transaction's.
export const slice: Slice = {
  name: 'returns',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['returns:distribution:approve', 'returns:distribution:distribute', 'returns:part:employ', 'returns:terms:adopt'],
  queries: { ...contract, ...queries },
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
        draft: plural('returns:distribution:draft', (form) => forms.draft(form), draftDistribution, forms.drafted),
        approve: plural('returns:distribution:approve', (form, id) => ({ distribution: id ?? '', motion: form.get('motion') }), approveDistribution, forms.approved),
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
