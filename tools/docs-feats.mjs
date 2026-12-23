// The guide's feats check (apps/docs/index.md, Running it): every feat of
// the org app, each folder of apps/org/feats holding a feat.toml, has a
// page of the guide naming it in its frontmatter's `feats`, and a row of
// the features table (src/content/docs/features/index.md) linking that
// page; and every name a page's `feats` holds is a feat of the org app,
// in apps/org/feats or a core feat of apps/org/core/feats, so a page never names one
// that went. Whether a page still tells the truth no tool sees; review
// holds it (whose words).
//
//   node tools/docs-feats.mjs <repo root>

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const CONTENT = 'apps/docs/src/content/docs'
const TABLE = `${CONTENT}/features/index.md`

/** The feats of a folder of feats: each child folder holding its marker,
 * a feat.toml for the org's, its package.json for core's, which keep no
 * manifest of their own. */
export function feats(root, dir = 'apps/org/feats', marker = 'feat.toml') {
  const abs = join(root, dir)
  if (!existsSync(abs)) {
    return []
  }
  return readdirSync(abs)
    .filter((name) => existsSync(join(abs, name, marker)))
    .sort()
}

/** The `feats` a page's YAML frontmatter names, inline (`feats: [a, b]`)
 * or as a block list; none where it names none. */
export function named(text) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  if (!front) {
    return []
  }
  const lines = front[1].split(/\r?\n/)
  const at = lines.findIndex((line) => /^feats\s*:/.test(line))
  if (at < 0) {
    return []
  }
  const rest = lines[at].replace(/^feats\s*:\s*/, '').trim()
  const bare = (word) => word.trim().replace(/^['"]|['"]$/g, '')
  if (rest.startsWith('[')) {
    return rest
      .replace(/^\[|\]$/g, '')
      .split(',')
      .map(bare)
      .filter(Boolean)
  }
  const out = []
  for (const line of lines.slice(at + 1)) {
    const item = /^\s+-\s*(.+)$/.exec(line)
    if (!item) {
      break
    }
    out.push(bare(item[1]))
  }
  return out
}

/** Every page of the guide, its path from the root with `/`. */
export function pages(root) {
  const out = []
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) {
        walk(path)
      } else if (/\.mdx?$/.test(name)) {
        out.push(relative(root, path).split(sep).join('/'))
      }
    }
  }
  const content = join(root, CONTENT)
  if (existsSync(content)) {
    walk(content)
  }
  return out
}

/** The address a page is served at: `…/books/expenses.md` at
 * `/books/expenses/`, a section's index at its section's. */
export const address = (page) =>
  '/' +
  page
    .slice(CONTENT.length + 1)
    .replace(/\.mdx?$/, '')
    .replace(/(^|\/)index$/, '')
    .replace(/([^/])$/, '$1/')

/** The addresses the features table's rows link, each row a line of a
 * Markdown table, its links' targets with a trailing slash. */
export function rows(text) {
  const out = new Set()
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) {
      continue
    }
    for (const m of line.matchAll(/\]\(([^)#\s]+)/g)) {
      out.add(m[1].endsWith('/') ? m[1] : `${m[1]}/`)
    }
  }
  return out
}

/** Every refusal of the check, each a line saying what would fix it. */
export function refusals(root) {
  const org = feats(root)
  const known = new Set([...org, ...feats(root, 'apps/org/core/feats', 'package.json')])
  const by = new Map()
  const out = []
  for (const page of pages(root)) {
    for (const feat of named(readFileSync(join(root, page), 'utf8'))) {
      if (!known.has(feat)) {
        out.push(
          `${page}: names ${feat} in its feats, which is no feat of apps/org/feats or apps/org/core/feats; ` +
            'name only the feats the page describes, by their folder',
        )
        continue
      }
      by.set(feat, [...(by.get(feat) ?? []), page])
    }
  }
  const table = existsSync(join(root, TABLE)) ? rows(readFileSync(join(root, TABLE), 'utf8')) : new Set()
  for (const feat of org) {
    const at = by.get(feat) ?? []
    if (at.length === 0) {
      out.push(
        `apps/org/feats/${feat}: no page of the guide names it in its feats; ` +
          `write its page under ${CONTENT}/<section>/, its frontmatter saying feats: [${feat}]`,
      )
    } else if (!at.some((page) => table.has(address(page)))) {
      out.push(
        `${TABLE}: no row links ${feat}'s page; ` +
          `add a row linking ${address(at[0])}, saying what it is for and whether it is builtin`,
      )
    }
  }
  return out
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.argv[2]
  if (!root) {
    console.error('usage: node tools/docs-feats.mjs <repo root>')
    process.exit(2)
  }
  const out = refusals(root)
  for (const line of out) {
    console.error(line)
  }
  if (out.length) {
    console.error(`docs feats: ${out.length} ${out.length === 1 ? 'refusal' : 'refusals'}`)
    process.exit(1)
  }
  console.log(`docs feats: each of ${feats(root).length} feats has its page and its row`)
}
