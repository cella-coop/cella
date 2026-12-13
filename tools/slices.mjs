// slices: the folders of a node's feats/, grafts/ and plugins/ that are
// slices, read by the registry and the feat check alike. A folder holding
// no file but installed packages' modules and build output is no slice:
// git leaves those ignored files behind when a slice folds away, so a
// long-lived checkout reads what main holds (architecture.md, "IV.
// Composition").

import { existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

// What an install or a build leaves, never a slice's source.
export const LEFTOVERS = new Set(['node_modules', 'target', 'build', 'dist', '.svelte-kit', '.astro', '.turbo'])

// Whether a folder holds a file outside the leftovers, at any depth.
export const sourced = (dir) =>
  readdirSync(dir, { withFileTypes: true }).some((d) => !LEFTOVERS.has(d.name) && (d.isDirectory() ? sourced(join(dir, d.name)) : true))

// The folders below a directory that hold a source, sorted by name.
export const slices = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && sourced(join(dir, d.name)))
        .map((d) => d.name)
        .sort()
    : []

// Where a slice's package and SQL sit. A laid-out slice holds its package
// at its own folder, its package.json beside its feat.toml, and its SQL in
// its pg driver, `server/drivers/pg/`; any other holds them at `core/ts/`
// and `core/sql/`, a feat's, or `ts/` and `sql/`, a graft's or a core
// feat's, until its turn moves it (architecture.md, "On disk"). Each takes
// the slice's folder, relative to `root` where one is given, and answers
// in the same terms, or undefined where it has none.
export const PG = 'server/drivers/pg'
export const inFolder = (dir, root = '') => existsSync(join(root, dir, 'feat.toml')) && existsSync(join(root, dir, 'package.json'))
export const packageOf = (dir, root = '') =>
  inFolder(dir, root) ? dir : [join(dir, 'core', 'ts'), join(dir, 'ts')].find((d) => existsSync(join(root, d, 'package.json')))
export const sqlOf = (dir, root = '') =>
  inFolder(dir, root) ? (existsSync(join(root, dir, PG)) && readdirSync(join(root, dir, PG)).some((f) => f.endsWith('.sql')) ? join(dir, PG) : undefined) : [join(dir, 'core', 'sql'), join(dir, 'sql')].find((d) => existsSync(join(root, d)))
// The package a slice's SQL directory sits in or beside: a pg driver's is
// its slice's folder, `core/sql/`'s and `sql/`'s the `ts/` beside it.
export const besideSql = (dir) => (dir.endsWith(`/${PG}`) ? dir.slice(0, -PG.length - 1) : join(dirname(dir), 'ts'))
