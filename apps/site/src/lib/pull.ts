// Places a page's or a post's pull quotes at build (index.md, pull
// quotes). The text wraps the words it pulls where they stand in its
// prose, `<PullQuote>…</PullQuote>`, and before the file is
// numbered (lib/sections.ts) each gets its band, `<Band … quote>` holding
// those same words, at a top-level block boundary its rule picks; so its
// words are written once. It rewrites the source as it is compiled, never
// the file.

type Kind = 'band' | 'section' | 'heading' | 'aside' | 'prose' | 'code'

/** A top-level block of the source, from its first character to its last. */
export interface Block {
  kind: Kind
  from: number
  to: number
  list?: boolean
}

/** A pull quote as the source writes it: its opening tag's attributes, its
 * words and the block it stands in. */
interface Pull {
  attrs: string
  words: string
  block: number
}

const BANDS = new Set(['Hero', 'Band'])
// what counts towards a pull quote's distance from its words
const READ = new Set<Kind>(['prose', 'section', 'code'])

/** Where an opening tag that starts at `from` ends: its closing `>`, past
 * any quoted value or braced expression. */
export function close(src: string, from: number) {
  let depth = 0
  let quote = ''
  for (let i = from; i < src.length; i++) {
    const c = src[i]
    if (quote) {
      if (c === quote) {
        quote = ''
      }
    } else if (c === '"' || c === "'") {
      quote = c
    } else if (c === '{') {
      depth++
    } else if (c === '}') {
      depth--
    } else if (c === '>' && depth === 0) {
      return i
    }
  }
  return src.length
}

/** Where the element `name` opening at `from` ends, past its closing tag
 * and any of the same name it holds. */
function elementEnd(src: string, from: number, name: string) {
  const end = close(src, from + 1 + name.length)
  if (src[end - 1] === '/') {
    return end + 1
  }
  const tag = new RegExp(`<(/?)${name}(?=[\\s/>])`, 'g')
  tag.lastIndex = end + 1
  let depth = 1
  for (let m = tag.exec(src); m; m = tag.exec(src)) {
    const e = close(src, m.index + m[0].length)
    if (m[1]) {
      depth--
      if (depth === 0) {
        return e + 1
      }
    } else if (src[e - 1] !== '/') {
      depth++
    }
    tag.lastIndex = e + 1
  }
  return src.length
}

const lineEnd = (src: string, at: number) => {
  const n = src.indexOf('\n', at)
  return n < 0 ? src.length : n
}

const blank = (line: string) => line.trim() === ''

/** Where a braced expression starting at `from` ends, past its `}`. */
function braceEnd(src: string, from: number) {
  let depth = 0
  for (let i = from; i < src.length; i++) {
    if (src[i] === '{') {
      depth++
    } else if (src[i] === '}') {
      depth--
      if (depth === 0) {
        return i + 1
      }
    }
  }
  return src.length
}

/** The source's top-level blocks, in order: past its frontmatter, and
 * leaving out what renders nothing, its comments, expressions and
 * imports. A list's items, and what is indented under them, are one
 * block. */
