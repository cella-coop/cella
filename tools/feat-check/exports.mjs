// A package's exports are its public surface: a library's `.`, a slice's
// `./models`, `./api` (its writes, reads and server slice), `./bindings`
// and `./app` (its client slice), each export's target inside the layer
// its key names, `src/<layer>/` or a laid-out package's folder for it,
// and a library's anywhere inside it.

import { join, relative, resolve } from 'node:path'
import { home, laidOut, layerOf } from '../layers.mjs'
import { leaves } from './model.mjs'

const surface = new Set(['.', './models', './api', './bindings', './app'])

export default function exports(t) {
  const { repo, onTree, manifest, barrels, place } = t
  const errors = []
  const fail = (msg) => errors.push(msg)
  for (const dir of onTree) {
    const pkg = manifest(dir)
    const exports = typeof pkg.exports === 'string' ? { '.': pkg.exports } : (pkg.exports ?? {})
    for (const [key, value] of Object.entries(exports)) {
      // The barrels export each plugin's two, `./<owner>-<host>/client` and
      // `/server`, each at `src/<owner>-<host>/<side>.ts`.
      if (barrels(place(dir))) {
        if (!/^\.\/[a-z]+-[a-z]+\/(client|server)$/.test(key) || leaves(value).some((t) => t !== `./src/${key.slice(2)}.ts`)) {
          fail(`${dir}/package.json: exports ${key}; the barrels export only ./<owner>-<host>/client and /server, each at ./src/<owner>-<host>/<side>.ts, as \`cella registry\` writes them`)
        }
        continue
      }
      if (!surface.has(key)) {
        fail(`${dir}/package.json: exports ${key}; a package exports only ${[...surface].join(', ')}`)
        continue
      }
      const folder = key === '.' ? '' : `${home(join(repo, dir), key.slice(2))}/`
      const laid = laidOut(join(repo, dir))
      for (const target of leaves(value)) {
        const at = relative(join(repo, dir), resolve(join(repo, dir), target))
        if (at.startsWith('..') || !at.startsWith(folder) || (folder && laid && layerOf(laid, at) !== key.slice(2))) {
          fail(`${dir}/package.json: exports ${key} as ${target}, outside ${folder || 'the package'}; an export's target sits in the layer its key names`)
        }
      }
    }
  }
  return errors
}
