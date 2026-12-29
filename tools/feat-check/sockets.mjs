// A feat declares a socket only where a joint fills it: each
// `const <name> = socket(…)` in a feat's models is plugged, `plug(<arg>, …)`,
// by a plugin or a graft joining the feat, its argument traced to the
// socket the feat declares. Field and attachments sockets, which core's
// stores fill, are their own checks' (architecture/axioms.md, "II. Grafting").

import { existsSync, statSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { laidOut, layerOf } from '../layers.mjs'
import { leaves } from './model.mjs'

// What a module takes from another by name, `import { a as b } from` or
// `export { a as b } from`: each local b, its source a and the specifier.
const takes = (src, kind) =>
  new Map(
    [...src.matchAll(new RegExp(`\\b${kind}\\s*(?:type\\s+)?\\{([^}]*)\\}\\s*from\\s*['"]([^'"]+)['"]`, 'g'))].flatMap(([, list, spec]) =>
      list
        .split(',')
        .map((x) => x.trim().replace(/^type\s+/, ''))
        .filter(Boolean)
        .map((x) => {
          const [name, local = name] = x.split(/\s+as\s+/).map((y) => y.trim())
          return [local, { name, spec }]
        }),
    ),
  )

export default function sockets(t) {
  const { repo, text, onTree, byName, manifest, place, coreFeat, parentOf, mapped, reach, sources } = t
  const errors = []
  const stripped = (file) => text(file).replace(/\/\/.*$/gm, '')
  // Where the name `name`, taken from `spec` in `file` of the package `dir`,
  // is declared: the module that makes it and the name it makes it under,
  // followed through a relative module, a `#` import, the export a package
  // names for the subpath imported, and the re-exports on the way, `export {
  // … } from` and `export * from`. A package and a name are no proof; only
  // the module declaring it is.
  const follow = (dir, file, spec, name, seen) => {
    const pkg = manifest(dir)
    for (const t of spec.startsWith('#') ? mapped(pkg.imports, spec) : [spec]) {
      if (t.startsWith('.')) {
        const base = resolve(spec.startsWith('#') ? join(repo, dir) : dirname(join(repo, file)), t)
        const at = [base, `${base}.ts`, `${base}.js`, join(base, 'index.ts'), join(base, 'index.js')].find((f) => existsSync(f) && statSync(f).isFile())
        const found = at && exported(dir, relative(repo, at), name, seen)
        if (found) {
          return found
        }
        continue
      }
      for (const { to, sub } of reach(dir, pkg, t)) {
        const exports = manifest(to).exports
        for (const target of leaves((typeof exports === 'string' ? { '.': exports } : (exports ?? {}))[sub])) {
          const found = exported(to, relative(repo, resolve(join(repo, to), target)), name, seen)
          if (found) {
            return found
          }
        }
      }
    }
    return null
  }
  // Where a name a module exports is declared: by what it re-exports or
  // imports under that name, or the module itself where it makes it.
  const exported = (dir, file, name, seen) => {
    if (seen.has(`${file}#${name}`) || !existsSync(join(repo, file))) {
      return null
    }
    seen.add(`${file}#${name}`)
    const src = stripped(file)
    const from = takes(src, 'export').get(name) ?? takes(src, 'import').get(name)
    if (from) {
      return follow(dir, file, from.spec, from.name, seen)
    }
    if (new RegExp(`\\bconst\\s+${name.replace(/\$/g, '\\$')}\\b`).test(src)) {
      return { file, name }
    }
    for (const [, spec] of src.matchAll(/\bexport\s*\*\s*from\s*['"]([^'"]+)['"]/g)) {
      const found = follow(dir, file, spec, name, seen)
      if (found) {
        return found
      }
    }
    return null
  }
  // The sockets a joint plugs, each `<module>#<name>`: a plug's argument
  // counts only as an import traced to the module declaring it, so a local
  // the joint makes itself, or another module's of the same name, plugs
  // nothing.
  const plugsOf = (dir) =>
    sources(dir).flatMap((file) => {
      const src = stripped(file)
      const imports = takes(src, 'import')
      return [...src.matchAll(/\bplug\s*(?:<[\s\S]*?>)?\s*\(\s*([\w$]+)/g)].flatMap(([, local]) => {
        const from = imports.get(local)
        const at = from && follow(dir, file, from.spec, from.name, new Set())
        return at ? [`${at.file}#${at.name}`] : []
      })
    })
  const joints = [...byName.values()]
    .filter((d) => onTree.includes(d))
    .map((d) => ({ p: place(d), d }))
    .filter(({ p }) => p && (p.kind === 'plugin' || p.kind === 'graft' || (p.kind === 'core' && p.graft)))
    .map(({ p, d }) => ({ feats: (p.name ?? p.graft).split('-'), plugs: new Set(plugsOf(d)) }))
  for (const dir of onTree) {
    const p = place(dir)
    const own = p?.kind === 'core' && !p.graft ? (coreFeat(p) ? p.lib : !p.lib && parentOf(p.node) ? basename(p.node) : null) : null
    if (!own) {
      continue
    }
    const laid = laidOut(join(repo, dir))
    for (const file of sources(dir).filter((f) => layerOf(laid, relative(join(repo, dir), join(repo, f))) === 'models')) {
      const code = text(file).replace(/\/\/.*$/gm, '')
      for (const [, name, sname] of code.matchAll(/\bconst\s+([\w$]+)\s*(?::[^=\n]*)?=\s*socket\s*(?:<[\s\S]*?>)?\s*\(\s*['"][^'"]*['"]\s*,\s*['"]([^'"]*)['"]/g)) {
        if (!joints.some((j) => j.feats.includes(own) && j.plugs.has(`${file}#${name}`))) {
          errors.push(`${file}: declares the socket ${sname}, ${name}, which no plugin of plugins/ and no graft joining ${own} plugs; a feat adds a socket only when a joint fills it, so remove it, or add the plugin or graft that plugs it, plug(${name}, …) (architecture/axioms.md, "II. Grafting")`)
        }
      }
    }
  }
  return errors
}