export function blocks(src: string): Block[] {
  const out: Block[] = []
  let i = 0
  const front = src.match(/^(\+\+\+|---)\r?\n[\s\S]*?\r?\n\1[^\S\r\n]*(\r?\n|$)/)
  if (front) {
    i = front[0].length
  }
  while (i < src.length) {
    const end = lineEnd(src, i)
    const line = src.slice(i, end)
    if (blank(line)) {
      i = end + 1
      continue
    }
    const fence = line.match(/^\s*(`{3,}|~{3,})/)
    if (fence) {
      const shut = new RegExp(`^\\s*${fence[1][0]}{${fence[1].length},}\\s*$`, 'm')
      const rest = src.slice(end + 1)
      const m = rest.match(shut)
      const to = m ? end + 1 + m.index! + m[0].length : src.length
      out.push({ kind: 'code', from: i, to })
      i = to
      continue
    }
    if (line.startsWith('{')) {
      i = braceEnd(src, i)
      continue
    }
    if (/^(import|export)\s/.test(line)) {
      while (i < src.length && !blank(src.slice(i, lineEnd(src, i)))) {
        i = lineEnd(src, i) + 1
      }
      continue
    }
    if (/^#{1,6}\s/.test(line)) {
      out.push({ kind: 'heading', from: i, to: end })
      i = end + 1
      continue
    }
    const jsx = line.match(/^<([A-Z][\w.]*)(?=[\s/>]|$)/)
    if (jsx) {
      const to = elementEnd(src, i, jsx[1])
      // an element is a block of its own where nothing follows it on its
      // line; otherwise it opens a paragraph
      if (blank(src.slice(to, lineEnd(src, to)))) {
        const name = jsx[1]
        const kind: Kind = BANDS.has(name) ? 'band' : name === 'Section' ? 'section' : name === 'Aside' ? 'aside' : 'prose'
        out.push({ kind, from: i, to })
        i = to
        continue
      }
    }
    // a paragraph, a list or a quote: to the next blank line or heading
    let to = end
    let j = end + 1
    while (j < src.length) {
      const e = lineEnd(src, j)
      const next = src.slice(j, e)
      if (blank(next) || /^#{1,6}\s/.test(next)) {
        break
      }
      to = e
      j = e + 1
    }
    const list = /^\s*([-*+]|\d+[.)])\s/.test(line)
    const prev = out.at(-1)
    if (prev?.list && (list || /^\s/.test(line))) {
      prev.to = to
    } else {
      out.push({ kind: 'prose', from: i, to, list })
    }
    i = to + 1
  }
  return out
}

/** Every pull quote of the source, in order, with the block it stands in. */
function pulls(src: string, bs: Block[]): Pull[] {
  const out: Pull[] = []
  bs.forEach((b, n) => {
    if (b.kind === 'code') {
      return
    }
    const text = src.slice(b.from, b.to)
    const tag = /<PullQuote(?=[\s/>])/g
    for (const m of text.matchAll(tag)) {
      const at = b.from + m.index
      const end = close(src, at + m[0].length)
      const attrs = src.slice(at + m[0].length, end).trim()
      const shut = src.indexOf('</PullQuote>', end)
      if (src[end - 1] === '/' || shut < 0) {
        throw unworded(attrs)
      }
      out.push({ attrs, words: src.slice(end + 1, shut).trim(), block: n })
    }
  })
  return out
}

const given = (attrs: string, attr: string) => new RegExp(`(^|\\s)${attr}(?=[\\s=/>]|$)`).test(attrs)
// a pull quote named in a message by its first words
const named = (words: string) => (words.length > 60 ? `${words.slice(0, 60)}…` : words)

const headed = (words: string) =>
  new Error(`the pull quote "${named(words)}" names a heading, which a pull quote does not print: drop it, or write cite="…" where the words are another's`)
const unworded = (attrs: string) =>
  new Error(`the pull quote <PullQuote ${attrs}> holds no words: wrap the words it pulls, <PullQuote …>…</PullQuote>`)
const unplaced = (words: string) =>
  new Error(`the pull quote "${named(words)}" finds no place for its band clear of a band: write more prose around it, or move it`)

/** The slot, a boundary before block `k` (`k` the count of blocks for the
 * end), where the band of the pull quote standing in block `s` goes, and
 * whether it is the last resort. Its rule (index.md, pull quotes): never
 * first, never last, so a band never closes the page as its own words
 * should, never beside a band or a slot already taken, never before an
 * aside, which belongs to the paragraph before it; ideally not right
 * after a heading, with two blocks of reading between it and its words.
 * It prefers, in turn: before its words in its own section, nearest
 * them; after them in its section, nearest; before or after them in
 * another, nearest, before on a tie; and, last, the end of its section
 * where a later section follows, or right after its words. */
export function slot(bs: Block[], s: number, taken: Set<number>) {
  const n = bs.length
  const kind = (k: number) => (k < n ? bs[k].kind : undefined)
  const clear = (k: number) => k >= 1 && k < n && !taken.has(k) && kind(k - 1) !== 'band' && kind(k) !== 'band' && kind(k) !== 'aside'
  const fine = (k: number) => clear(k) && kind(k - 1) !== 'heading'
  const span = (lo: number, hi: number) => bs.slice(lo, hi)
  const read = (lo: number, hi: number) => span(lo, hi).filter((b) => READ.has(b.kind)).length
  const within = (lo: number, hi: number) => !span(lo, hi).some((b) => b.kind === 'heading')
  const ks = Array.from({ length: n }, (_, i) => i + 1)
  const before = ks.filter((k) => k <= s && fine(k) && read(k, s) >= 2)
  const after = ks.filter((k) => k > s && fine(k) && read(s + 1, k) >= 2)
  const own = before.filter((k) => within(k, s))
  if (own.length) {
    return { at: Math.max(...own), last: false }
  }
  const later = after.filter((k) => within(s + 1, k))
  if (later.length) {
    return { at: Math.min(...later), last: false }
  }
  const away = (k: number) => (k <= s ? s - k : k - s - 1)
  const any = [...before, ...after].sort((a, b) => away(a) - away(b) || a - b)
  if (any.length) {
    return { at: any[0], last: false }
  }
  const next = bs.findIndex((b, i) => i > s && b.kind === 'heading')
  const last = [next < 0 ? n : next, s + 1].find(clear)
  return last === undefined ? undefined : { at: last, last: true }
}

/** The source with a band placed for each of its pull quotes, in the order
 * they are written, each at a slot of its own; `warn` hears of one placed
 * by the last resort. */
export function pull(src: string, warn: (message: string) => void = console.warn) {
  if (!src.includes('<PullQuote')) {
    return src
  }
  const bs = blocks(src)
  const taken = new Set<number>()
  const placed: { at: number; band: string }[] = []
  for (const p of pulls(src, bs)) {
    if (given(p.attrs, 'heading')) {
      throw headed(p.words)
    }
    const s = slot(bs, p.block, taken)
    if (!s) {
      throw unplaced(p.words)
    }
    if (s.last) {
      warn(`the pull quote "${named(p.words)}" stands close to its words, with no slot two blocks from them clear of a band or a heading: write more prose around it, or move it`)
    }
    taken.add(s.at)
    // a band needs a diagram or an icon; a pull quote naming neither takes
    // the quotes
    const plate = given(p.attrs, 'icon') || given(p.attrs, 'diagram') ? '' : ' icon="quotes"'
    placed.push({ at: s.at, band: `<Band${p.attrs ? ` ${p.attrs}` : ''}${plate} quote>\n\n${p.words}\n\n</Band>` })
  }
  let out = src
  for (const { at, band } of placed.sort((a, b) => b.at - a.at)) {
    if (at < bs.length) {
      const from = bs[at].from
      out = `${out.slice(0, from)}${band}\n\n${out.slice(from)}`
    } else {
      out = `${out.replace(/\s*$/, '')}\n\n${band}\n`
    }
  }
  return out
}
