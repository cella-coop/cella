// The docs shell's link check (apps/docs/index.md, Running it): every
// internal link of every page the docs build writes reaches a page or a
// file of that build. Starlight checks none of its pages' links, so a page
// linking one that does not exist, or one since moved, builds clean; this
// reads the built HTML instead, each `href` resolved against its page's
// address as a browser resolves it, and refuses one that reaches nothing,
// naming the page's source under src/content/docs and the link.
//
// A link to another origin, a `mailto:` and a fragment of the page itself
// are not internal; a link's own fragment and query are dropped, so a link
// to a page's heading is judged by its page.
//
//   node tools/docs-links.mjs <docs dir> <built dir>

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const ORIGIN = 'http://docs.invalid'
const HREF = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi

/** Each built HTML file under a directory, its path from it with `/`. */
export function pages(built) {
  const out = []
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) {
        walk(path)
      } else if (name.endsWith('.html')) {
        out.push(relative(built, path).split(sep).join('/'))
      }
    }
  }
  walk(built)
  return out
}

/** The address a built page is served at: `books/index.html` at `/books/`. */
export const address = (page) => '/' + page.replace(/(^|\/)index\.html$/, '$1')

/** Every `href` of a page's HTML, in order. */
export const hrefs = (html) => [...html.matchAll(HREF)].map((m) => m[1] ?? m[2])

/** The path within the build an `href` on a page served at `at` asks for,
 * or null where it is not internal. */
export function target(at, href) {
  const raw = href.trim()
  if (raw === '' || raw.startsWith('#')) {
    return null
  }
  let url
  try {
    url = new URL(raw.replaceAll('&amp;', '&'), ORIGIN + at)
  } catch {
    return raw
  }
  if (url.origin !== ORIGIN) {
    return null
  }
  return decodeURIComponent(url.pathname)
}

/** Whether a path the build is asked for is served by it: a file, or a
 * directory's index, with or without its trailing slash, or a page by its
 * name without `.html`. */
export function served(built, path) {
  const file = join(built, path)
  const tries = path.endsWith('/') ? [join(file, 'index.html')] : [file, `${file}.html`, join(file, 'index.html')]
  return tries.some((p) => existsSync(p) && statSync(p).isFile())
}

/** The source of a built page under the docs shell's content, where one
 * makes it, else the built page itself. */
export function source(docs, page) {
  const slug = address(page).replace(/^\/|\/$/g, '')
  const stems = slug === '' ? ['index'] : [slug, `${slug}/index`]
  for (const stem of stems) {
    for (const ext of ['.md', '.mdx']) {
      const rel = `src/content/docs/${stem}${ext}`
      if (existsSync(join(docs, rel))) {
        return `apps/docs/${rel}`
      }
    }
  }
  return `the built ${page}`
}

/** Every internal link of a build that reaches nothing, `{ page, href }`,
 * each once a page. */
export function broken(built) {
  const out = []
  for (const page of pages(built)) {
    const at = address(page)
    const seen = new Set()
    for (const href of hrefs(readFileSync(join(built, page), 'utf8'))) {
      const path = target(at, href)
      if (path === null || seen.has(href) || served(built, path)) {
        continue
      }
      seen.add(href)
      out.push({ page, href })
    }
  }
  return out
}

/** The refusal a lane reads, saying what would fix it. */
export const reason = (docs, { page, href }) =>
  `${source(docs, page)}: links ${href}, which no page or file of the docs serves; ` +
  'link a page that exists, by its address, as /books/'

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [docs, built] = process.argv.slice(2)
  if (!docs || !built) {
    console.error('usage: node tools/docs-links.mjs <docs dir> <built dir>')
    process.exit(2)
  }
  const out = broken(built)
  for (const hit of out) {
    console.error(reason(docs, hit))
  }
  if (out.length) {
    console.error(`docs links: ${out.length} ${out.length === 1 ? 'link reaches' : 'links reach'} no page`)
    process.exit(1)
  }
  console.log(`docs links: every internal link of ${pages(built).length} pages reaches a page`)
}
