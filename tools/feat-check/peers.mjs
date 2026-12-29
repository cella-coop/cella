// Peer-agnostic: a feat's sockets and plugs name only core's types and its
// own. A `socket(feat, name)` in a feat's models is named for the feat, and
// a file of its models declaring one, or of its `./bindings`, where its
// plugs are, imports no package of the tree but its app's core and the
// feat's own: each import resolved by its name, through an alias or a `#`
// import, a dependency declared or not (architecture/plugins.md, "Plugins").

import { basename, join, relative } from 'node:path'
import { laidOut, layerOf } from '../layers.mjs'

export default function peers(t) {
  const { repo, text, onTree, byName, aliases, manifest, place, coreFeat, barrels, parentOf, ancestors, mapped, sources } = t
  const errors = []
  const fail = (msg) => errors.push(msg)
  const peer = (dir, pkg, spec) =>
    (spec.startsWith('#') ? mapped(pkg.imports, spec).filter((t) => !t.startsWith('.')) : [spec]).flatMap((s) => {
      const m = s.match(/^((?:@[^/]+\/)?[^/]+)(\/.*)?$/)
      const name = m && (aliases.get(dir).get(m[1]) ?? m[1])
      const to = name && byName.get(name)
      if (!to || to === dir || !onTree.includes(to)) {
        return []
      }
      const q = place(to)
      const lineage = [place(dir).node, ...ancestors(place(dir).node)]
      return q && ((q.kind === 'core' && !barrels(q) && lineage.includes(q.node)) || (q.kind !== 'graft' && q.kind !== 'plugin' && q.node === place(dir).node)) ? [] : [name]
    })
  for (const dir of onTree) {
    const p = place(dir)
    const own = p?.kind === 'core' && !p.graft ? (coreFeat(p) ? p.lib : !p.lib && parentOf(p.node) ? basename(p.node) : null) : null
    if (!own) {
      continue
    }
    const pkg = manifest(dir)
    const laid = laidOut(join(repo, dir))
    for (const file of sources(dir)) {
      const code = text(file).replace(/\/\/.*$/gm, '')
      const layer = layerOf(laid, relative(join(repo, dir), join(repo, file)))
      const declared = layer === 'models' ? [...code.matchAll(/\bsocket\s*(?:<[\s\S]*?>)?\s*\(\s*['"]([^'"]*)['"]\s*,\s*['"]([^'"]*)['"]/g)] : []
      for (const [, feat, name] of declared.filter(([, f]) => f !== own)) {
        fail(`${file}: declares the socket ${name} under ${feat}'s name; a feat declares its sockets under its own, socket('${own}', '${name}') (architecture/plugins.md, "Plugins", Peer-agnostic)`)
      }
      if (!declared.length && layer !== 'bindings') {
        continue
      }
      const what = declared.length ? 'declares a socket' : 'is of its ./bindings, where its plugs are,'
      for (const [, spec] of code.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'".][^'"]*)['"]/g)) {
        for (const name of new Set(peer(dir, pkg, spec))) {
          fail(`${file}: ${what} and imports ${spec}, of ${name}; a feat's sockets and plugs name only core's types and its own, so type them with core's or ${own}'s and let a plugin or a graft join ${name} (architecture/plugins.md, "Plugins", Peer-agnostic)`)
        }
      }
    }
  }
  return errors
}
