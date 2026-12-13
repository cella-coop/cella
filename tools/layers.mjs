// layers: where a slice's layers sit in its package, read by every check
// that names a layer by its path. A package is laid out when it holds
// `client/`, `server/` or `shared/`: its layers sit there, each at the
// folder below, and no file of it sits outside one. Any other package
// holds them as `src/<layer>/`, until its feat's turn moves it
// (architecture.md, "Where code lives").

import { existsSync } from 'node:fs'
import { join } from 'node:path'

// Innermost first: server then client.
export const layers = ['models', 'interfaces', 'handlers', 'drivers', 'api', 'hooks', 'components', 'bindings', 'app']

// Each layer's folder in a laid-out package. The app is the views a shell
// mounts, under the client's api beside the bindings.
export const homes = {
  models: 'shared/models',
  interfaces: 'server/ports',
  handlers: 'server/handlers',
  drivers: 'server/drivers',
  api: 'server/api',
  hooks: 'client/hooks',
  components: 'client/components',
  bindings: 'client/api',
  app: 'client/api/views',
}

// The folders a laid-out package holds its code in.
export const roots = ['client', 'server', 'shared']

// Whether the package at the absolute path `dir` is laid out.
export const laidOut = (dir) => roots.some((r) => existsSync(join(dir, r)))

// The folder, relative to its package, a layer sits in.
export const home = (dir, l) => (laidOut(dir) ? homes[l] : `src/${l}`)

// The folders, relative to its package, its code sits in.
export const code = (dir) => (laidOut(dir) ? roots : ['src'])

// The layer of a path relative to its package, or undefined for none: the
// deepest folder that holds it, so a view is app and not bindings.
const deepest = Object.entries(homes).sort(([, a], [, b]) => b.length - a.length)
export const layerOf = (laid, path) =>
  laid ? deepest.find(([, h]) => path.startsWith(`${h}/`))?.[0] : path.match(/^src\/([^/]+)\//)?.[1]

// The grafts still holding `src/<layer>/`, by name, until their streams
// lay them out: none, every graft is laid out. Every other feat's and
// graft's package is laid out whatever it holds, a `src/` in it refused
// (feat-check). Each leaves as it is laid out: a name whose graft is laid
// out, holds no `src/` or has no package is refused, so the list only
// shrinks.
export const pending = new Set([])
