// Grafts: named by the feats they join, two or more in alphabetical order,
// at the lowest node that holds them all, declared by the feat that
// extends, and never only a link from a record to a file. Plugins: named
// by their owner and their host, two feats below the node, at the lowest
// node that holds both, and never where a graft holds the same tie.

import { basename, join } from 'node:path'
import { linksOnly, opsOf } from '../linking.mjs'
import { isFile } from '../repo.mjs'

export default function grafts(t) {
  const { repo, text, nodes, childrenOf, slicesIn, named, ancestors, coreFeats, sqlIn, below, grafted } = t
  const errors = []
  const fail = (msg) => errors.push(msg)
  for (const node of nodes) {
    const kids = childrenOf(node)
    const gdir = join(node, 'grafts')
    const present = slicesIn(gdir)
    for (const g of present) {
      const parts = g.split('-')
      if (parts.length < 2 || parts.join('-') !== [...new Set(parts)].sort().join('-')) {
        fail(`${node}/grafts/${g}: a graft is named by two or more distinct feats, in alphabetical order`)
      }
      const joined = parts.map((part) => named(node, part))
      // A core feat, the circles or the people, is every slice's to read:
      // no graft joins one.
      const cores = new Set([node, ...ancestors(node)].flatMap((n) => coreFeats(n)))
      parts.filter((part, i) => !joined[i] && cores.has(part)).forEach((part) => fail(`${node}/grafts/${g}: joins ${part}, a core feat, which every feat and graft reads already; no graft joins core (architecture/feats.md, "People are core")`))
      parts.filter((part, i) => !joined[i] && !cores.has(part)).forEach((part) => fail(`${node}/grafts/${g}: joins ${part}, which is not a feat below ${node}`))
      // No graft only links a record to a file: a record's files are its
      // attachments, core blob's (tools/linking.mjs).
      const gpath = join(gdir, g)
      const actionsFile = join(gpath, 'shared', 'models', 'commands.ts')
      const linked = linksOnly({
        name: g,
        ops: isFile(repo, actionsFile) ? opsOf(text(actionsFile)) : [],
        sql: sqlIn(gpath),
      })
      if (linked) {
        fail(`${node}/grafts/${linked}`)
      }
      const found = joined.filter(Boolean)
      for (const a of found) {
        for (const b of found.filter((b) => b !== a && below(b, a))) {
          fail(`${node}/grafts/${g}: joins ${basename(a)} and ${basename(b)}, nested in it; a child inherits its parent's core`)
        }
      }
      const lowest = kids.find((k) => found.length === parts.length && found.every((f) => below(f, k)))
      if (lowest) {
        fail(`${node}/grafts/${g}: every feat it joins is below ${lowest}; a graft sits at the lowest node that holds them all`)
      }
      if (!found.some((f) => grafted(f).includes(g))) {
        fail(`${node}/grafts/${g}: no feat it joins declares it in its feat.toml`)
      }
    }
    // Plugins: no feat declares one.
    const pdir = join(node, 'plugins')
    for (const p of slicesIn(pdir)) {
      const parts = p.split('-')
      if (parts.length !== 2 || parts[0] === parts[1]) {
        fail(`${node}/plugins/${p}: a plugin is named by its owner and its host, two feats, <owner>-<host>`)
        continue
      }
      const tied = parts.map((part) => named(node, part))
      parts.filter((part, i) => !tied[i]).forEach((part) => fail(`${node}/plugins/${p}: ties ${part}, which is not a feat below ${node}`))
      if (tied.every(Boolean)) {
        const [a, b] = tied
        if (below(a, b) || below(b, a)) {
          fail(`${node}/plugins/${p}: ties ${basename(a)} and ${basename(b)}, nested in it; a child inherits its parent's core`)
        }
        const lowest = kids.find((k) => below(a, k) && below(b, k))
        if (lowest) {
          fail(`${node}/plugins/${p}: both feats it ties are below ${lowest}; a plugin sits at the lowest node that holds them, as a graft does`)
        }
      }
      if (present.includes(p)) {
        fail(`${node}/plugins/${p}: the graft ${p} holds this tie; where a plugin would share a graft's name, the graft holds it (architecture/grafts.md, "Graft or plugin")`)
      }
    }
    for (const kid of kids) {
      for (const g of grafted(kid).filter((g) => !g.split('-').includes(basename(kid)))) {
        fail(`${kid}: declares ${g}, which does not join it; the feat that extends declares a graft`)
      }
    }
  }
  return errors
}
