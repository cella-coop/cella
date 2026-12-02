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
  for (const dir of ['apps/org/feats/task/core/ts', 'apps/org/grafts/report-task/ts']) {
    write(`${dir}/package.json`, JSON.stringify({ name: dir, exports: { './api': './src/api/index.ts' } }))
  }
  write('tsconfig.json', JSON.stringify({ compilerOptions: { strict: true, noEmit: true, allowImportingTsExtensions: true, module: 'esnext', moduleResolution: 'bundler' } }))
  write(
    'apps/org/feats/task/core/ts/src/api/index.ts',
    `export type Out<O extends string, R> = Promise<{ op: O; r: R }>
export function action<I>(op: string, input: (f: unknown) => I, handler: (i: I, d: unknown) => Promise<unknown>) { return { op, input, handler } }
export interface New { ${fresh} }
export async function create(input: New, deps: unknown): Out<'task:task:create', number> { return { op: 'task:task:create', r: 1 } }
export async function close(input: { task: string }, deps: unknown): Out<'task:task:close', number> { return { op: 'task:task:close', r: 1 } }
export const assigning = (who: string) => ({ op: 'task:task:assign' as const, request: { task: 't', who } })
export const slice = { name: 'task', public: [${marks}], collections: { task: { actions: { create: action('task:task:create', () => ({}) as New, create) } } } }
`,
  )
  write(
    'apps/org/grafts/report-task/ts/src/api/index.ts',
    `import { action, close } from '../../../../../feats/task/core/ts/src/api/index.ts'
export const slice = { name: 'report-task', on: { 'task:task:assign': async () => {} }, extends: { task: { actions: { close: action('task:task:close', () => ({ task: '' }), close) } } } }
${graft}`,
  )
  write('apps/org/grafts/report-task/sql/001-report-task.sql', "INSERT INTO cella.guard (op, fn, owner) VALUES\n  ('task:task:create', 'report_task.creates(jsonb)', 'report-task');\n")
  return { repo, write }
}

const run = (repo, ...args) => spawnSync(process.execPath, [tool, ...args, repo], { encoding: 'utf8' })

test('every op others reach, marked by its feat, is fingerprinted member by member', () => {
  const { repo } = tree()
  const { prints, problems } = fingerprint(repo)
  assert.deepEqual(problems, [])
  assert.deepEqual(Object.keys(prints), ['task:task:assign', 'task:task:close', 'task:task:create'])
  assert.deepEqual(Object.keys(prints['task:task:create']), ['due', 'title'])
  assert.deepEqual(Object.keys(prints['task:task:assign']), ['task', 'who'])
})

test('an op another slice guards on, runs or reacts to, unmarked, is refused', () => {
  const { repo } = tree({ marks: '' })
  const { problems } = fingerprint(repo)
  assert.equal(problems.length, 3)
  assert.match(problems.join('\n'), /task:task:create is reached by others \(report-task guards on it\)/)
  assert.match(problems.join('\n'), /task:task:close is reached by others \(report-task runs it\)/)
  assert.match(problems.join('\n'), /task:task:assign is reached by others \(report-task reacts to it\)/)
})

test('a direct call of another feat’s handler is a run, and refused unmarked', () => {
  const { repo } = tree({ marks: "'task:task:create', 'task:task:assign'", graft: "export const later = () => close({ task: '' }, null)\n" })
  const { problems } = fingerprint(repo)
  assert.deepEqual(problems.map((p) => p.split(',')[0]), ['task:task:close is reached by others (report-task runs it)'])
  const unacted = tree({ marks: "'task:task:create', 'task:task:assign'", graft: "export const later = () => close({ task: '' }, null)\n" })
  unacted.write('apps/org/grafts/report-task/ts/src/api/index.ts', readFileSync(join(unacted.repo, 'apps/org/grafts/report-task/ts/src/api/index.ts'), 'utf8').replace(/, extends: .*\} \} \}/, ' }'))
  assert.match(fingerprint(unacted.repo).problems.join('\n'), /task:task:close is reached by others \(report-task runs it\)/)
})

test('a call of another feat’s write builder is a run, and refused unmarked', () => {
  const { repo, write } = tree({ marks: "'task:task:create', 'task:task:close'" })
  write('apps/org/grafts/report-task/ts/src/api/index.ts', `import { assigning } from '../../../../../feats/task/core/ts/src/api/index.ts'
export const later = () => assigning('ana')
`)
  assert.deepEqual(fingerprint(repo).problems.map((p) => p.split(',')[0]), ['task:task:assign is reached by others (report-task runs it)'])
})

