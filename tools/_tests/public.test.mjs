// Public contracts only expand: an op another slice guards on, runs or
// reacts to is marked public by its feat, and each public op's request,
// as the compiler sees it, is fingerprinted member by member. The check
// refuses an op others reach that its feat leaves unmarked, a mark
// outside the op's feat, a public op nothing reads, and a recorded member
// gone or changed, a named type's member too; a new member is an
// expansion, which the check asks to record and writing records.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { compare, fingerprint } from '../public.mjs'

const tool = new URL('../public.mjs', import.meta.url).pathname

// A throwaway tree: the feat task, whose `create` takes a `New`, and a
// graft task-report that guards on it, runs `task:task:close` and reacts
// to `task:task:assign`.
function tree({ marks = "'task:task:create', 'task:task:close', 'task:task:assign'", fresh = 'title: string; due?: string', graft = '' } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-public-'))
  const write = (path, text) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  for (const dir of ['apps/org/feats/task', 'apps/org/grafts/report-task']) {
    write(`${dir}/package.json`, JSON.stringify({ name: dir, exports: { './api': './server/api/index.ts' } }))
  }
  write('apps/org/app.toml', 'name = "org"\n')
  for (const f of ['task', 'report']) {
    write(`apps/org/feats/${f}/feat.toml`, `name = "${f}"\n`)
  }
  write('tsconfig.json', JSON.stringify({ compilerOptions: { strict: true, noEmit: true, allowImportingTsExtensions: true, module: 'esnext', moduleResolution: 'bundler' } }))
  write(
    'apps/org/feats/task/server/api/index.ts',
    `export type Out<O extends string, R> = Promise<{ op: O; r: R }>
export function command<I>(op: string, input: (f: unknown) => I, handler: (i: I, d: unknown) => Promise<unknown>) { return { op, input, handler } }
export interface New { ${fresh} }
export async function create(input: New, deps: unknown): Out<'task:task:create', number> { return { op: 'task:task:create', r: 1 } }
export async function close(input: { task: string }, deps: unknown): Out<'task:task:close', number> { return { op: 'task:task:close', r: 1 } }
export const assigning = (who: string) => ({ op: 'task:task:assign' as const, request: { task: 't', who } })
export const slice = { name: 'task', public: [${marks}], collections: { task: { actions: { create: command('task:task:create', () => ({}) as New, create) } } } }
`,
  )
  write(
    'apps/org/grafts/report-task/server/api/index.ts',
    `import { command, close } from '../../../../feats/task/server/api/index.ts'
export const slice = { name: 'report-task', on: { 'task:task:assign': async () => {} }, extends: { task: { actions: { close: command('task:task:close', () => ({ task: '' }), close) } } } }
${graft}`,
  )
  write('apps/org/grafts/report-task/server/drivers/pg/001-report-task.sql', "INSERT INTO cella.guard (op, fn, owner) VALUES\n  ('task:task:create', 'report_task.creates(jsonb)', 'report-task');\n")
  return { repo, write }
}

const run = (repo, ...args) => spawnSync(process.execPath, [tool, ...args, repo], { encoding: 'utf8' })

test('every op others reach, marked by its feat, is fingerprinted member by member', async () => {
  const { repo } = tree()
  const { prints, problems } = await fingerprint(repo)
  assert.deepEqual(problems, [])
  assert.deepEqual(Object.keys(prints), ['task:task:assign', 'task:task:close', 'task:task:create'])
  assert.deepEqual(Object.keys(prints['task:task:create']), ['due', 'title'])
  assert.deepEqual(Object.keys(prints['task:task:assign']), ['task', 'who'])
})

test('an op another slice guards on, runs or reacts to, unmarked, is refused', async () => {
  const { repo } = tree({ marks: '' })
  const { problems } = await fingerprint(repo)
  assert.equal(problems.length, 3)
  assert.match(problems.join('\n'), /task:task:create is reached by others \(report-task guards on it\)/)
  assert.match(problems.join('\n'), /task:task:close is reached by others \(report-task runs it\)/)
  assert.match(problems.join('\n'), /task:task:assign is reached by others \(report-task reacts to it\)/)
})

