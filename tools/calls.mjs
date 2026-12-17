// calls: a listed slice's calls take and return arrays (architecture.md,
// "Plural calls"). Each command its models/actions.ts declares names
// `atomic` on its label, `true`, `false` or `'caller'`, and its api's
// function of that verb, `<verb>` for its own entity and `<verb><Entity>`
// for another, as `saveBody` saves a body, a hyphenated verb's later
// words after the entity, as `saveBodyPeriod` saves a period's body, one
// repeating the entity named once, as report's `save-body` is
// `saveBody`, takes a list as its first argument and answers a call's
// result, `{ applied, refused, entry }`, as the compiler sees it. A
// command its own handlers never name that a graft's handlers write is
// that graft's call, held once the graft is listed, a reaction's write
// among them; and a listed graft's
// api answers for each command of a feat it joins that its slice serves
// in the feat's place, its handlers writing it, as bill-transaction's
// `approve` replaces bill's. A slice joins the list once its calls are
// plural, and the list only grows.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { home } from './layers.mjs'

export const PLURAL = ['apps/org/core/feats/analytics', 'apps/org/core/feats/blob', 'apps/org/core/feats/circle', 'apps/org/core/feats/field', 'apps/org/core/feats/person', 'apps/org/core/feats/policy', 'apps/org/core/grafts/circle-person', 'apps/org/core/grafts/circle-policy', 'apps/org/feats/account', 'apps/org/feats/bill', 'apps/org/feats/contact', 'apps/org/feats/document', 'apps/org/feats/employment', 'apps/org/feats/expense', 'apps/org/feats/file', 'apps/org/feats/import', 'apps/org/feats/invoice', 'apps/org/feats/meeting', 'apps/org/feats/membership', 'apps/org/feats/motion', 'apps/org/feats/payslip', 'apps/org/feats/project', 'apps/org/feats/report', 'apps/org/feats/returns', 'apps/org/feats/task', 'apps/org/feats/timesheet', 'apps/org/feats/transaction', 'apps/org/grafts/account-membership', 'apps/org/grafts/account-membership-payslip-transaction', 'apps/org/grafts/account-membership-returns', 'apps/org/grafts/account-membership-returns-transaction', 'apps/org/grafts/account-membership-transaction', 'apps/org/grafts/account-motion', 'apps/org/grafts/account-returns', 'apps/org/grafts/account-transaction', 'apps/org/grafts/bill-transaction', 'apps/org/grafts/contact-invoice', 'apps/org/grafts/contact-project', 'apps/org/grafts/document-meeting', 'apps/org/grafts/document-membership', 'apps/org/grafts/document-motion', 'apps/org/grafts/employment-membership', 'apps/org/grafts/employment-membership-motion', 'apps/org/grafts/employment-payslip', 'apps/org/grafts/employment-project-timesheet', 'apps/org/grafts/employment-timesheet', 'apps/org/grafts/expense-file', 'apps/org/grafts/expense-membership', 'apps/org/grafts/expense-project', 'apps/org/grafts/expense-transaction', 'apps/org/grafts/invoice-project', 'apps/org/grafts/invoice-transaction', 'apps/org/grafts/meeting-membership', 'apps/org/grafts/meeting-motion', 'apps/org/grafts/membership-motion', 'apps/org/grafts/membership-payslip', 'apps/org/grafts/membership-project', 'apps/org/grafts/membership-task', 'apps/org/grafts/membership-timesheet', 'apps/org/grafts/motion-returns', 'apps/org/grafts/payslip-returns', 'apps/org/grafts/payslip-timesheet', 'apps/org/grafts/payslip-transaction', 'apps/org/grafts/project-task', 'apps/org/grafts/project-timesheet', 'apps/org/grafts/returns-timesheet', 'apps/org/grafts/returns-transaction']

// The values `atomic` takes.
const ATOMIC = [true, false, 'caller']

const upper = (w) => `${w[0].toUpperCase()}${w.slice(1)}`

