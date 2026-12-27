// A plugin holds no memory: no commands, no action declared by its
// `models/commands.ts` or by an import of the labels; no handlers, no
// `handlers/` layer; and no state, no `drivers/` layer, no
// `models/status.ts` and no module-level mutable state. Its SQL is
// sql-check's to refuse (architecture/grafts.md, "Graft or plugin").

import { join, relative } from 'node:path'
import { home, laidOut, layerOf } from '../layers.mjs'
import { mutable } from '../ui-check.mjs'
import { declares } from './commands.mjs'

export default function plugins(t) {
  const { repo, text, byName, place, sources } = t
  const errors = []
  const fail = (msg) => errors.push(msg)
  for (const dir of [...byName.values()].filter((d) => place(d)?.kind === 'plugin')) {
    const why = `a plugin holds no SQL, commands, handlers or state; a tie that must remember is a graft (architecture/grafts.md, "Graft or plugin")`
    const laid = laidOut(join(repo, dir))
    const models = home(join(repo, dir), 'models')
    for (const file of sources(dir)) {
      const rel = relative(join(repo, dir), join(repo, file))
      const code = text(file)
      if (rel === `${models}/commands.ts` || rel === `${models}/ops.ts` || declares(code)) {
        fail(`${file}: declares a command; ${why}`)
      } else if (layerOf(laid, rel) === 'handlers') {
        fail(`${file}: is a handler; ${why}`)
      } else if (layerOf(laid, rel) === 'drivers' || rel === `${models}/status.ts`) {
        fail(`${file}: keeps state; ${why}`)
      } else if (mutable(file, code)) {
        fail(`${file}: keeps module-level mutable state; ${why}`)
      }
    }
  }
  return errors
}
