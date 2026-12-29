// Only plugins and grafts name two feats: a feat's TypeScript, outside
// its _tests/, names no other feat of its app, by its op or by its schema
// in a query it writes (tools/names.mjs).

import { basename, relative } from 'node:path'
import { naming as names } from '../names.mjs'

export default async function naming(t) {
  const { text, byName, place, feat, descendants, appOf, sources } = t
  const errors = []
  for (const dir of byName.values()) {
    const p = place(dir)
    if (p?.kind !== 'core' || !feat(p)) {
      continue
    }
    const own = basename(p.node)
    const others = new Set(descendants(appOf(p.node)).map((d) => basename(d)).filter((n) => n !== own))
    for (const file of sources(dir).filter((f) => !relative(dir, f).split('/').includes('_tests'))) {
      for (const { line, feat: other, how } of await names(file, text(file), own, others)) {
        errors.push(`${file}:${line}: names ${other}, another feat, by ${how}; only plugins and grafts name two feats: move what names both into the plugin or graft joining them, ${[own, other].sort().join('-')} (architecture/axioms.md, "I. Sealing")`)
      }
    }
  }
  return errors
}