// The api function a command's op names: its verb's first word, its
// entity after it where that is not the feat's own, then the verb's
// later words, but one repeating the entity, which is named once.
export const fn = (op) => {
  const [feat, entity, verb] = op.split(':')
  const [first, ...later] = verb.split('-')
  const own = entity === feat
  return first + [...(own ? [] : [entity]), ...later.filter((w) => own || w !== entity)].map(upper).join('')
}

// The TypeScript under `dir`, each file's text, but its tests'.
function sources(dir) {
  if (!existsSync(dir)) {
    return []
  }
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) {
      return e.name === 'node_modules' || e.name === '_tests' ? [] : sources(path)
    }
    return e.name.endsWith('.ts') ? [readFileSync(path, 'utf8')] : []
  })
}

// Whether any of `texts` names `op` as a string.
const naming = (texts, op) => texts.some((t) => t.includes(`'${op}'`))

// The ops of `ops` a graft writes: the slice's own handlers, under
// `handlers`, name none, and a handler of a graft under `grafts` names
// each.
export function grafted(handlers, grafts, ops) {
  const own = sources(handlers)
  const theirs = existsSync(grafts)
    ? readdirSync(grafts, { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => {
      const dir = join(grafts, e.name)
      return sources(join(dir, home(dir, 'handlers')))
    })
    : []
  return ops.filter((op) => !naming(own, op) && naming(theirs, op))
}

// The ops of `ops`, a feat's the graft at `root` joins, that the graft
// serves in the feat's place: its slice's api names each as the action it
// serves, `plural('<op>'` or `action('<op>'`, and its handlers write it.
export function replaced(root, ops) {
  const api = sources(join(root, home(root, 'api')))
  const own = sources(join(root, home(root, 'handlers')))
  return ops.filter((op) => naming(own, op) && api.some((t) => t.includes(`plural('${op}'`) || t.includes(`action('${op}'`)))
}

// The ops of `ops`, a feat's at `owner` the graft at `root` joins, that
// are the graft's call: the feat's own handlers name none, and the
// graft's handlers name each, a reaction's write among them, as
// account-membership-transaction's subscription follows an admission.
export function written(root, owner, ops) {
  const theirs = sources(join(owner, home(owner, 'handlers')))
  const own = sources(join(root, home(root, 'handlers')))
  return ops.filter((op) => !naming(theirs, op) && naming(own, op))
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
    // A graft that only serves its feats' commands declares none of its own.
    const { actions } = existsSync(file) ? await import(pathToFileURL(file).href) : { actions: {} }
    const labels = Object.entries(actions ?? {}).map(([op, l]) => ({ op, atomic: l.atomic, file: join(dir, home(root, 'models'), 'actions.ts') }))
    out.push(...unatomic(labels))
    const api = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).exports?.['./api']
    // A slice exporting no ./api and declaring no command, whose rules and
    // guards are its SQL alone, has no call to hold.
    if (!api && !labels.length) {
      continue
    }
    if (!api) {
      out.push(`${dir}: exports no ./api, which a listed slice's calls are`)
      continue
    }
    // A command a graft writes is its call, held once the graft is listed.
    const theirs = grafted(join(root, home(root, 'handlers')), join(dirname(dirname(root)), 'grafts'), labels.map((l) => l.op))
    // A graft's api answers for the commands of the feats it joins that
    // it serves in their place, each atomic as its feat's label declares.
    const served = []
    if (basename(dirname(root)) === 'grafts') {
      for (const feat of basename(root).split('-')) {
        const owner = join(dirname(dirname(root)), 'feats', feat)
        const declared = join(owner, home(owner, 'models'), 'actions.ts')
        if (existsSync(declared)) {
          const ops = Object.keys((await import(pathToFileURL(declared).href)).actions ?? {})
          served.push(...replaced(root, ops), ...written(root, owner, ops))
        }
      }
    }
    out.push(...unplural(repo, join(root, api), [...new Set([...labels.map((l) => l.op).filter((op) => !theirs.includes(op)), ...served])], join(dir, dirname(api))))
  }
  return out
}