test('an optional tuple element fingerprints apart from one that may be undefined', () => {
  const a = prints({ fresh: 'title: [string?]; due?: string' })
  const b = prints({ fresh: 'title: [string | undefined]; due?: string' })
  assert.notEqual(a['task:task:create'].title, b['task:task:create'].title)
})

test('a recursive request member, a Json, is fingerprinted, and a change to it still counts', () => {
  const json = (leaf) => `title: string; due?: Json }\ntype Json = ${leaf} | boolean | null | Json[] | { [key: string]: Json }\nexport interface Unused {`
  const a = fingerprint(tree({ fresh: json('string') }).repo)
  assert.deepEqual(a.problems, [])
  const b = fingerprint(tree({ fresh: json('number') }).repo)
  assert.notEqual(a.prints['task:task:create'].due, b.prints['task:task:create'].due)
})

test('a back-reference names the ancestor it returns to', () => {
  const pair = (next) => `title: string; due?: A }\ninterface A { kind: 'a'; next: B }\ninterface B { kind: 'b'; next: ${next} }\nexport interface Unused {`
  const a = fingerprint(tree({ fresh: pair('A') }).repo).prints
  const b = fingerprint(tree({ fresh: pair('B') }).repo).prints
  assert.notEqual(a['task:task:create'].due, b['task:task:create'].due)
})

test('a guard registered in lower case, its columns reordered and its function cast, still reaches', () => {
  const { repo, write } = tree({ marks: "'task:task:close', 'task:task:assign'" })
  write('apps/org/grafts/report-task/sql/001-report-task.sql', "insert into cella.guard (owner, fn, op) values\n  ('report-task', 'report_task.creates(jsonb)'::regprocedure, 'task:task:create');\n")
  assert.match(fingerprint(repo).problems.join('\n'), /task:task:create is reached by others \(report-task guards on it\)/)
})

test('a plugin hooking its host’s op reaches it', () => {
  const { repo, write } = tree()
  write('apps/org/plugins/report-task/ts/src/api/index.ts', "const on = (op: string, run: () => void) => ({ op, run })\nexport const plugin = { name: 'report-task', effects: [on('task:task:done', () => {})] }\n")
  assert.match(fingerprint(repo).problems.join('\n'), /task:task:done is reached by others \(report-task hooks it\)/)
})

test('a handler whose outcome is an alias still names its op', () => {
  const { repo, write } = tree({ marks: "'task:task:create', 'task:task:assign'" })
  const file = join(repo, 'apps/org/feats/task/core/ts/src/api/index.ts')
  write('apps/org/feats/task/core/ts/src/api/index.ts', readFileSync(file, 'utf8').replace("Out<'task:task:close', number>", 'Closed') + "type Closed = Out<'task:task:close', number>\n")
  write('apps/org/grafts/report-task/ts/src/api/index.ts', "import { close } from '../../../../../feats/task/core/ts/src/api/index.ts'\nexport const later = () => close({ task: '' }, null)\n")
  assert.match(fingerprint(repo).problems.join('\n'), /task:task:close is reached by others \(report-task runs it\)/)
})

test('a guard registered by INSERT … SELECT outside core and outside a helper is refused; a helper’s caller reaches', () => {
  const { repo, write } = tree()
  write('apps/org/grafts/report-task/sql/002-more.sql', "INSERT INTO cella.guard (op, fn, owner)\nSELECT p.op, 'report_task.all(jsonb)', 'report-task' FROM cella.power p;\n")
  assert.match(fingerprint(repo).problems.join('\n'), /002-more.sql registers a guard by \(op, fn, owner\) SELECT .*which the check cannot read/)
  const helped = tree({ marks: "'task:task:close', 'task:task:assign'" })
  helped.write('apps/org/grafts/report-task/sql/001-report-task.sql', '')
  helped.write('apps/org/feats/task/core/sql/001-task.sql', "CREATE FUNCTION task.register_judge(action text, owner text) RETURNS void\nLANGUAGE sql\nBEGIN ATOMIC\n  INSERT INTO cella.guard (op, fn, owner) SELECT register_judge.action, 'task.judges(jsonb)', register_judge.owner;\nEND;\n")
  helped.write('apps/org/grafts/report-task/sql/002-more.sql', "SELECT task.register_judge('task:task:create', 'report-task');\n")
  const problems = fingerprint(helped.repo).problems
  assert.deepEqual(problems.map((p) => p.split(',')[0]), ['task:task:create is reached by others (report-task guards on it)'])
})

