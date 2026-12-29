// Nothing re-exports around the tree, and only a shell imports a slice's
// app. Each import is resolved to the package it names, through the
// dependency's alias and the package's `imports` (`#lib/*`), a conditional
// entry to every target it names; a module that re-exports a module of
// another package of the tree, by `export … from` or by exporting a name it
// imported, is refused, as is an import of a slice's `./app` by any package
// but a node's root. A library holds no data and is no slice: its subpaths
// are open to what may depend on it. A graft imports only the contracts of
// its feats and of its smaller grafts, and a plugin only its own two
// barrels, its app's core and its own files.

import { join, relative, resolve } from 'node:path'
import { leaves } from './model.mjs'

// The local names an import clause binds: `X`, `{ a, b as c }`, `* as N`.
const bound = (clause) =>
  clause.replace(/[{}]/g, ',').split(',').map((s) => s.trim().replace(/^type\s+/, '').replace(/^\*\s+as\s+/, '').split(/\s+as\s+/).pop()).filter((s) => /^[\w$]+$/.test(s))

export default function imports(t) {
  const { repo, text, onTree, byName, manifest, place, slice, coreFeat, barrels, ancestors, appOf, mapped, reach, sources } = t
  const errors = []
  const fail = (msg) => errors.push(msg)
  // A slice's contract, what a graft may import of the feats it joins and
  // of its smaller grafts: what its package exports, `./models`, `./api` and
  // `./bindings`, and a core feat's `.` too, never its app nor a path past
  // these; a package declaring no exports, a slice's three.
  const contract = (dir) => {
    const exports = manifest(dir).exports ?? { './models': '', './api': '', './bindings': '' }
    const root = coreFeat(place(dir) ?? {})
    return Object.keys(typeof exports === 'string' ? { '.': exports } : exports).filter((k) => k !== './app' && (k !== '.' || root))
  }
  for (const dir of onTree) {
    const pkg = manifest(dir)
    const shell = place(dir)?.kind === 'root'
    const grafting = place(dir)?.kind === 'graft' || Boolean(place(dir)?.graft)
    const plugging = place(dir)?.kind === 'plugin'
    for (const [key, value] of Object.entries(pkg.imports ?? {})) {
      for (const target of leaves(value).filter((t) => t.startsWith('.'))) {
        if (relative(join(repo, dir), resolve(join(repo, dir), target)).startsWith('..')) {
          fail(`${dir}/package.json: imports ${key} as ${target}, outside its package; depend on the package instead`)
        }
      }
    }
    for (const file of sources(dir)) {
      const code = text(file)
      const foreign = (spec) => reach(dir, pkg, spec).filter((r) => r.name !== pkg.name)
      for (const [, spec] of code.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'".][^'"]*)['"]/g)) {
        // A plugin imports only its own two barrels, its app's core and its
        // own files: never its feats, nor any other package.
        if (plugging) {
          // Each target a `#` import maps to, under every condition, is held
          // alone: its own file, or a package it may import.
          const targets = spec.startsWith('#') ? mapped(pkg.imports, spec) : [spec]
          const mine = ['client', 'server'].map((side) => `./${place(dir).name}/${side}`)
          const may = (t) => {
            const rs = reach(dir, { ...pkg, imports: {} }, t)
            return rs.length > 0 && rs.every((r) => r.name === pkg.name || (barrels(place(r.to)) ? mine.includes(r.sub) : place(r.to)?.kind === 'core' && [place(dir).node, ...ancestors(place(dir).node)].includes(place(r.to).node)))
          }
          // A client file reaches no server barrel, however it names it.
          const client = file.endsWith('.svelte') || /\/src\/(app|hooks|components|bindings)\//.test(file)
          if (client && targets.some((t) => !t.startsWith('.') && reach(dir, { ...pkg, imports: {} }, t).some((r) => barrels(place(r.to)) && r.sub === mine[1]))) {
            fail(`${file}: imports ${spec}, its server barrel, from a client layer; a plugin's client side imports only its client barrel`)
          }
          if (!targets.length || !targets.every((t) => t.startsWith('.') || may(t))) {
            const at = [...byName].find(([, d]) => barrels(place(d)) && place(d).node === appOf(place(dir).node))?.[0] ?? '@cella/plugin'
            fail(`${file}: imports ${spec}; a plugin imports only its two generated barrels, ${at}${mine[0].slice(1)} and ${at}${mine[1].slice(1)}, its app's core and its own files (architecture/plugins.md, "How a plugin acts")`)
          }
        }
        for (const r of foreign(spec)) {
          if (!shell && slice(place(r.to)) && (r.sub === './app' || r.sub.startsWith('./app/'))) {
            fail(`${file}: imports ${spec}, the app of ${r.name}; only a shell imports a slice's app, so use its contract, what it shares in ./bindings`)
          } else if (grafting && slice(place(r.to)) && !contract(r.to).includes(r.sub)) {
            fail(`${file}: imports ${spec}, past the contract of ${r.name}; a graft imports only the contracts of its feats and of its smaller grafts, here ${contract(r.to).join(', ') || 'none'} (architecture/graft-placement.md, "Graft order")`)
          }
        }
      }
      for (const [, spec] of code.matchAll(/\bexport\s+(?:type\s+)?(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/g)) {
        // But the barrels, which `cella registry` makes of re-exports alone.
        for (const name of barrels(place(dir)) ? [] : new Set(foreign(spec).map((r) => r.name))) {
          fail(`${file}: re-exports ${spec}, of ${name}; nothing re-exports another package of the tree, so import it from the package that owns it`)
        }
      }
      const imported = new Map()
      for (const [, clause, spec] of code.matchAll(/\bimport\s+(?:type\s+)?([^'"]*?)\s*from\s*['"]([^'"]+)['"]/g)) {
        if (foreign(spec).length) {
          bound(clause).forEach((n) => imported.set(n, spec))
        }
      }
      const exported = [
        ...[...code.matchAll(/\bexport\s+(?:type\s+)?\{([^}]*)\}(?!\s*from\b)/g)].flatMap(([, list]) => list.split(',').map((s) => s.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0])),
        ...[...code.matchAll(/\bexport\s+default\s+([\w$]+)\s*;?\s*$/gm)].map(([, n]) => n),
      ]
      for (const n of new Set(exported.filter((n) => imported.has(n)))) {
        fail(`${file}: re-exports ${n}, imported from ${imported.get(n)}; nothing re-exports another package of the tree, so import it from the package that owns it`)
      }
    }
  }
  return errors
}
