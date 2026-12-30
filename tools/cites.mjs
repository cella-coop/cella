// The cites check: every doc heading a check's tool cites, and every link
// a doc makes, resolves (AGENTS.md, "Beyond the axioms"). A refusal sends its reader to the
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
// A doc's links are held the same way, since a page split or a heading
// renamed leaves a link dead as it leaves a cite. Every markdown file the
// repository keeps is read, but the site's text and the guide's pages,
// whose links are routes the docs build checks, and the Records kept as
// written, as the spelling check passes them; each inline link,
// `[text](target)`, outside a code fence and a code span, that names no
// other origin must reach a file or a folder the repository keeps, and its
// fragment, on a markdown file, one of its headings as an address names
// it: lowercased, its marks and punctuation dropped, each space a hyphen,
// a heading's repeat suffixed `-1`, `-2` and on.
//
//   node tools/cites.mjs <repo root>

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { pathToFileURL } from 'node:url'
import { files, isFile, isFolder } from './repo.mjs'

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
export const reason = (hit) => {
  if (hit.target !== undefined) {
    return hit.file
      ? `${hit.path}:${hit.line}: links ${hit.target}, a heading ${hit.file} lacks: link the heading that now says it`
      : `${hit.path}:${hit.line}: links ${hit.target}, which no file of the repository holds: link the file by its path from this doc`
  }
  const { path, line, doc, heading, file } = hit
  return file
    ? `${path}:${line}: cites ${doc}, "${heading}", a heading ${file} lacks: cite the heading that now says it, or give the doc the heading`
    : `${path}:${line}: cites ${doc}, "${heading}", a doc no file holds, neither in _corpus/doc/ nor at the root: name it by its path from the root`
}

// The docs whose links are not this check's: the site's text and the
// guide's pages, whose links are the routes a build serves, and the
// Records kept as written, as the spelling check reads them.
const UNLINKED = ['apps/site/src/content/', 'apps/docs/src/content/', '_corpus/update/', '_corpus/change/', '_corpus/review/', '_corpus/turn/']
const DATED = /(^|\/)\d{2}(\d{2})?-\d{2}-\d{2}/

/** Whether the link check reads a markdown file, by its path. */
export const linked = (path) =>
  path.endsWith('.md') &&
  !UNLINKED.some((dir) => path.startsWith(dir)) &&
  !(path.startsWith('_corpus/') && DATED.test(path.slice('_corpus/'.length)))

/** A heading's address, as a link's fragment names it. */
export const slug = (heading) =>
  heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-')

/** Every heading address of a markdown text, a repeat suffixed, but those
 * inside a code fence. */
export function anchors(text) {
  const seen = new Map()
  const out = new Set()
  let fenced = false
  for (const line of text.split('\n')) {
    if (FENCE.test(line)) {
      fenced = !fenced
      continue
    }
    const m = fenced ? null : HEADING.exec(line)
    if (m) {
      const base = slug(m[1])
      const n = seen.get(base) ?? 0
      seen.set(base, n + 1)
      out.add(n ? `${base}-${n}` : base)
    }
  }
  return out
}

// An inline link's target, up to its closing paren or a title after a
// space.
const LINK = /\]\(([^)\s]+)(?:\s[^)]*)?\)/g
// A code span, read as one so a link inside it is no link.
const SPAN = /(`+)[^`]*?\1/g

/** Each inline link of a markdown text, `{ line, target }`, in order, but
 * those inside a code fence or a code span and those to another origin. */
export function links(text) {
  const out = []
  let fenced = false
  text.split('\n').forEach((raw, i) => {
    if (FENCE.test(raw)) {
      fenced = !fenced
      return
    }
    if (fenced) {
      return
    }
    for (const m of raw.replace(SPAN, '').matchAll(LINK)) {
      if (!/^[a-z][a-z0-9+.-]*:/i.test(m[1])) {
        out.push({ line: i + 1, target: m[1] })
      }
    }
  })
  return out
}

/** Every link of the docs that does not resolve, `{ path, line, target,
 * file }`, `file` the doc it names where a file holds it. */
export function dead(root) {
  const read = new Map()
  const of = (path) => {
    if (!read.has(path)) {
      read.set(path, anchors(readFileSync(join(root, path), 'utf8')))
    }
    return read.get(path)
  }
  const out = []
  for (const path of files(root).filter(linked).sort()) {
    for (const { line, target } of links(readFileSync(join(root, path), 'utf8'))) {
      const [to, fragment] = target.split('#')
      let file
      try {
        file = to === '' ? path : normalize(join(dirname(path), decodeURIComponent(to))).replace(/\/$/, '')
      } catch {
        file = null
      }
      if (!file || file.startsWith('..') || !(isFile(root, file) || isFolder(root, file))) {
        out.push({ path, line, target, file: null })
      } else if (fragment && file.endsWith('.md') && isFile(root, file) && !of(file).has(decodeURIComponent(fragment).toLowerCase())) {
        out.push({ path, line, target, file })
      }
    }
  }
  return out
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.argv[2] ?? '.'
  const cited = check(root)
  const linkedDead = dead(root)
  for (const hit of [...cited, ...linkedDead]) {
    console.error(reason(hit))
  }
  if (cited.length) {
    console.error(`cites: ${cited.length} cite${cited.length === 1 ? '' : 's'} resolving to no heading`)
  }
  if (linkedDead.length) {
    console.error(`cites: ${linkedDead.length} link${linkedDead.length === 1 ? '' : 's'} of the docs resolving to nothing`)
  }
  if (cited.length || linkedDead.length) {
    process.exit(1)
  }
  console.log('cites: every heading the tools cite and every link the docs make resolves')
}
