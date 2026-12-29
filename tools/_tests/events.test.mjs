// Every domain event carries a version, and every version ever written is
// frozen: each `type` of a slice's `Event` has its version in its
// `versions`, a literal number, and each version's shape is fingerprinted
// member by member. The check refuses an event with no version, a version
// not a literal number, a `versions` with no `Event` or naming no event
// of its, a member gone, gained or changed at a recorded version, an event
// or a version recorded and no longer declared, and one not yet recorded;
// recording keeps every old version beside the new. And the log's
// versions are read where it is replayed: a slice's `replay` calling no
// `upcast` is refused, as are a registration by `cella.lets_version` of
// an op not the slice's own, of an event no slice it may name versions,
// at a version not the latest recorded, or twice, and a versioned event
// no op registers, but `erased`. It refuses too a `versions` with no
// `upcasters` beside it, and a slice whose conformance test replays no
// fixture log through its chain.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { check, read } from '../events.mjs'

const tool = new URL('../events.mjs', import.meta.url).pathname

// What the tree's replay and its pg driver's SQL are by default: a replay
// upcasting each event, and each of task's ops registering its event.
const REPLAY = 'export function replay(entries: { v: Record<string, number> }[]) {\n  return entries.map((e) => upcast(versions, {}, e, 1))\n}\n'
const SQL = ["SELECT cella.lets_version('task:task:create', 'created', 1);", "SELECT cella.lets_version('task:task:done', 'done', 1);", "SELECT cella.lets_version('task:task:drop', 'dropped', 1);"].join('\n')

// A throwaway tree: the feat task, whose models declare its events and
// their versions and upcasters, and re-export them from their index; its
// replay, its pg driver's SQL registering each event's version, and its
// conformance test.
function tree({ events = "{ type: 'created'; task: string; title: Title } | { type: 'done' | 'dropped'; task: string }", versions = '{ created: 1, done: 1, dropped: 1 } as const', title = 'string', replay = REPLAY, sql = SQL, upcasters = true, conformance = "replays({ versions, upcasters, fold }, log)\n" } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-events-'))
  const write = (path, text) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  write('tsconfig.json', JSON.stringify({ compilerOptions: { strict: true, noEmit: true, allowImportingTsExtensions: true, module: 'esnext', moduleResolution: 'bundler' } }))
  write('apps/org/feats/task/shared/models/title.ts', `export interface Title { text: ${title} }\n`)
  write(
    'apps/org/feats/task/shared/models/evolve.ts',
    `import type { Title } from './title.ts'
export type Event = ${events}
${versions === null ? '' : `export const versions = ${versions}\n`}${upcasters ? 'export const upcasters = {}\n' : ''}declare function upcast(...a: unknown[]): unknown
${replay}`,
  )
  write('apps/org/feats/task/server/drivers/pg/003-folds.sql', `${sql}\n`)
  if (conformance !== null) {
    write('apps/org/feats/task/_tests/conformance.test.ts', conformance)
  }
  write('apps/org/feats/task/shared/models/index.ts', "export * from './evolve.ts'\n")
  return { repo, write }
}

const run = (repo, ...args) => spawnSync(process.execPath, [tool, ...args, repo], { encoding: 'utf8' })

// A tree recorded as it is, so a test changes it after.
function recorded(opts) {
  const t = tree(opts)
  const out = run(t.repo)
  assert.equal(out.status, 0, out.stderr)
  return t
}

test('each event is read once, at its version, by each type it takes, its shape member by member', () => {
  const { repo } = tree()
  const { events, problems } = read(repo)
  assert.deepEqual(problems, [])
  assert.deepEqual(Object.keys(events), ['task:created', 'task:done', 'task:dropped'])
  assert.deepEqual(Object.keys(events['task:created'].members), ['task', 'title'])
  assert.equal(events['task:done'].version, 1)
  assert.deepEqual(events['task:done'].members, events['task:dropped'].members)
})

test('an event with no version is refused', () => {
  const { repo } = tree({ versions: '{ created: 1, done: 1 } as const' })
  assert.deepEqual(read(repo).problems, [
    'apps/org/feats/task/shared/models/evolve.ts: task\'s domain event dropped carries no version: give it one in its `versions` (architecture/record-changes.md, "Domain events over time")',
  ])
})

test('an Event with no versions at all is refused, each event by name', () => {
  const { repo } = tree({ versions: null })
  assert.equal(read(repo).problems.filter((p) => /carries no version/.test(p)).length, 3)
})

