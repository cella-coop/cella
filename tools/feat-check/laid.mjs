// A package's relative imports stay inside it: no reaching into another
// package's files around its manifest. Inside it, a file in a layer,
// src/<layer>/ or a laid-out package's folder for it (layers.mjs),
// imports only its own layer and the layers inside it, server then
// client, innermost first; a client layer's import of a server one is
// ui-check's to refuse. A file in no layer, or an import of one, is held
// by no layer's rule, but a laid-out package holds none: each of its
// files under client/, server/ or shared/ sits in a layer, and it keeps
// no src/, and its handlers call no query of their own: they reach the
// database through its ports, their SQL in its drivers. A slice's rules
// use only the builder, and its models' sockets name what they may.

import { existsSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { homes, layerOf, layers, roots } from '../layers.mjs'
import { builderOnly } from '../rules.mjs'

export default function laid(t) {
  const { repo, text, byName, place, sliced, laid: laidOf, sources, socketsIn } = t
  const errors = []
  const fail = (msg) => errors.push(msg)
  for (const dir of byName.values()) {
    const p = place(dir)
    const held = sliced(p)
    const laid = laidOf(dir)
    if (laid && existsSync(join(repo, dir, 'src'))) {
      fail(
        !held
          ? `${dir}/src: a laid-out package holds its code in ${roots.join(', ')}, each file in its layer, and no src/`
          : p.kind === 'core' && (p.feat || p.graft)
            ? `${dir}/src: a core ${p.feat ? 'feat' : 'graft'} is laid out as every feat is, its code in ${roots.join(', ')}, each file in its layer, and no src/`
            : `${dir}/src: every ${p.kind === 'graft' ? 'graft' : 'feat'} is laid out, its code in ${roots.join(', ')}, each file in its layer, and no src/; lay it out as apps/org/feats/expense is (architecture/package.md, "Laid out")`,
      )
    }
    for (const file of sources(dir)) {
      const code = text(file)
      const at = relative(join(repo, dir), join(repo, file))
      const own = layerOf(laid, at)
      if (laid && !own && (roots.some((r) => at.startsWith(`${r}/`)) || (held && !at.startsWith('_tests/') && !at.startsWith('src/')))) {
        fail(`${file}: sits in no layer; a laid-out package's file sits in its layer's folder, ${layers.map((l) => `${homes[l]}/`).join(', ')}`)
      }
      // A slice's rules use only the builder (tools/rules.mjs).
      if (own === 'models' && basename(at) === 'rules.ts') {
        builderOnly(file, code).forEach((p) => fail(p))
      }
      // A field socket names only core's field types and one of its own
      // feat's powers (tools/fields.mjs); an attachments socket its kind,
      // power and class as words (tools/attachments.mjs).
      if (own === 'models') {
        const { fielded, attached } = socketsIn(file)
        fielded.problems.forEach((p) => fail(p))
        attached.problems.forEach((p) => fail(p))
      }
      if (laid && own === 'handlers' && /\.query\s*[<(]/.test(code)) {
        fail(`${file}: a handler calls a query of its own; a laid-out package's handlers reach the database only through its ports, ${homes.interfaces}/, their SQL in its drivers, ${homes.drivers}/ (architecture/package.md, "Ports and drivers, laid out")`)
      }
      for (const [, spec] of code.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
        const target = relative(join(repo, dir), resolve(join(repo, dirname(file)), spec))
        const to = layerOf(laid, target)
        if (target.startsWith('..')) {
          fail(`${file}: imports ${spec}, outside its package ${dir}; depend on the package instead`)
        } else if (layers.includes(own) && layers.indexOf(to) > layers.indexOf(own)) {
          fail(`${file}: imports ${spec}, in ${to}, a layer outside its own ${own}; imports point inward, ${layers.join(' → ')}`)
        }
      }
    }
  }
  return errors
}
