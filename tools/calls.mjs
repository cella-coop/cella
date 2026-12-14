// calls: a listed slice's calls take and return arrays (architecture.md,
// "Plural calls"). Each command its models/actions.ts declares names
// `atomic` on its label, `true`, `false` or `'caller'`, and its api's
// function of that verb, `<verb>` for its own entity and `<verb><Entity>`
// for another, as `saveBody` saves a body, takes a list as its first
// argument and answers a call's result, `{ applied, refused, entry }`, as
// the compiler sees it. A slice joins the list once its calls are plural,
// and the list only grows.

import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { home } from './layers.mjs'

export const PLURAL = ['apps/org/feats/bill', 'apps/org/feats/expense', 'apps/org/feats/invoice', 'apps/org/feats/payslip']

// The values `atomic` takes.
const ATOMIC = [true, false, 'caller']

// The api function a command's op names: its verb, and its entity after
// it where that is not the feat's own.
export const fn = (op) => {
  const [feat, entity, verb] = op.split(':')
  return entity === feat ? verb : `${verb}${entity[0].toUpperCase()}${entity.slice(1)}`
}

// Each label naming no `atomic`, or one of another value.
export function unatomic(labels) {
  return labels.filter((l) => !ATOMIC.includes(l.atomic)).map((l) => `${l.file}: ${l.op} declares ${l.atomic === undefined ? 'no atomic' : `atomic ${JSON.stringify(l.atomic)}`}: a listed slice's command declares atomic true, false or 'caller' on its label (architecture.md, "Plural calls")`)
}

// Each command whose api function is missing, takes one item first, or
// answers no call's result, read from the api module `api` by the
// compiler, under the repository's tsconfig where it has one.
export function unplural(repo, api, ops, where = api) {
  const ts = createRequire(import.meta.url)('typescript')
  const config = existsSync(join(repo, 'tsconfig.json')) ? ts.readConfigFile(join(repo, 'tsconfig.json'), ts.sys.readFile).config : {}
  const options = ts.parseJsonConfigFileContent(config ?? {}, ts.sys, repo).options
  const program = ts.createProgram([api], { ...options, noEmit: true })
  const checker = program.getTypeChecker()
  const source = program.getSourceFile(api)
  const module = source && checker.getSymbolAtLocation(source)
  const exported = new Map((module ? checker.getExportsOfModule(module) : []).map((s) => [s.getName(), s]))
  const out = []
  for (const op of ops) {
    const name = fn(op)
    const symbol = exported.get(name)
    if (!symbol) {
      out.push(`${where}: ${op} has no function ${name} in its api, which a listed slice's command is called by`)
      continue
    }
    const type = checker.getTypeOfSymbolAtLocation(symbol, source)
    const signatures = type.getCallSignatures()
    if (!signatures.length) {
      out.push(`${where}: ${name}, ${op}'s, is no function`)
      continue
    }
    for (const s of signatures) {
      const first = s.getParameters()[0]
      const taken = first && checker.getTypeOfSymbolAtLocation(first, source)
      if (!taken || !(checker.isArrayType(taken) || checker.isTupleType(taken))) {
        out.push(`${where}: ${name}, ${op}'s, takes ${taken ? checker.typeToString(taken) : 'nothing'} first, not a list of items: a listed slice's calls take arrays (architecture.md, "Plural calls")`)
      }
      const answered = checker.getAwaitedType(s.getReturnType()) ?? s.getReturnType()
      const props = new Set(checker.getPropertiesOfType(answered).map((p) => p.getName()))
      const missing = ['applied', 'refused', 'entry'].filter((p) => !props.has(p))
      const listed = ['applied', 'refused'].every((p) => {
        const prop = answered.getProperty(p)
        const t = prop && checker.getTypeOfSymbolAtLocation(prop, source)
        return t && checker.isArrayType(t)
      })
      if (missing.length || !listed) {
        out.push(`${where}: ${name}, ${op}'s, answers ${checker.typeToString(answered)}, not a call's result, { applied, refused, entry }, its applied and refused lists: a listed slice's calls return arrays (architecture.md, "Plural calls")`)
      }
    }
  }
  return out
}

// What each listed slice declares and its api answers.
export async function plural(repo, listed = PLURAL) {
  const out = []
  for (const dir of listed) {
    const root = join(repo, dir)
    const file = join(root, home(root, 'models'), 'actions.ts')
    const { actions } = await import(pathToFileURL(file).href)
    const labels = Object.entries(actions ?? {}).map(([op, l]) => ({ op, atomic: l.atomic, file: join(dir, home(root, 'models'), 'actions.ts') }))
    out.push(...unatomic(labels))
    const api = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).exports?.['./api']
    if (!api) {
      out.push(`${dir}: exports no ./api, which a listed slice's calls are`)
      continue
    }
    out.push(...unplural(repo, join(root, api), labels.map((l) => l.op), join(dir, dirname(api))))
  }
  return out
}