test('a version not a literal whole number is refused', () => {
  for (const versions of ['{ created: 1, done: 1, dropped: 1 }', '{ created: 1, done: 1, dropped: 0 } as const', '{ created: 1.5, done: 1, dropped: 1 } as const']) {
    const { problems } = read(tree({ versions }).repo)
    assert.ok(problems.length, versions)
    assert.match(problems.join('\n'), /not a literal whole number from 1/, versions)
    assert.doesNotMatch(problems.join('\n'), /carries no version/, versions)
  }
})

test('versions with no Event beside it, or naming no event of its, are refused', () => {
  const { repo, write } = tree()
  write('apps/org/feats/task/shared/models/stray.ts', 'export const versions = { created: 1 } as const\n')
  assert.match(read(repo).problems.join('\n'), /stray\.ts: declares `versions` with no `Event` beside it/)
  const named = tree({ versions: '{ created: 1, done: 1, dropped: 1, moved: 1 } as const' })
  assert.match(read(named.repo).problems.join('\n'), /`versions` names moved, which is no event of its `Event`/)
})

test('versions with no upcasters beside them are refused', () => {
  const { repo } = tree({ upcasters: false })
  assert.deepEqual(read(repo).problems, [
    'apps/org/feats/task/shared/models/evolve.ts: declares `versions` with no `upcasters` beside it: a slice\'s upcasters sit beside its versions, `Object.freeze({})` while every event is at v1',
  ])
})

test('a slice whose conformance test replays no fixture log through its chain is refused', () => {
  for (const conformance of [null, "test(\'its guards\', () => {})\n"]) {
    const { repo } = tree({ conformance })
    assert.deepEqual(read(repo).problems, [
      'apps/org/feats/task/_tests/conformance.test.ts: task declares versions, and its conformance test replays no fixture log through its upcaster chain: call `replays` from @cella/org-models over a log holding each of its domain events at every version',
    ])
  }
})