test('a direct call of another feat’s handler is a run, and refused unmarked', async () => {
  const { repo } = tree({ marks: "'task:task:create', 'task:task:assign'", graft: "export const later = () => close({ task: '' }, null)\n" })
  const { problems } = await fingerprint(repo)
  assert.deepEqual(problems.map((p) => p.split(',')[0]), ['task:task:close is reached by others (report-task runs it)'])
  const unacted = tree({ marks: "'task:task:create', 'task:task:assign'", graft: "export const later = () => close({ task: '' }, null)\n" })
  unacted.write('apps/org/grafts/report-task/server/api/index.ts', readFileSync(join(unacted.repo, 'apps/org/grafts/report-task/server/api/index.ts'), 'utf8').replace(/, extends: .*\} \} \}/, ' }'))
  assert.match((await fingerprint(unacted.repo)).problems.join('\n'), /task:task:close is reached by others \(report-task runs it\)/)
})

test('a call of another feat’s write that forwards to its handler, bound to a port, is a run, and refused unmarked', async () => {
  const { repo, write } = tree({ marks: "'task:task:create', 'task:task:assign'" })
  write('apps/org/feats/task/server/handlers/close.ts', "import type { Out } from '../api/index.ts'\nexport async function shut(input: { task: string }, deps: unknown, port: unknown): Out<'task:task:close', number> { return { op: 'task:task:close', r: 1 } }\n")
  const file = join(repo, 'apps/org/feats/task/server/api/index.ts')
  write('apps/org/feats/task/server/api/index.ts', "import * as handlers from '../handlers/close.ts'\n" + readFileSync(file, 'utf8') + "export const closing = (input: { task: string }, deps: unknown) => handlers.shut(input, deps, null)\n")
  write('apps/org/grafts/report-task/server/api/index.ts', "import { closing } from '../../../../feats/task/server/api/index.ts'\nexport const later = () => closing({ task: '' }, null)\n")
  assert.deepEqual((await fingerprint(repo)).problems.map((p) => p.split(',')[0]), ['task:task:close is reached by others (report-task runs it)'])
})

test('a call of another feat’s write builder is a run, and refused unmarked', async () => {
  const { repo, write } = tree({ marks: "'task:task:create', 'task:task:close'" })
  write('apps/org/grafts/report-task/server/api/index.ts', `import { assigning } from '../../../../feats/task/server/api/index.ts'
export const later = () => assigning('ana')
`)
  assert.deepEqual((await fingerprint(repo)).problems.map((p) => p.split(',')[0]), ['task:task:assign is reached by others (report-task runs it)'])
})

test('a write builder choosing its op inline between two literals names both, and a call of it runs each', async () => {
  const { repo, write } = tree({ marks: "'task:task:create'" })
  const file = join(repo, 'apps/org/feats/task/server/api/index.ts')
  write('apps/org/feats/task/server/api/index.ts', readFileSync(file, 'utf8') + "export const choosing = (moved: boolean) => ({ op: (moved ? 'task:task:close' : 'task:task:assign') satisfies string, request: { task: 't', moved } })\n")
  write('apps/org/grafts/report-task/server/api/index.ts', "import { choosing } from '../../../../feats/task/server/api/index.ts'\nexport const later = () => choosing(true)\n")
  assert.deepEqual((await fingerprint(repo)).problems.map((p) => p.split(',')[0]).sort(), ['task:task:assign is reached by others (report-task runs it)', 'task:task:close is reached by others (report-task runs it)'])
})

test('a write builder choosing its op by a const it initializes so names both, and a parameter none', async () => {
  const { repo, write } = tree({ marks: "'task:task:create'" })
  const file = join(repo, 'apps/org/feats/task/server/api/index.ts')
  write('apps/org/feats/task/server/api/index.ts', readFileSync(file, 'utf8') + "export const choosing = (moved: boolean) => { const op = (moved ? 'task:task:close' : 'task:task:assign') satisfies string; return { op, request: { task: 't', moved } } }\nexport const passing = (op: 'task:task:done' | 'task:task:drop') => ({ op, request: { task: 't' } })\n")
  write('apps/org/grafts/report-task/server/api/index.ts', "import { choosing, passing } from '../../../../feats/task/server/api/index.ts'\nexport const later = () => [choosing(true), passing('task:task:done')]\n")
  assert.deepEqual((await fingerprint(repo)).problems.map((p) => p.split(',')[0]).sort(), ['task:task:assign is reached by others (report-task runs it)', 'task:task:close is reached by others (report-task runs it)'])
})

test('an optional tuple element fingerprints apart from one that may be undefined', async () => {
  const a = (await prints({ fresh: 'title: [string?]; due?: string' }))
  const b = (await prints({ fresh: 'title: [string | undefined]; due?: string' }))
  assert.notEqual(a['task:task:create'].title, b['task:task:create'].title)
})