test('a helper’s guard is its own slice’s, whoever calls it and wherever its op sits in the call, and core’s reaches nothing', () => {
  const { repo, write } = tree({ marks: "'task:task:close', 'task:task:assign'" })
  write('apps/org/grafts/report-task/sql/001-report-task.sql', '')
  write('apps/org/feats/audit/core/sql/001-audit.sql', "CREATE FUNCTION audit.watch(owner text, action text) RETURNS void LANGUAGE plpgsql AS $$\nBEGIN\n  INSERT INTO cella.guard (op, fn, owner) SELECT watch.action, 'audit.audits(jsonb)', watch.owner;\nEND\n$$;\n")
  write('apps/org/core/feats/circle/sql/001-circle.sql', "CREATE FUNCTION circle.register_any(action text) RETURNS void LANGUAGE plpgsql AS $$\nBEGIN\n  INSERT INTO cella.guard (op, fn, owner) SELECT register_any.action, 'circle.any(jsonb)', 'circle';\nEND\n$$;\n")
  write('apps/org/feats/task/core/sql/002-audited.sql', "SELECT audit.watch('audit', 'task:task:create') WHERE true;\nSELECT circle.register_any('task:task:create');\n")
  assert.deepEqual(fingerprint(repo).problems.map((p) => p.split(',')[0]), ['task:task:create is reached by others (audit guards on it)'])
})

test('a helper naming an op in its own body guards on it, and a quoted guard table is read', () => {
  const { repo, write } = tree({ marks: "'task:task:close', 'task:task:assign'" })
  write('apps/org/grafts/report-task/sql/001-report-task.sql', "CREATE FUNCTION report_task.attach() RETURNS void LANGUAGE sql\nBEGIN ATOMIC\n  INSERT INTO cella.guard (op, fn, owner) SELECT 'task:task:create', 'report_task.creates(jsonb)', 'report-task';\nEND;\nSELECT report_task.attach();\n")
  assert.deepEqual(fingerprint(repo).problems.map((p) => p.split(',')[0]), ['task:task:create is reached by others (report-task guards on it)'])
  const quoted = tree()
  quoted.write('apps/org/grafts/report-task/sql/002-more.sql', 'INSERT INTO "cella"."guard" (op, fn, owner) SELECT p.op, \'report_task.all(jsonb)\', \'report-task\' FROM cella.power p;\n')
  assert.match(fingerprint(quoted.repo).problems.join('\n'), /002-more.sql registers a guard .*which the check cannot read/)
})

test('a slice the package does not export marks nothing', () => {
  const { repo, write } = tree({ marks: "'task:task:close', 'task:task:assign'" })
  write('apps/org/feats/task/core/ts/src/api/unused.ts', "export const slice = { name: 'task', public: ['task:task:create'] }\n")
  assert.match(fingerprint(repo).problems.join('\n'), /task:task:create is reached by others \(report-task guards on it\)/)
})

test('a conditional ./api export mounts its slice', () => {
  const { repo, write } = tree()
  write('apps/org/feats/task/core/ts/package.json', JSON.stringify({ name: 'task', exports: { './api': { import: './src/api/index.ts' } } }))
  assert.deepEqual(fingerprint(repo).problems, [])
})

test('a helper attaching a guard to ops no caller names is refused; one over a table its callers fill is read', () => {
  const { repo, write } = tree()
  write('apps/org/grafts/report-task/sql/002-more.sql', "CREATE FUNCTION report_task.attach_all() RETURNS void LANGUAGE sql\nBEGIN ATOMIC\n  INSERT INTO cella.guard (op, fn, owner) SELECT p.op, 'report_task.all(jsonb)', 'report-task' FROM cella.power p;\nEND;\n")
  assert.match(fingerprint(repo).problems.join('\n'), /002-more.sql registers a guard .*which the check cannot read/)
  const fed = tree()
  fed.write('apps/org/grafts/report-task/sql/002-more.sql', "CREATE FUNCTION report_task.cite(action text) RETURNS void LANGUAGE sql\nBEGIN ATOMIC\n  INSERT INTO report_task.cited (op) VALUES (cite.action);\nEND;\nCREATE FUNCTION report_task.cover(fn regprocedure) RETURNS void LANGUAGE sql\nBEGIN ATOMIC\n  INSERT INTO cella.guard (op, fn, owner) SELECT c.op, cover.fn, 'report-task' FROM report_task.cited c;\nEND;\n")
  assert.deepEqual(fingerprint(fed.repo).problems, [])
})

