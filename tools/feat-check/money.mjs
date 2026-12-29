// No float path: a slice's TypeScript and Svelte, outside its _tests/,
// reads no amount, rate or quantity by parseFloat, Number or a unary plus,
// but through core's money parser, @cella/org-db's money, which is no
// slice and is not read (tools/floats.mjs). Its money is what its SQL, and
// that of the feats it joins, types cella.amount or numeric, and what its
// views and forms show as money.

import { basename, join, relative } from 'node:path'
import { floats, moneyNames, shownMoney } from '../floats.mjs'

export default function money(t) {
  const { text, byName, place, feat, named, sqlIn, sources } = t
  const errors = []
  for (const dir of byName.values()) {
    const p = place(dir)
    const slice = p && (p.kind === 'graft' || p.kind === 'plugin' || (p.kind === 'core' && (p.feat || p.graft || feat(p))))
    if (!slice) {
      continue
    }
    const name = p.name ?? p.graft ?? (p.feat ? p.lib : basename(p.node))
    const joins = p.kind === 'graft' || p.kind === 'plugin' ? name.split('-').map((part) => named(p.node, part)).filter(Boolean) : p.graft ? name.split('-').map((part) => join(p.node, 'core', 'feats', part)) : []
    const names = moneyNames([dir, ...joins].flatMap(sqlIn))
    const files = sources(dir).filter((f) => !relative(dir, f).split('/').includes('_tests'))
    for (const file of files) {
      shownMoney(text(file), file).forEach((n) => names.add(n))
    }
    for (const file of files) {
      for (const { line, how, fix } of floats(file, text(file), names)) {
        errors.push(`${file}:${line}: reads ${how}, through a JavaScript float; ${fix}, never parseFloat, Number or a unary plus (architecture/locales.md, "Money")`)
      }
    }
  }
  return errors
}