test('a member holding bytes fingerprints the same whatever other files the program holds', async () => {
  const bytes = 'title: string; due?: Uint8Array'
  const a = (await prints({ fresh: bytes }))['task:task:create'].due
  const b = (await prints({ fresh: bytes, graft: 'export const more = Symbol("more")\nexport interface Many { a: Iterable<number>; b: AsyncIterable<string> }\n' }))['task:task:create'].due
  assert.equal(a, b)
})

test('a recursive request member, a Json, is fingerprinted, and a change to it still counts', async () => {
  const json = (leaf) => `title: string; due?: Json }\ntype Json = ${leaf} | boolean | null | Json[] | { [key: string]: Json }\nexport interface Unused {`
  const a = await fingerprint(tree({ fresh: json('string') }).repo)
  assert.deepEqual(a.problems, [])
  const b = await fingerprint(tree({ fresh: json('number') }).repo)
  assert.notEqual(a.prints['task:task:create'].due, b.prints['task:task:create'].due)
})

test('a back-reference names the ancestor it returns to', async () => {
  const pair = (next) => `title: string; due?: A }\ninterface A { kind: 'a'; next: B }\ninterface B { kind: 'b'; next: ${next} }\nexport interface Unused {`
  const a = (await fingerprint(tree({ fresh: pair('A') }).repo)).prints
  const b = (await fingerprint(tree({ fresh: pair('B') }).repo)).prints
  assert.notEqual(a['task:task:create'].due, b['task:task:create'].due)
})

test('a plugin hooking its host’s op reaches it', async () => {
  const { repo, write } = tree()
  write('apps/org/plugins/report-task/ts/src/api/index.ts', "const on = (op: string, run: () => void) => ({ op, run })\nexport const plugin = { name: 'report-task', effects: [on('task:task:done', () => {})] }\n")
  assert.match((await fingerprint(repo)).problems.join('\n'), /task:task:done is reached by others \(report-task hooks it\)/)
})

test('a plugin calling its owner\'s published write reaches it', async () => {
  const { repo, write } = tree({ marks: "'task:task:close', 'task:task:assign'" })
  write('apps/org/grafts/report-task/server/drivers/pg/001-report-task.sql', 'SELECT 1;\n')
  write('apps/org/plugins/task-report/ts/src/api/index.ts', "import { slice } from '../../../../../feats/task/server/api/index.ts'\nconst call = (write: unknown) => write\nexport const effect = () => call(slice.collections.task.actions.create)\n")
  assert.deepEqual((await fingerprint(repo)).problems.map((p) => p.split(',')[0]), ['task:task:create is reached by others (task-report calls it)'])
  assert.deepEqual((await fingerprint(repo, { noSql: true })).problems.map((p) => p.split(',')[0]), ['task:task:create is reached by others (task-report calls it)'])
})

test('a plugin calling a write of its owner\'s typed slice, through a record and non-null assertions, reaches it', async () => {
  const { repo, write } = tree({ marks: "'task:task:close', 'task:task:assign'" })
  write('apps/org/grafts/report-task/server/drivers/pg/001-report-task.sql', 'SELECT 1;\n')
  const file = join(repo, 'apps/org/feats/task/server/api/index.ts')
  write('apps/org/feats/task/server/api/index.ts', readFileSync(file, 'utf8').replace('export const slice = {', 'type Slice = { name: string; public?: string[]; collections?: Record<string, { actions?: Record<string, unknown> }> }\nexport const slice: Slice = {'))
  write('apps/org/plugins/task-report/ts/src/api/index.ts', "import { slice } from '../../../../../feats/task/server/api/index.ts'\nconst call = (write: unknown) => write\nexport const effect = () => call(slice.collections!.task.actions!.create)\n")
  assert.deepEqual((await fingerprint(repo)).problems.map((p) => p.split(',')[0]), ['task:task:create is reached by others (task-report calls it)'])
})

test('a plugin calling a write its owner holds in a shorthand property, `{ actions }`, reaches it', async () => {
  const { repo, write } = tree({ marks: "'task:task:close', 'task:task:assign'" })
  write('apps/org/grafts/report-task/server/drivers/pg/001-report-task.sql', 'SELECT 1;\n')
  const file = join(repo, 'apps/org/feats/task/server/api/index.ts')
  write('apps/org/feats/task/server/api/index.ts', readFileSync(file, 'utf8').replace("collections: { task: { actions: { create: command('task:task:create', () => ({}) as New, create) } } } }", "collections: { task: { actions } } }").replace('export const slice = {', "const actions = { create: command('task:task:create', () => ({}) as New, create) }\nexport const slice = {"))
  write('apps/org/plugins/task-report/ts/src/api/index.ts', "import { slice } from '../../../../../feats/task/server/api/index.ts'\nconst call = (write: unknown) => write\nexport const effect = () => call(slice.collections.task.actions.create)\n")
  assert.deepEqual((await fingerprint(repo)).problems.map((p) => p.split(',')[0]), ['task:task:create is reached by others (task-report calls it)'])
})

