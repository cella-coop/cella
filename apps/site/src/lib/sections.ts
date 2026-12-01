// Numbers a page's sections at build (index.md, the layout), so a page lays
// itself out by the order it is written in. Before a page's or a post's
// MDX is compiled, each of its top-level components, written at the start
// of a line, is told where it stands: the `Hero` its page, and each
// `Section` and `Band` its page, its `place` among them, from which it
// takes its side, its `turn`, the ink its photo takes, one on for every
// section with a photo before it, and, where it asks for a ghost numeral,
// its `numeral`, counted among those that ask. A pull quote's band is
// placed first (lib/pull.ts), so it is numbered as any band is. It
// rewrites the source as it is compiled, never the file.

import { close, pull } from './pull.ts'

const PLACED = new Set(['Section', 'Band'])

/** A page's name from its file: `pages/<name>.mdx`; a post's is the blog's,
 * and so is an older version of one, `.astro/versions/<post>/<stamp>.mdx`
 * (lib/versions.ts). */
export function pageOf(path: string) {
  if (/\/\.astro\/versions\/[^/]+\/[^/]+\.mdx$/.test(path)) {
    return 'blog'
  }
  const m = path.match(/\/src\/(?:content|drafts)\/(pages|blog)\/([^/]+)\.mdx$/)
  if (!m) {
    return undefined
  }
  return m[1] === 'blog' ? 'blog' : m[2]
}

/** The source with its top-level sections told where they stand: those
 * not inside another, by the tags that open and close them. */
export function number(src: string, page: string) {
  const tag = /^<(\/?)(Hero|Section|Band)(?=[\s/>])/gm
  let out = ''
  let last = 0
  let depth = 0
  let place = 0
  let turn = 1
  let numeral = 0
  for (const m of src.matchAll(tag)) {
    if (m[1]) {
      depth--
      continue
    }
    const name = m[2]
    const at = m.index + m[0].length
    const end = close(src, at)
    const open = src.slice(at, end)
    const nested = depth > 0
    if (src[end - 1] !== '/') {
      depth++
    }
    if (nested) {
      continue
    }
    const given = (attr: string) => new RegExp(`(^|\\s)${attr}(?=[\\s=/>]|$)`).test(open)
    const said = [`page="${page}"`]
    if (PLACED.has(name)) {
      said.push(`place="${place++}"`, `turn="${turn}"`)
      if (given('photo')) {
        turn++
      }
      if (given('ghost')) {
        said.push(`numeral="${++numeral}"`)
      }
    }
    out += `${src.slice(last, at)} ${said.join(' ')}`
    last = at
  }
  return out + src.slice(last)
}

/** The source with the lists that follow one another in a top-level
 * section sharing one turn of the inks (List.astro): where a section holds
 * two lists or more, each is given the same `seed`, drawn from the
 * section's source, unless it names one, and each after the first its
 * `start`, the count of the items written in the lists before it, so its
 * first item takes the ink after their last. A section with one list is
 * left as it is. */
export function chain(src: string) {
  const tag = /^<(\/?)(Section|Band)(?=[\s/>])/gm
  const spans: [number, number][] = []
  let depth = 0
  let from = 0
  for (const m of src.matchAll(tag)) {
    if (m[1]) {
      depth--
      if (depth === 0) {
        spans.push([from, m.index])
      }
      continue
    }
    const end = close(src, m.index + m[0].length)
    if (src[end - 1] === '/') {
      continue
    }
    if (depth === 0) {
      from = m.index
    }
    depth++
  }
  const inserts: { at: number; said: string }[] = []
  for (const [a, b] of spans) {
    const span = src.slice(a, b)
    const lists = [...span.matchAll(/<List(?=[\s/>])/g)]
    if (lists.length < 2) {
      continue
    }
    const seed = [...span].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 9973
    lists.forEach((l, i) => {
      const at = a + l.index + l[0].length
      const open = src.slice(at, close(src, at))
      const said = []
      if (!/(^|\s)seed(?=[\s=/>]|$)/.test(open)) {
        said.push(`seed={${seed}}`)
      }
      if (i > 0) {
        const before = span.slice(lists[0].index, l.index)
        said.push(`start={${(before.match(/<Item(?=[\s/>])/g) ?? []).length}}`)
      }
      if (said.length) {
        inserts.push({ at, said: ` ${said.join(' ')}` })
      }
    })
  }
  let out = src
  for (const { at, said } of inserts.sort((x, y) => y.at - x.at)) {
    out = `${out.slice(0, at)}${said}${out.slice(at)}`
  }
  return out
}

/** The Vite plugin that places every page's and post's pull quotes, joins
 * the lists of a section in one turn of the inks, and
 * numbers their sections; `named` names a file's page, by `pageOf` unless
 * a build says otherwise, as the fixture does (test/astro.config.mjs). */
export function sections(named: (path: string) => string | undefined = pageOf) {
  return {
    name: 'cella-sections',
    enforce: 'pre' as const,
    transform(this: { warn?: (message: string) => void }, code: string, id: string) {
      const page = named(id.split('?')[0])
      if (!page) {
        return null
      }
      const warn = (message: string) => (this.warn ? this.warn(message) : console.warn(message))
      return { code: number(chain(pull(code, warn)), page), map: null }
    },
  }
}