test('a public list outside the slice its file exports marks nothing', () => {
  const { repo, write } = tree({ marks: "'task:task:close', 'task:task:assign'" })
  const file = join(repo, 'apps/org/feats/task/core/ts/src/api/index.ts')
  write('apps/org/feats/task/core/ts/src/api/index.ts', readFileSync(file, 'utf8') + "const unused = { name: 'task', public: ['task:task:create'] }\nvoid unused\n")
  assert.match(fingerprint(repo).problems.join('\n'), /task:task:create is reached by others \(report-task guards on it\)/)
})

test('a union inside an array and an array inside a union fingerprint apart', () => {
  const a = fingerprint(tree({ fresh: 'title: (number | string)[]; due?: string' }).repo).prints
  const b = prints({ fresh: 'title: number | string[]; due?: string' })
  assert.notEqual(a['task:task:create'].title, b['task:task:create'].title)
})

test('a member changed however deep it sits changes its fingerprint', () => {
  const deep = (leaf) => `title: ${'{ a: '.repeat(12)}${leaf}${' }'.repeat(12)}; due?: string`
  const a = fingerprint(tree({ fresh: deep('string') }).repo).prints
  const b = fingerprint(tree({ fresh: deep('number') }).repo).prints
  assert.notEqual(a['task:task:create'].title, b['task:task:create'].title)
})

test('a new public op is an expansion even where its request has no member', () => {
  const was = prints()
  assert.deepEqual(compare(was, { ...was, 'task:task:ping': {} }), { broken: [], added: ['task:task:ping'] })
})

test('a mark outside its op’s feat, and a public op nothing reads, are refused', () => {
  const { repo, write } = tree({ marks: "'task:task:create', 'task:task:close', 'task:task:assign', 'task:task:drop'" })
  write('apps/org/grafts/report-task/ts/src/api/other.ts', "export const slice = { name: 'report-task', public: ['task:task:close'] }\n")
  write('apps/org/grafts/report-task/ts/package.json', JSON.stringify({ name: 'report-task', exports: { './api': './src/api/other.ts' } }))
  const { problems } = fingerprint(repo)
  assert.match(problems.join('\n'), /report-task\/ts\/src\/api\/other.ts marks task:task:close public, which is task's to mark/)
  assert.match(problems.join('\n'), /task:task:drop is marked public, but no action or handler reads it/)
})

// A tree's fingerprints, refused where the tree has a problem.
const prints = (opts) => {
  const { prints, problems } = fingerprint(tree(opts).repo)
  assert.deepEqual(problems, [])
  return prints
}

test('a member gone, or changed through a named type, is refused; a new one is an expansion', () => {
  const was = prints()
  const changed = prints({ fresh: 'title: number; due?: string' })
  assert.deepEqual(compare(was, changed).broken, ["task:task:create's request changed title: a public contract only expands"])
  const gone = prints({ fresh: 'title: string' })
  assert.deepEqual(compare(was, gone).broken, ["task:task:create's request lost due: a public contract only expands"])
  const grown = prints({ fresh: 'title: string; due?: string; tags?: string[]' })
  assert.deepEqual(compare(was, grown), { broken: [], added: ['task:task:create tags'] })
  const { [`task:task:close`]: _, ...fewer } = was
  assert.deepEqual(compare(was, fewer).broken, ['task:task:close is no longer public: a public contract only expands'])
})

test('the check asks to record an expansion, writing records it, and a change is refused either way', () => {
  const { repo, write } = tree()
  let r = run(repo, '--check')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /not yet fingerprinted; `cella public` records the expansion/)
  assert.equal(run(repo).status, 0)
  assert.equal(run(repo, '--check').status, 0)
  const recorded = readFileSync(join(repo, 'apps/org/public.json'), 'utf8')
  write('apps/org/feats/task/core/ts/src/api/index.ts', readFileSync(join(repo, 'apps/org/feats/task/core/ts/src/api/index.ts'), 'utf8').replace('due?: string', 'due: string'))
  for (const args of [['--check'], []]) {
    r = run(repo, ...args)
    assert.equal(r.status, 1)
    assert.match(r.stderr, /task:task:create's request changed due/)
  }
  assert.equal(readFileSync(join(repo, 'apps/org/public.json'), 'utf8'), recorded)
})
