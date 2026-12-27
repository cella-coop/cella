// XML as much as a standard's documents need, by hand with no dependency:
// an element written with its attributes and children, its text escaped;
// and a document read into its elements, each named by its local name, its
// namespace prefix dropped, since a standard's names are unique within it.
// Comments, processing instructions, a doctype and CDATA are read;
// anything malformed is refused with where.

export interface Element {
  name: string
  attrs: Record<string, string>
  children: Element[]
  text: string
  // The namespace of its name, where it declares it itself.
  namespace?: string
}

const escaped = (s: string, attr = false) => {
  const t = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return attr ? t.replace(/"/g, '&quot;') : t
}

// An element to write: its qualified name, its attributes, and its
// children or its text; a child that is null or undefined is left out.
export type Node = { name: string; attrs?: Record<string, string>; children?: (Node | null | undefined)[]; text?: string }

// A node and its children, as a document with its declaration, indented by
// two spaces.
export function write(root: Node): string {
  const out: string[] = ['<?xml version="1.0" encoding="UTF-8"?>']
  const walk = (n: Node, depth: number) => {
    const pad = '  '.repeat(depth)
    const attrs = Object.entries(n.attrs ?? {})
      .map(([k, v]) => ` ${k}="${escaped(v, true)}"`)
      .join('')
    const kids = (n.children ?? []).filter((c): c is Node => !!c)
    if (kids.length) {
      out.push(`${pad}<${n.name}${attrs}>`)
      for (const k of kids) {
        walk(k, depth + 1)
      }
      out.push(`${pad}</${n.name}>`)
    } else {
      out.push(`${pad}<${n.name}${attrs}>${escaped(n.text ?? '')}</${n.name}>`)
    }
  }
  walk(root, 0)
  return `${out.join('\n')}\n`
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const unescaped = (s: string) =>
  s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (whole, e: string) => {
    if (e.startsWith('#x')) {
      return String.fromCodePoint(Number.parseInt(e.slice(2), 16))
    }
    if (e.startsWith('#')) {
      return String.fromCodePoint(Number.parseInt(e.slice(1), 10))
    }
    const named = entities[e]
    if (named === undefined) {
      throw new Error(`the entity ${whole} is not XML's`)
    }
    return named
  })

const local = (qualified: string) => qualified.slice(qualified.indexOf(':') + 1)

// A document's root element, read; refused where it is not well formed.
export function read(text: string): Element {
  let i = 0
  const s = text.replace(/^﻿/, '')
  const fail = (why: string): never => {
    const line = s.slice(0, i).split('\n').length
    throw new Error(`the XML is malformed at line ${line}: ${why}`)
  }
  const skip = () => {
    for (;;) {
      while (i < s.length && /\s/.test(s[i])) {
        i++
      }
      if (s.startsWith('<?', i)) {
        const end = s.indexOf('?>', i)
        i = end === -1 ? fail('a declaration is not closed') : end + 2
      } else if (s.startsWith('<!--', i)) {
        const end = s.indexOf('-->', i)
        i = end === -1 ? fail('a comment is not closed') : end + 3
      } else if (s.startsWith('<!DOCTYPE', i)) {
        const end = s.indexOf('>', i)
        i = end === -1 ? fail('a doctype is not closed') : end + 1
      } else {
        return
      }
    }
  }
  const element = (): Element => {
    const open = /^<([A-Za-z_][\w.:-]*)/.exec(s.slice(i, i + 200))
    if (!open) {
      fail('an element was expected')
    }
    const qualified = (open as RegExpExecArray)[1]
    i += (open as RegExpExecArray)[0].length
    const attrs: Record<string, string> = {}
    const declared: Record<string, string> = {}
    // The element as read, with the namespace of its name where it
    // declares that namespace itself, as a document's root does.
    const made = (children: Element[], text: string): Element => {
      const prefix = qualified.includes(':') ? qualified.slice(0, qualified.indexOf(':')) : ''
      const namespace = declared[prefix ? `xmlns:${prefix}` : 'xmlns']
      return { name: local(qualified), attrs, children, text, ...(namespace === undefined ? {} : { namespace }) }
    }
    for (;;) {
      while (/\s/.test(s[i] ?? '')) {
        i++
      }
      if (s.startsWith('/>', i)) {
        i += 2
        return made([], '')
      }
      if (s[i] === '>') {
        i++
        break
      }
      const a = /^([A-Za-z_][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/.exec(s.slice(i))
      if (!a) {
        fail(`an attribute of ${qualified} is malformed`)
      }
      const m = a as RegExpExecArray
      attrs[local(m[1])] = unescaped(m[3] ?? m[4] ?? '')
      if (m[1] === 'xmlns' || m[1].startsWith('xmlns:')) {
        declared[m[1]] = attrs[local(m[1])]
      }
      i += m[0].length
    }
    const children: Element[] = []
    let text = ''
    for (;;) {
      if (i >= s.length) {
        fail(`${qualified} is not closed`)
      }
      if (s.startsWith('</', i)) {
        const end = s.indexOf('>', i)
        const name = s.slice(i + 2, end).trim()
        if (name !== qualified) {
          fail(`${qualified} is closed by ${name}`)
        }
        i = end + 1
        return made(children, children.length ? text.trim() : text)
      }
      if (s.startsWith('<!--', i)) {
        const end = s.indexOf('-->', i)
        i = end === -1 ? fail('a comment is not closed') : end + 3
      } else if (s.startsWith('<![CDATA[', i)) {
        const end = s.indexOf(']]>', i)
        if (end === -1) {
          fail('a CDATA section is not closed')
        }
        text += s.slice(i + 9, end)
        i = end + 3
      } else if (s[i] === '<') {
        children.push(element())
      } else {
        const end = s.indexOf('<', i)
        text += unescaped(s.slice(i, end === -1 ? s.length : end))
        i = end === -1 ? s.length : end
      }
    }
  }
  skip()
  const root = element()
  skip()
  if (i < s.length) {
    fail('there is more after its root element')
  }
  return root
}

// The first child of `e` by each local name in turn, or undefined.
export function at(e: Element | undefined, ...path: string[]): Element | undefined {
  let here = e
  for (const name of path) {
    here = here?.children.find((c) => c.name === name)
  }
  return here
}

// Every child of `e` by its local name.
export const all = (e: Element | undefined, name: string): Element[] => e?.children.filter((c) => c.name === name) ?? []

// The text at a path under `e`, or undefined where nothing is there.
export const text = (e: Element | undefined, ...path: string[]): string | undefined => at(e, ...path)?.text
