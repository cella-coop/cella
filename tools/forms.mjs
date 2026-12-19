// forms: a command's form reads only the fields it declares
// (architecture.md, "Rest"), every slice's: core's feats and grafts, feats
// and grafts. Every action a slice's server mounts, on its collections,
// its extensions and its settings pages, declares its form's fields as
// data beside its reader, each by its name and its kind, `@cella/org-db`'s
// `FormFields`, so the description names them and the cli lists them as
// flags; and every form read in the
// slice's TypeScript, outside its `_tests/`, `form.get`, `form.all` or
// `form.file` of a name written out, names a field one of its actions
// declares, or a declaration its api exports beside a reader another
// slice's action calls, as field's socket reader is. A name built at run
// time no tool sees: the form its reader
// is handed refuses it as it runs (`declared` in `@cella/org-db`), and so
// does it a read of a field another action of the slice declares. A new
// slice is held from its first commit.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tree } from './calls.mjs'
import { home } from './layers.mjs'
import { FIELD_KINDS } from '../apps/org/core/libs/db/ts/src/slice.ts'

// The kinds a field takes, as `@cella/org-db` declares them.
const KINDS = FIELD_KINDS

// Whether `x` is a slice's server side: a name, and collections,
// extensions or settings pages.
const isSlice = (x) => !!x && typeof x === 'object' && typeof x.name === 'string' && ['collections', 'extends', 'settings'].some((k) => x[k] && typeof x[k] === 'object')

// Every action the slices among `exported`, an api module's exports,
// mount, each by where it is mounted, `<slice> <collection>.<write>`: its
// own slice's and a part's, a namespace's `slice`, as the registry mounts
// `circles.slice`. A slice its api makes of a port, as report's of the
// analytics shell's, is made of none, since only its actions are read.
export function mounted(exported) {
  const parts = Object.values(exported).flatMap((x) => (x && typeof x === 'object' && !isSlice(x) && isSlice(x.slice) ? [x.slice] : []))
  const slices = Object.values(exported).concat(parts).flatMap((x) => {
    if (typeof x === 'function' && x.name === 'slice') {
      try {
        return [x({})]
      } catch {
        return []
      }
    }
    return [x]
  }).filter(isSlice)
  return slices.flatMap((s) =>
    ['collections', 'extends', 'settings'].flatMap((k) =>
      Object.entries(s[k] ?? {}).flatMap(([name, c]) => Object.entries(c?.actions ?? {}).map(([write, action]) => ({ where: `${s.name} ${name}.${write}`, action }))),
    ),
  )
}

// Whether `x` is a declaration of a form's fields: an object of fields,
// each by its kind.
const isFields = (x) => !!x && typeof x === 'object' && !Array.isArray(x) && Object.values(x).length > 0 && Object.values(x).every((f) => f && typeof f === 'object' && typeof f.kind === 'string')

// Every declaration of a form's fields an api module exports beside a
// reader another slice's action calls, at its top or in a namespace it
// exports, as expense's `forms.captured`, each as an action declaring
// them, by where it is exported.
export function offered(exported) {
  return Object.entries(exported).flatMap(([name, x]) => {
    if (isFields(x)) {
      return [{ where: name, action: { fields: x } }]
    }
    return x && typeof x === 'object' && !isSlice(x) ? Object.entries(x).filter(([, y]) => isFields(y)).map(([inner, y]) => ({ where: `${name}.${inner}`, action: { fields: y } })) : []
  })
}

// Each of `actions` declaring no fields, a field of no kind it takes, or
// money naming no currency, `base` or a field it declares.
export function undeclared(dir, actions) {
  const out = []
  for (const { where, action } of actions) {
    if (!action.fields || typeof action.fields !== 'object') {
      out.push(`${dir}: ${where}, ${action.op}, declares no fields: a command's form declares the fields it reads, as its action's last argument (architecture.md, "Rest")`)
      continue
    }
    for (const [name, f] of Object.entries(action.fields)) {
      if (!KINDS.includes(f?.kind)) {
        out.push(`${dir}: ${where}, ${action.op}, declares ${name} of the kind ${JSON.stringify(f?.kind)}, which is none of ${KINDS.join(', ')}`)
      } else if (f.kind === 'money' && f.currency !== 'base' && !action.fields[f.currency]) {
        out.push(`${dir}: ${where}, ${action.op}, declares the money ${name} with no currency it is typed in: give it currency, 'base' or the field that carries it (architecture.md, "Money")`)
      }
    }
  }
  return out
}

// A form read of a name written out: `form.get('x')`, `form.all("x")`,
// `form.file('x')`.
const READ = /\bform\.(get|all|file)\(\s*(['"])([^'"]+)\2\s*\)/g

// Each form read in `text`, the file at `file`, of a name written out:
// the name, how it reads it and its line.
export function reads(file, text) {
  return [...text.matchAll(READ)].map((m) => ({ file, line: text.slice(0, m.index).split('\n').length, how: m[1], name: m[3] }))
}

// The TypeScript under `dir`, each file by its path from `repo`, but its
// tests'.
function sources(repo, dir) {
  const at = join(repo, dir)
  if (!existsSync(at)) {
    return []
  }
  return readdirSync(at, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) {
      return e.name === 'node_modules' || e.name === '_tests' ? [] : sources(repo, path)
    }
    return e.name.endsWith('.ts') ? [path] : []
  })
}

// Each of `read` naming a field no action of `actions` declares, or a
// file read of a text field and a text read of a file; a name its
// family declares, `<family>.*`, is declared.
export function unread(read, actions) {
  const kinds = new Map()
  for (const { action } of actions) {
    for (const [name, f] of Object.entries(action.fields ?? {})) {
      kinds.set(name, [...(kinds.get(name) ?? []), f?.kind])
    }
  }
  const out = []
  for (const r of read) {
    const dot = r.name.indexOf('.')
    const known = kinds.get(r.name) ?? (dot > 0 ? kinds.get(`${r.name.slice(0, dot)}.*`) : undefined)
    if (!known) {
      out.push(`${r.file}:${r.line}: form.${r.how}('${r.name}') reads a field no action of its slice declares; declare it beside its reader (architecture.md, "Rest")`)
    } else if (r.how === 'file' ? !known.includes('file') : !known.some((k) => k !== 'file')) {
      out.push(`${r.file}:${r.line}: form.${r.how}('${r.name}') reads ${r.name} as ${r.how === 'file' ? 'a file' : 'a text'}, and its slice declares it ${known.join(' or ')}`)
    }
  }
  return out
}

// What is wrong with the forms of the slice at `dir`: an action of its
// declaring no fields, and a read of a field neither its actions nor the
// declarations its api exports declare.
export async function forms(repo, dir) {
  const root = join(repo, dir)
  if (!existsSync(join(root, 'package.json'))) {
    return []
  }
  const api = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).exports?.['./api']
  const exported = api ? await import(pathToFileURL(join(root, api)).href) : {}
  const actions = mounted(exported)
  const read = sources(repo, join(dir, home(root, 'api'))).concat(sources(repo, join(dir, home(root, 'handlers')))).flatMap((f) => reads(f, readFileSync(join(repo, f), 'utf8')))
  return [...undeclared(dir, actions), ...unread(read, [...actions, ...offered(exported)])]
}

// Every slice of the tree held to declare its forms' fields: answers the
// refusals and how many slices are held.
export async function check(repo) {
  const held = tree(repo)
  const errors = []
  for (const dir of held) {
    errors.push(...(await forms(repo, dir)))
  }
  return { errors, held: held.length }
}
