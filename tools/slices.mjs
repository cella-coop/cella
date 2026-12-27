// slices: the folders of a node's feats/, grafts/ and plugins/ that are
// slices, read by the registry and the feat check alike, through the one
// reading of the tree, tools/repo.mjs. A folder holding no file but
// installed packages' modules and build output is no slice: git leaves
// those ignored files behind when a slice folds away, so a long-lived
// checkout reads what main holds (architecture/axioms.md, "IV. Composition").

import { dirname, join } from 'node:path'
import { folders, isFile, named } from './repo.mjs'

// The folders below a directory that hold a source, sorted by name: `dir`
// from `root`, or whole.
export const slices = (dir, root = '') => folders(root, dir)

// Where a slice's package and SQL sit: a slice's folders are its layers,
// so every feat, graft, core feat and core graft holds its package at its
// own folder, its package.json there, and its SQL in its pg driver,
// `server/drivers/pg/` (architecture/on-disk.md, "On disk"). Each takes the
// slice's folder, relative to `root` where one is given, and answers in
// the same terms, or undefined where it has none.
export const PG = 'server/drivers/pg'
export const packageOf = (dir, root = '') => (isFile(root, join(dir, 'package.json')) ? dir : undefined)
export const sqlOf = (dir, root = '') => (named(root, join(dir, PG), '.sql').length ? join(dir, PG) : undefined)
// The folder a SQL directory belongs to: a pg driver's is its slice's, a
// core's or an extension's `sql/` the folder holding it.
export const besideSql = (dir) => (dir.endsWith(`/${PG}`) ? dir.slice(0, -PG.length - 1) : dirname(dir))
