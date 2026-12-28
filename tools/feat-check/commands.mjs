// A feat's or graft's commands are declared in its `models/commands.ts` and
// nowhere else: no other file imports a label or the `Commands` type, and
// no `models/ops.ts` is left. Each command is its own,
// `<feat>:<entity>:<verb>`. A library of the app's core that has commands,
// as `circle` does, is held to the same, its commands named for it.

import { existsSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { home } from '../layers.mjs'

const labels = /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]@cella\/org-commands['"]/g
// Whether a module declares a command, by importing a label or the
// `Commands` type.
export const declares = (text) =>
  [...text.matchAll(labels)].some(([, names]) =>
    names.split(',').some((n) => ['confluent', 'bounded', 'ordered', 'Commands'].includes(n.replace(/^\s*type\s+/, '').trim())))

export default function commands(t) {
  const { repo, text, byName, place, appCore, acts, declaring, sources } = t
  const errors = []
  const fail = (msg) => errors.push(msg)
  for (const dir of byName.values()) {
    const p = place(dir)
    if (!p || p.kind === 'plugin' || (appCore(p) && !acts(dir))) {
      continue
    }
    const own = declaring(dir)
    for (const file of sources(dir).filter((f) => f !== own)) {
      if (file === join(dir, home(join(repo, dir), 'models'), 'ops.ts')) {
        fail(`${file}: commands are declared in models/commands.ts`)
      } else if (declares(text(file))) {
        fail(`${file}: declares a command outside ${own}`)
      }
    }
    if (!existsSync(join(repo, own))) {
      continue
    }
    const name = p.kind === 'graft' ? p.name : appCore(p) ? (p.lib ?? p.graft ?? basename(dirname(dir))) : basename(p.node)
    for (const [, action] of text(own).matchAll(/^\s*'([^']+)':/gm)) {
      if (action.split(':').length !== 3 || action.split(':')[0] !== name) {
        fail(`${own}: ${action} is not a command of ${name}, <${name}>:<entity>:<verb>`)
      }
    }
  }
  return errors
}
