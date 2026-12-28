// The feat check's rules, in the order it says their refusals, each a
// function of the tree's model (model.mjs) to what it refuses: an array,
// or `{ errors, tally }` where the summary counts what it held. `check`
// runs them over one model, in this process, as tools/feat-check.mjs and
// the tools' tests call it, the tree read once for the run (repo.mjs,
// `hold`), since no rule writes it.

import { hold } from '../repo.mjs'
import { model } from './model.mjs'
import depends from './depends.mjs'
import grafts from './grafts.mjs'
import apps from './apps.mjs'
import flags from './flags.mjs'
import laid from './laid.mjs'
import naming from './naming.mjs'
import money from './money.mjs'
import client from './client.mjs'
import exports from './exports.mjs'
import imports from './imports.mjs'
import peers from './peers.mjs'
import sockets from './sockets.mjs'
import commands from './commands.mjs'
import plugins from './plugins.mjs'
import boundaries from './boundaries.mjs'
import ruled from './ruled.mjs'
import compiled from './compiled.mjs'
import manifests from './manifests.mjs'

export const rules = { depends, grafts, apps, flags, laid, naming, money, client, exports, imports, peers, sockets, commands, plugins, boundaries, ruled, compiled, manifests }

// Every rule's refusals over the tree at `repo`, in order, and the summary
// of what was held; `sql` false passes over the SQL and the compiler.
export const check = (repo, { sql = true } = {}) => hold(repo, () => run(repo, sql))

async function run(repo, sql) {
  const t = model(repo, { sql })
  const errors = []
  const tally = {}
  for (const rule of Object.values(rules)) {
    const out = await rule(t)
    errors.push(...(Array.isArray(out) ? out : out.errors))
    Object.assign(tally, Array.isArray(out) ? {} : out.tally)
  }
  const folded = sql ? `, all ${tally.actions} actions fold, all ${tally.statuses} statuses match their CHECK` : ''
  const said = `${t.dirs.length} packages, ${t.edges.length} edges, ${t.nodes.length} nodes, all on the tree, ${t.shared.length + t.sites.length} outside it${folded}, ${tally.ruled} slices' guards from rules with ${tally.gaps} gaps listed (node tools/guards.mjs)${sql ? `, ${tally.called} slices' calls plural (tools/calls.mjs), ${tally.formed} slices' forms declared (tools/forms.mjs), ${tally.events} domain events versioned` : ''}`
  return { errors, said }
}
