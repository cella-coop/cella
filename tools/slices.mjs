// slices: the folders of a node's feats/, grafts/ and plugins/ that are
// slices, read by the registry and the feat check alike. A folder holding
// no file but installed packages' modules and build output is no slice:
// git leaves those ignored files behind when a slice folds away, so a
// long-lived checkout reads what main holds (architecture.md, "IV.
// Composition").

import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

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
