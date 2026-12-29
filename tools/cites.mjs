// The cites check: every doc heading a check's tool cites resolves
// (AGENTS.md, "Beyond the axioms"). A refusal sends its reader to the
// heading that says the rule it holds, `(architecture/graft-placement.md, "Reading")`, so
// a heading since renamed or moved sends them nowhere. This reads each
// tool's `.mjs` in `tools/`, at any depth but its tests', the feat
// check's rules in `tools/feat-check/` among them, its comments and the
// messages it prints alike, a cite
// split across a comment's lines among them, and refuses one whose doc no
// file holds or whose heading the doc lacks, by its file and line.
//
// A name is `_corpus/doc/`'s, or else the repository root's: a page of
// architecture, `architecture/sql.md`, is `_corpus/doc/`'s, and `AGENTS.md`
// or `apps/org/core/libs/body/index.md` the root's. A heading is
// read case aside, its inline marks, backticks, stars and underscores,
// dropped, and never from inside a code fence.
//
//   node tools/cites.mjs <repo root>

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// A doc's name, a comma, then the heading in double quotes, a comment's
// next line between them where the cite wraps.
const CITE = /([A-Za-z0-9_./-]+\.md),\s*(?:(?:\/\/|\*)\s*)?"([^"\n]+)"/g
const FENCE = /^\s*(```|~~~)/
const HEADING = /^#{1,6}\s+(.*?)\s*#*\s*$/

/** A heading as the check compares it: case aside, no inline marks. */
export const plain = (heading) => heading.replace(/[`*_]/g, '').trim().toLowerCase()

/** Every heading of a markdown text, plain, but those inside a code fence. */
export function headings(text) {
  const out = new Set()
  let fenced = false
  for (const line of text.split('\n')) {
    if (FENCE.test(line)) {
      fenced = !fenced
      continue
    }
    const m = fenced ? null : HEADING.exec(line)
    if (m) {
      out.add(plain(m[1]))
    }
  }
  return out
}

/** Each cite of a text, `{ line, doc, heading }`, in order. */
export function cites(text) {
  return [...text.matchAll(CITE)].map((m) => ({
    line: text.slice(0, m.index).split('\n').length,
    doc: m[1],
    heading: m[2],
  }))
}

/** The path from the root a cited doc names, or null where no file holds it. */
export function resolve(root, doc) {
  return [join('_corpus/doc', doc), doc].find((path) => existsSync(join(root, path))) ?? null
}

/** Every cite of the tools that does not resolve, `{ path, line, doc,
 * heading, file }`, `file` the doc's path where a file holds it. */
export function check(root) {
  const read = new Map()
  const of = (path) => {
    if (!read.has(path)) {
      read.set(path, headings(readFileSync(join(root, path), 'utf8')))
    }
    return read.get(path)
  }
  const out = []
  const tools = readdirSync(join(root, 'tools'), { recursive: true })
    .filter((name) => name.endsWith('.mjs') && !name.split('/').includes('_tests'))
    .sort()
  for (const name of tools) {
    const path = `tools/${name}`
    for (const cite of cites(readFileSync(join(root, path), 'utf8'))) {
      const file = resolve(root, cite.doc)
      if (!file || !of(file).has(plain(cite.heading))) {
        out.push({ path, ...cite, file })
      }
    }
  }
  return out
}

/** The refusal a lane reads, saying what would fix it. */
export const reason = ({ path, line, doc, heading, file }) =>
  file
    ? `${path}:${line}: cites ${doc}, "${heading}", a heading ${file} lacks: cite the heading that now says it, or give the doc the heading`
    : `${path}:${line}: cites ${doc}, "${heading}", a doc no file holds, neither in _corpus/doc/ nor at the root: name it by its path from the root`

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.argv[2] ?? '.'
  const out = check(root)
  for (const hit of out) {
    console.error(reason(hit))
  }
  if (out.length) {
    console.error(`cites: ${out.length} cite${out.length === 1 ? '' : 's'} resolving to no heading`)
    process.exit(1)
  }
  console.log('cites: every heading the tools cite resolves')
}