test('a handler whose outcome is an alias still names its op', async () => {
  const { repo, write } = tree({ marks: "'task:task:create', 'task:task:assign'" })
  const file = join(repo, 'apps/org/feats/task/server/api/index.ts')
  write('apps/org/feats/task/server/api/index.ts', readFileSync(file, 'utf8').replace("Out<'task:task:close', number>", 'Closed') + "type Closed = Out<'task:task:close', number>\n")
  write('apps/org/grafts/report-task/server/api/index.ts', "import { close } from '../../../../feats/task/server/api/index.ts'\nexport const later = () => close({ task: '' }, null)\n")
  assert.match((await fingerprint(repo)).problems.join('\n'), /task:task:close is reached by others \(report-task runs it\)/)
})

test('an op a graft lists by motion’s register functions is guarded by motion and the graft', async () => {
  const { repo, write } = tree({ marks: "'task:task:create', 'task:task:assign'" })
  write('apps/org/grafts/report-task/server/drivers/pg/002-cites.sql', "SELECT motion.register_cite('task:task:close', 'close-task', 'report-task');\n")
  write('apps/org/grafts/report-task/server/api/index.ts', "export const slice = { name: 'report-task' }\n")
  assert.match((await fingerprint(repo)).problems.join('\n'), /task:task:close is reached by others \(motion guards on it, report-task guards on it\)/)
})

test('a guard registered by a query, or by an op no literal names, is refused, so no guard escapes the check', async () => {
  const { repo, write } = tree()
  write('apps/org/grafts/report-task/server/drivers/pg/002-more.sql', "INSERT INTO cella.guard (op, fn, owner) SELECT 'task:task:close', 'report_task.closes(jsonb)', 'report-task';\nINSERT INTO cella.guard (op, fn, owner) VALUES (lower('TASK:TASK:CLOSE'), 'report_task.closes(jsonb)', 'report-task');\n")
  const problems = (await fingerprint(repo)).problems.join('\n')
  assert.match(problems, /002-more.sql: registers a guard by a query, which the checks cannot read/)
  assert.match(problems, /002-more.sql: registers a guard whose op is no literal string/)
})

test('a slice the package does not export marks nothing', async () => {
  const { repo, write } = tree({ marks: "'task:task:close', 'task:task:assign'" })
  write('apps/org/feats/task/server/api/unused.ts', "export const slice = { name: 'task', public: ['task:task:create'] }\n")
  assert.match((await fingerprint(repo)).problems.join('\n'), /task:task:create is reached by others \(report-task guards on it\)/)
})

test('a conditional ./api export mounts its slice', async () => {
  const { repo, write } = tree()
  write('apps/org/feats/task/package.json', JSON.stringify({ name: 'task', exports: { './api': { import: './server/api/index.ts' } } }))
  assert.deepEqual((await fingerprint(repo)).problems, [])
})

test('a public list outside the slice its file exports marks nothing', async () => {
  const { repo, write } = tree({ marks: "'task:task:close', 'task:task:assign'" })
  const file = join(repo, 'apps/org/feats/task/server/api/index.ts')
  write('apps/org/feats/task/server/api/index.ts', readFileSync(file, 'utf8') + "const unused = { name: 'task', public: ['task:task:create'] }\nvoid unused\n")
  assert.match((await fingerprint(repo)).problems.join('\n'), /task:task:create is reached by others \(report-task guards on it\)/)
})

test('a union inside an array and an array inside a union fingerprint apart', async () => {
  const a = (await fingerprint(tree({ fresh: 'title: (number | string)[]; due?: string' }).repo)).prints
  const b = (await prints({ fresh: 'title: number | string[]; due?: string' }))
  assert.notEqual(a['task:task:create'].title, b['task:task:create'].title)
})