test('a version not yet recorded is refused by the check', () => {
  const { repo } = tree()
  assert.match(check(repo).errors.join('\n'), /task:created v1, task:done v1, task:dropped v1: a domain event's version not yet fingerprinted; `cella public` records it/)
  const out = run(repo, '--check')
  assert.equal(out.status, 1)
})

test('a recorded tree passes the check', () => {
  const { repo } = recorded()
  assert.deepEqual(check(repo).errors, [])
  assert.equal(run(repo, '--check').status, 0)
})

test('a member gone, gained or changed at a recorded version is refused, a named type’s member too', () => {
  const cases = [
    [{ events: "{ type: 'created'; title: Title } | { type: 'done' | 'dropped'; task: string }" }, /task:created v1 lost task/],
    [{ events: "{ type: 'created'; task: string; title: Title; due: string } | { type: 'done' | 'dropped'; task: string }" }, /task:created v1 gained due/],
    [{ events: "{ type: 'created'; task: number; title: Title } | { type: 'done' | 'dropped'; task: string }" }, /task:created v1 changed task/],
    [{ title: 'string | null' }, /task:created v1 changed title/],
  ]
  for (const [change, refusal] of cases) {
    const { repo, write } = recorded()
    const next = tree(change)
    for (const f of ['evolve.ts', 'title.ts']) {
      write(`apps/org/feats/task/shared/models/${f}`, readFileSync(join(next.repo, `apps/org/feats/task/shared/models/${f}`), 'utf8'))
    }
    const errors = check(repo).errors.join('\n')
    assert.match(errors, refusal)
    assert.match(errors, /a new shape is a new version, never an edit/)
    // Recording refuses it too, writing nothing.
    const before = readFileSync(join(repo, 'apps/org/events.json'), 'utf8')
    assert.equal(run(repo).status, 1)
    assert.equal(readFileSync(join(repo, 'apps/org/events.json'), 'utf8'), before)
  }
})

test('an event or a version recorded and no longer declared is refused', () => {
  const { repo, write } = recorded()
  write('apps/org/feats/task/shared/models/evolve.ts', `import type { Title } from './title.ts'
export type Event = { type: 'created'; task: string; title: Title } | { type: 'done'; task: string }
export const versions = { created: 1, done: 1 } as const
export const upcasters = {}
`)
  assert.match(check(repo).errors.join('\n'), /task:dropped is recorded and no longer declared: every version ever written is frozen/)
  const back = recorded()
  const json = JSON.parse(readFileSync(join(back.repo, 'apps/org/events.json'), 'utf8'))
  json['task:done']['2'] = json['task:done']['1']
  back.write('apps/org/events.json', JSON.stringify(json))
  assert.match(check(back.repo).errors.join('\n'), /task:done is recorded at v2, but .* declares v1: a version never goes/)
})

test('a new version is recorded beside the old one, which stays', () => {
  const { repo, write } = recorded()
  write('apps/org/feats/task/shared/models/evolve.ts', `import type { Title } from './title.ts'
export type Event = { type: 'created'; task: string; title: Title; due: string | null } | { type: 'done' | 'dropped'; task: string }
export const versions = { created: 2, done: 1, dropped: 1 } as const
export const upcasters = {}
declare function upcast(...a: unknown[]): unknown
${REPLAY}`)
  assert.match(check(repo).errors.join('\n'), /^task:created v2: a domain event's version not yet fingerprinted/)
  const out = run(repo)
  assert.equal(out.status, 0, out.stderr)
  assert.match(out.stdout, /3 domain events versioned, 1 recorded/)
  const json = JSON.parse(readFileSync(join(repo, 'apps/org/events.json'), 'utf8'))
  assert.deepEqual(Object.keys(json['task:created']), ['1', '2'])
  assert.deepEqual(Object.keys(json['task:created']['1']), ['task', 'title'])
  assert.deepEqual(Object.keys(json['task:created']['2']), ['due', 'task', 'title'])
  assert.deepEqual(check(repo).errors, [
    "apps/org/feats/task/server/drivers/pg/003-folds.sql: registers task:created at v1 for task:task:create, but apps/org/events.json records v2 as its latest: register the latest, so each entry is written at it",
  ])
  write('apps/org/feats/task/server/drivers/pg/003-folds.sql', SQL.replace("'created', 1", "'created', 2"))
  assert.deepEqual(check(repo).errors, [])
})

test('a replay calling no upcast is refused, and one with none beside the versions', () => {
  for (const replay of ['export function replay(entries: unknown[]) {\n  return entries.map((e) => e)\n}\n', '']) {
    const { repo } = tree({ replay })
    assert.match(check(repo).errors.join('\n'), /task declares `versions`, and its `replay` beside them calls no `upcast`/)
  }
})

test('a registration of another feat\'s op, of no versioned event, not of literals, or twice is refused', () => {
  const refusals = [
    ["SELECT cella.lets_version('bill:bill:pay', 'done', 1);", /task registers the version of bill:bill:pay, not its own op nor one whose fold it registers: a slice registers/],
    ["SELECT cella.lets_version('task:task:make', 'made', 1);", /task registers made for task:task:make, which is no versioned event of task/],
    ["SELECT cella.lets_version('task:task:make', 'made', v);", /calls cella.lets_version with an argument that is no literal/],
    ["SELECT cella.lets_version('task:task:create', 'created', 1);", /task:task:create's created is registered twice/],
  ]
  for (const [line, refusal] of refusals) {
    const { repo } = recorded({ sql: `${SQL}\n${line}` })
    assert.match(check(repo).errors.join('\n'), refusal)
  }
})

test('a registration is read from the parsed SQL: a commented one is none, one in a function body counts', () => {
  for (const hidden of ["/* SELECT cella.lets_version('task:task:create', 'created', 1); */", "-- SELECT cella.lets_version('task:task:create', 'created', 1);"]) {
    const { repo } = recorded({ sql: `${SQL}\n${hidden}` })
    assert.deepEqual(check(repo).errors, [])
  }
  const body = "CREATE FUNCTION task.versions() RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM cella.lets_version('task:task:create', 'created', 1); END $$;"
  const { repo } = recorded({ sql: `${SQL}\n${body}` })
  assert.match(check(repo).errors.join('\n'), /task:task:create's created is registered twice/)
})

test('a versioned event no op registers is refused, but erased', () => {
  const { repo } = recorded({ sql: SQL.split('\n').slice(0, 2).join('\n') })
  assert.deepEqual(check(repo).errors, [
    "apps/org/feats/task/shared/models/evolve.ts: task:dropped is a versioned event no op registers: register the version of each event an op makes by cella.lets_version in the pg driver of the slice whose fold makes it, so the notary stamps it on the entry",
  ])
  const erased = recorded({
    events: "{ type: 'created'; task: string; title: Title } | { type: 'done' | 'dropped' | 'erased'; task: string }",
    versions: '{ created: 1, done: 1, dropped: 1, erased: 1 } as const',
  })
  assert.deepEqual(check(erased.repo).errors, [])
})

test('a graft registers the event its fold makes of an op of a feat it joins, at the latest', () => {
  const { repo, write } = recorded()
  write('apps/org/grafts/project-task/server/drivers/pg/002-folds.sql', "SELECT cella.lets_version('project:project:close', 'done', 1);\n")
  assert.deepEqual(check(repo).errors, [])
  write('apps/org/grafts/project-task/server/drivers/pg/002-folds.sql', "SELECT cella.lets_version('bill:bill:pay', 'done', 1);\nSELECT cella.lets_version('project:project:close', 'done', 3);\n")
  const errors = check(repo).errors.join('\n')
  assert.match(errors, /project-task registers the version of bill:bill:pay, not its own op nor one of a feat it joins/)
  assert.match(errors, /registers task:done at v3 for project:project:close, but apps\/org\/events.json records v1 as its latest/)
})

test('a graft registers its own event, on its own op and on one of a feat it joins', () => {
  const { repo, write } = recorded()
  write('apps/org/grafts/project-task/shared/models/evolve.ts', `export type Event = { type: 'linked'; task: string }
export const versions = { linked: 1 } as const
export const upcasters = {}
declare function upcast(...a: unknown[]): unknown
${REPLAY}`)
  write('apps/org/grafts/project-task/_tests/conformance.test.ts', 'replays({ versions, upcasters, fold }, log)\n')
  write('apps/org/grafts/project-task/server/drivers/pg/002-folds.sql', "SELECT cella.lets_version('project-task:task:link', 'linked', 1);\nSELECT cella.lets_version('task:task:create', 'linked', 1);\n")
  assert.equal(run(repo).status, 0)
  assert.deepEqual(check(repo).errors, [])
  // One no slice it may name declares is still refused, naming the graft.
  write('apps/org/grafts/project-task/server/drivers/pg/002-folds.sql', "SELECT cella.lets_version('project-task:task:link', 'linked', 1);\nSELECT cella.lets_version('task:task:create', 'moved', 1);\n")
  assert.match(check(repo).errors.join('\n'), /project-task registers moved for task:task:create, which is no versioned event of project-task nor of a feat it joins/)
})

test('a slice registers its own event on another slice\'s op whose fold it registers, and that alone', () => {
  const { repo, write } = recorded()
  write('apps/org/core/grafts/circle-policy/shared/models/evolve.ts', `export type Event = { type: 'granted'; policy: string }
export const versions = { granted: 1 } as const
export const upcasters = {}
declare function upcast(...a: unknown[]): unknown
${REPLAY}`)
  write('apps/org/core/grafts/circle-policy/_tests/conformance.test.ts', 'replays({ versions, upcasters, fold }, log)\n')
  const folds = "SELECT cella.lets_fold('task:task:create', 1, 'circle_policy.fold_granting(jsonb)', 'circle-policy');\n"
  write('apps/org/core/grafts/circle-policy/server/drivers/pg/003-folds.sql', `${folds}SELECT cella.lets_version('task:task:create', 'granted', 1);\n`)
  assert.equal(run(repo).status, 0)
  assert.deepEqual(check(repo).errors, [])
  // Not on an op whose fold it does not register, nor another slice's
  // event on one it does.
  write('apps/org/core/grafts/circle-policy/server/drivers/pg/003-folds.sql', `${folds}SELECT cella.lets_version('task:task:done', 'granted', 1);\nSELECT cella.lets_version('task:task:create', 'done', 1);\n`)
  const errors = check(repo).errors.join('\n')
  assert.match(errors, /circle-policy registers the version of task:task:done, not its own op nor one of a feat it joins nor one whose fold it registers/)
  assert.match(errors, /circle-policy registers done for task:task:create, which is no versioned event of circle-policy/)
})

test('a slice above core registers the core feat\'s event its fold makes of its own op, its own events first', () => {
  const { repo, write } = recorded()
  write('apps/org/core/feats/blob/shared/models/evolve.ts', `export type Event = { type: 'hosted' | 'done'; blob: string }
export const versions = { hosted: 1, done: 1 } as const
export const upcasters = {}
declare function upcast(...a: unknown[]): unknown
${REPLAY}`)
  write('apps/org/core/feats/blob/_tests/conformance.test.ts', 'replays({ versions, upcasters, fold }, log)\n')
  write('apps/org/core/feats/blob/server/drivers/pg/001-blob.sql', "SELECT cella.lets_version('blob:blob:keep', 'done', 1);\n")
  write('apps/org/feats/task/server/drivers/pg/004-hosted.sql', "SELECT cella.lets_version('task:task:create', 'hosted', 1);\n")
  assert.equal(run(repo).status, 0)
  // task's own done stays task's, and blob's hosted is blob's.
  assert.deepEqual(check(repo).errors, [])
  // A core feat registers no other core feat's event.
  write('apps/org/core/feats/person/server/drivers/pg/001-person.sql', "SELECT cella.lets_version('person:person:enter', 'hosted', 1);\n")
  assert.match(check(repo).errors.join('\n'), /person registers hosted for person:person:enter, which is no versioned event of person: an entry's/)
})
