// Every package sits on the tree, and depends only on what the tree lets
// it: the table at the head of tools/feat-check.mjs. A dependency no
// package of the workspace holds is refused first.

import { basename, dirname, join } from 'node:path'
import { roots } from '../layers.mjs'

export default function depends(t) {
  const { unresolved, dirs, edges, sites, shared, site, wears, place, misplaced, stray, allowed, feat, required, coreFeat, describe } = t
  const errors = [...unresolved]
  const fail = (msg) => errors.push(msg)
  for (const dir of dirs) {
    if (misplaced(dir)) {
      fail(`${dir}: a slice's folders are its layers; its package sits at ${misplaced(dir)}, its code in ${roots.join('/, ')}/, its _tests/ beside them and its SQL in its pg driver, server/drivers/pg/ (architecture/package.md, "Laid out")`)
    } else if (stray(dir)) {
      fail(`${dir}: a core library sits in core/libs/; move it to ${join(dirname(dirname(dir)), 'libs', basename(dirname(dir)), basename(dir))}`)
    } else if (!place(dir)) {
      fail(`${dir}: not on the tree; a package sits in a node's core/, core/libs/<lib>/, core/feats/<feat>/, core/grafts/<graft>/, core/notary/, core/registry/ or core/shells/<shell>, a graft, a plugin or a node's root`)
    }
  }
  for (const [a, b] of edges) {
    if (sites.includes(b)) {
      fail(`${a}: depends on ${b}; no package depends on ${site(b)}`)
      continue
    }
    if (sites.includes(a)) {
      if (!shared.includes(b)) {
        fail(`${a}: depends on ${b}; ${site(a)} depends on no package of the repository but one outside the tree`)
      } else if (b === 'packages/diagrams' && !wears(a).includes(b)) {
        fail(`${a}: depends on ${b}; only the site depends on the diagrams, and ${site(a)} on the brand alone`)
      } else if (!wears(a).includes(b)) {
        fail(`${a}: depends on ${b}; ${site(a)} depends on ${a === 'apps/site' ? 'the brand and the diagrams' : 'the brand'} alone among the packages outside the tree`)
      }
      continue
    }
    if (shared.includes(a)) {
      if (a !== 'packages/diagrams' || b !== 'packages/brand') {
        fail(`${a}: depends on ${b}; a package outside the tree depends on no package of the repository except diagrams on brand`)
      }
      continue
    }
    if (b === 'packages/diagrams') {
      fail(`${a}: depends on ${b}; only the site depends on the diagrams`)
      continue
    }
    if (shared.includes(b)) {
      continue
    }
    const from = place(a)
    const to = place(b)
    if (from && to && !allowed(from, to)) {
      if (feat(from) && to.node !== from.node && to.kind !== 'graft' && feat(to) && required(from.node).includes(basename(to.node))) {
        fail(`${a}: depends on ${b}, of the feat ${basename(to.node)} it requires; a requirement is checked at install, never an import (architecture/feat-flags.md, "Feat flags")`)
        continue
      }
      if (feat(from) && to.node !== from.node && to.kind !== 'graft' && feat(to)) {
        fail(`${a}: depends on ${b}, of the feat ${basename(to.node)}; a feat imports only core: a graft joins feats (architecture/dependencies.md, "What may depend on what")`)
        continue
      }
      from.kind === 'core' && to.kind === 'core' && to.node === from.node && (coreFeat(to) || to.graft)
        ? fail(`${a}: depends on ${b}, the core ${to.graft ? `graft ${to.graft}` : `feat ${to.lib}`}; ${from.graft ? `core graft ${from.graft} joins no ${to.lib}` : coreFeat(from) ? 'a core feat uses only core\'s libraries and the notary: a core graft joins core feats' : 'a core library imports no feat'} (architecture/feats.md, "Core grafts")`)
        : fail(`${describe(from, a)} may not depend on ${describe(to, b)}`)
    }
  }
  return errors
}