test('a member changed however deep it sits changes its fingerprint', async () => {
  const deep = (leaf) => `title: ${'{ a: '.repeat(12)}${leaf}${' }'.repeat(12)}; due?: string`
  const a = (await fingerprint(tree({ fresh: deep('string') }).repo)).prints
  const b = (await fingerprint(tree({ fresh: deep('number') }).repo)).prints
  assert.notEqual(a['task:task:create'].title, b['task:task:create'].title)
})

test('a new public op is an expansion even where its request has no member', async () => {
  const was = (await prints())
  assert.deepEqual(compare(was, { ...was, 'task:task:ping': {} }), { broken: [], added: ['task:task:ping'] })
})

test('a mark outside its op’s feat, and a public op nothing reads, are refused', async () => {
  const { repo, write } = tree({ marks: "'task:task:create', 'task:task:close', 'task:task:assign', 'task:task:drop'" })
  write('apps/org/grafts/report-task/server/api/other.ts', "export const slice = { name: 'report-task', public: ['task:task:close'] }\n")
  write('apps/org/grafts/report-task/package.json', JSON.stringify({ name: 'report-task', exports: { './api': './server/api/other.ts' } }))
  const { problems } = await fingerprint(repo)
  assert.match(problems.join('\n'), /report-task\/server\/api\/other.ts marks task:task:close public, which is task's to mark/)
  assert.match(problems.join('\n'), /task:task:drop is marked public, but no action or handler reads it/)
})

// A tree's fingerprints, refused where the tree has a problem.
const prints = async (opts) => {
  const { prints, problems } = await fingerprint(tree(opts).repo)
  assert.deepEqual(problems, [])
  return prints
}

test('a member gone, or changed through a named type, is refused; a new one is an expansion', async () => {
  const was = (await prints())
  const changed = (await prints({ fresh: 'title: number; due?: string' }))
  assert.deepEqual(compare(was, changed).broken, ["task:task:create's request changed title: a public contract only expands"])
  const gone = (await prints({ fresh: 'title: string' }))
  assert.deepEqual(compare(was, gone).broken, ["task:task:create's request lost due: a public contract only expands"])
  const grown = (await prints({ fresh: 'title: string; due?: string; tags?: string[]' }))
  assert.deepEqual(compare(was, grown), { broken: [], added: ['task:task:create tags'] })
  const { [`task:task:close`]: _, ...fewer } = was
  assert.deepEqual(compare(was, fewer).broken, ['task:task:close is no longer public: a public contract only expands'])
})

test('the check asks to record an expansion, writing records it, and a change is refused either way', async () => {
  const { repo, write } = tree()
  let r = run(repo, '--check')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /not yet fingerprinted; `cella public` records the expansion/)
  assert.equal(run(repo).status, 0)
  assert.equal(run(repo, '--check').status, 0)
  const recorded = readFileSync(join(repo, 'apps/org/public.json'), 'utf8')
  write('apps/org/feats/task/server/api/index.ts', readFileSync(join(repo, 'apps/org/feats/task/server/api/index.ts'), 'utf8').replace('due?: string', 'due: string'))
  for (const args of [['--check'], []]) {
    r = run(repo, ...args)
    assert.equal(r.status, 1)
    assert.match(r.stderr, /task:task:create's request changed due/)
  }
  assert.equal(readFileSync(join(repo, 'apps/org/public.json'), 'utf8'), recorded)
})

test('a graft’s plural action of another feat’s op is a run, its request one item of its call', async () => {
  const { repo, write } = tree({ marks: "'task:task:create', 'task:task:assign'" })
  write('apps/org/grafts/report-task/server/api/index.ts', `import type { New } from '../../../../feats/task/server/api/index.ts'
function plural<I>(op: string, input: (f: unknown) => I, command: (items: I[], d: unknown) => Promise<unknown>) { return { op, input, command } }
const shut = async (items: { task: string }[], deps: unknown) => items.length
export const slice = { name: 'report-task', on: { 'task:task:assign': async () => {} }, extends: { task: { actions: { close: plural('task:task:close', () => ({ task: '' }), shut) } } } }
`)
  assert.deepEqual((await fingerprint(repo)).problems.map((p) => p.split(',')[0]), ['task:task:close is reached by others (report-task runs it)'])
  const marked = tree()
  marked.write('apps/org/grafts/report-task/server/api/index.ts', readFileSync(join(repo, 'apps/org/grafts/report-task/server/api/index.ts'), 'utf8'))
  const { prints, problems } = await fingerprint(marked.repo)
  assert.deepEqual(problems, [])
  assert.deepEqual(Object.keys(prints['task:task:close']), ['task'], 'its members, never the list it is one item of')
})
