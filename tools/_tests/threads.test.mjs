// A feat's body and threads: `cella scaffold body|comments <feat>`
// writes them into the feat's own folder, named for it, and refuses a
// feat that has them already; and the feat check refuses a feat that
// keeps a body or threads without their commands, powers, folds, the
// guard on a save's base, the session's mount, the mention table or the
// reaction guard, each by name, and a body saved or folded past core
// body's `cella.body_logged` and `cella.body_folded`, by file.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { sealed, whole } from '../powers.mjs'
import { checkSql } from '../sql-check.mjs'
import { Refused, scaffold, threads } from '../scaffold.mjs'

const tool = join(dirname(fileURLToPath(import.meta.url)), '..', 'scaffold.mjs')
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const file = 'apps/org/feats/note/shared/models/commands.ts'
const op = (o, power = 'discuss') => ({ op: o, power, amount: null, check: null, file })
const col = (key, type) => ({ key, type, path: 'apps/org/feats/note/server/drivers/pg/001-note.sql' })

// What the SQL check reads of a feat that keeps a body and threads whole,
// as the scaffold writes them, and its ops.
const kept = () => ({
  columns: [col('note.note.body', 'bytea'), col('note.comment.parent', 'int8'), col('note.comment.text', 'text')],
  tables: [{ key: 'note.note' }, { key: 'note.comment' }, { key: 'note.mention' }, { key: 'note.reaction' }],
  guards: [{ op: 'note:body:save', fn: 'note.contributed(jsonb)', owner: 'note' }, { op: 'note:body:save', fn: 'note.based(jsonb)', owner: 'note' }, { op: 'note:comment:post', owner: 'note' }, { op: 'note:comment:react', owner: 'note' }],
  folds: ['note:body:save', 'note:comment:post', 'note:comment:resolve', 'note:comment:react'].map((o) => ({ op: o, owner: 'note' })),
})
const ops = () => ['note:body:save', 'note:comment:post', 'note:comment:resolve', 'note:comment:react'].map((o) => op(o))
const feats = (mounts = true) => [{ name: 'note', file, mounts }]

test('a feat that keeps its body and threads whole passes', () => {
  assert.deepEqual(whole(feats(), ops(), kept()), [])
})

test('a body with no save, a save needing another power, one with no fold, one with no guard on its base and a body no session mounts are each refused by name', () => {
  const without = ops().filter((o) => o.op !== 'note:body:save')
  assert.deepEqual(whole(feats(), without, kept()), [`${file}: note keeps a body in note.note.body but declares no note:body:save: run cella scaffold, or declare it with its power and fold`])
  const other = ops().map((o) => (o.op === 'note:body:save' ? op(o.op, 'edit-note') : o))
  assert.deepEqual(whole(feats(), other, kept()), [`${file}: note:body:save needs edit-note, but a body in note.note.body is discussed: it needs discuss`])
  const unfolded = { ...kept(), folds: kept().folds.filter((f) => f.op !== 'note:body:save') }
  assert.deepEqual(whole(feats(), ops(), unfolded), [`${file}: note:body:save has no fold, so a body in note.note.body would not fold: register it by cella.lets_fold`])
  const unbased = { ...kept(), guards: kept().guards.filter((g) => g.fn !== 'note.based(jsonb)') }
  assert.deepEqual(whole(feats(), ops(), unbased), [
    `${file}: note keeps a body in note.note.body but no guard note.based on note:body:save: a save whose base is not the body it replaces would erase another editor's`,
  ])
  assert.deepEqual(whole(feats(false), ops(), kept()), [
    `${file}: note keeps a body in note.note.body but mounts none in core body's session: its collection names body: { circle, saved, save }`,
  ])
})

test('threads with no post, resolve or react, with no mention table, and with no guard on react are each refused by name', () => {
  for (const verb of ['post', 'resolve', 'react']) {
    const without = ops().filter((o) => o.op !== `note:comment:${verb}`)
    assert.deepEqual(whole(feats(), without, kept()), [
      `${file}: note keeps threads in note.comment but declares no note:comment:${verb}: run cella scaffold, or declare it with its power and fold`,
    ])
  }
  const unmentioned = { ...kept(), tables: kept().tables.filter((t) => t.key !== 'note.mention') }
  assert.deepEqual(whole(feats(), ops(), unmentioned), [`${file}: note keeps threads in note.comment but no note.mention: a comment's mentions are rows the Inbox reads`])
  const unguarded = { ...kept(), guards: kept().guards.filter((g) => g.op !== 'note:comment:react') }
  assert.deepEqual(whole(feats(), ops(), unguarded), [
    `${file}: note keeps threads in note.comment but no guard on note:comment:react: a reaction is refused where its circle turned reactions off`,
  ])
  const resolving = ops().map((o) => (o.op === 'note:comment:resolve' ? op(o.op, null) : o))
  assert.deepEqual(whole(feats(), resolving, kept()), [`${file}: note:comment:resolve needs no power, but threads in note.comment is discussed: it needs discuss`])
})

test("a body of text, as a motion's, and comments with no replies, as a document's anchored ones, are not core body's and are not held", () => {
  const other = { columns: [col('note.note.body', 'text'), col('note.comment.quote', 'text')], tables: [{ key: 'note.note' }, { key: 'note.comment' }], guards: [], folds: [] }
  assert.deepEqual(whole(feats(false), [], other), [])
})

// What the SQL check reads of a note feat whose body's fold sets it to
// `set`, in BEGIN ATOMIC, or in plpgsql where `pl`.
async function folding(set, pl = false) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-sealed-'))
  try {
    const dir = join(repo, 'apps/org/feats/note/server/drivers/pg')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(repo, 'apps/org/feats/note/feat.toml'), 'name = "note"\n')
    writeFileSync(join(repo, 'apps/org/app.toml'), 'name = "org"\n')
    const update = `UPDATE note.note SET body = ${set} WHERE id = entry -> 'payload' ->> 'note'`
    writeFileSync(
      join(dir, '001-note.sql'),
      `CREATE SCHEMA note;
CREATE TABLE note.note (id text PRIMARY KEY, circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, body bytea);
${pl ? `CREATE FUNCTION note.fold_body_save(entry jsonb) RETURNS void LANGUAGE plpgsql AS $$ BEGIN ${update}; END $$;` : `CREATE FUNCTION note.fold_body_save(entry jsonb) RETURNS void LANGUAGE sql BEGIN ATOMIC ${update}; END;`}
`,
    )
    const found = { powers: [], guards: [], cites: [], stances: [], personal: [], impersonal: [], columns: [], foreign: [] }
    await checkSql(repo, ['apps/org'], new Set(['cella', 'note', 'circle']), found)
    return found
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

const driver = 'apps/org/feats/note/server/drivers/pg/notes.ts'
const returning = (columns) => [{ path: driver, text: `export const save = (tx) => ({\n  async save(note, snapshot) {\n    return tx.query(\n      \`UPDATE note.note SET body = $2 WHERE id = $1 RETURNING ${columns}\`,\n      [note, snapshot],\n    )\n  },\n})\n` }]
const saving = (snapshot) => returning(`circle, ${snapshot} AS snapshot`)
const folded = "cella.body_folded('note.note', 'id', entry -> 'payload' ->> 'note', (entry ->> 'n')::bigint, entry -> 'payload' -> 'snapshot')"
const logged = "cella.body_logged('note.note', 'id', id::text, body)"
const why = `so a body its slice registers personal would enter the log as written (core body's doc, "Personal bodies")`

test("a body saved and folded through core body's functions, as the scaffold writes them, passes", async () => {
  assert.deepEqual(sealed('note', 'note.note', await folding(folded), saving(logged)), [])
  assert.deepEqual(sealed('note', 'note.note', await folding(folded, true), saving(logged)), [])
})

test('a fold setting a body otherwise than to cella.body_folded naming its table is refused by file, in BEGIN ATOMIC and in plpgsql', async () => {
  for (const [set, pl] of [["decode(entry -> 'payload' ->> 'snapshot', 'hex')", false], ["decode(entry -> 'payload' ->> 'snapshot', 'hex')", true], [folded.replace("'note.note'", "'task.task'"), false]]) {
    const refused = sealed('note', 'note.note', await folding(set, pl), saving(logged))
    assert.equal(refused.length, 1, set)
    assert.match(refused[0], /^apps\/org\/feats\/note\/server\/drivers\/pg\/001-note\.sql:\d+: note\.fold_body_save sets the body of note\.note otherwise than to cella\.body_folded\('note\.note', …\)/)
    assert.ok(refused[0].includes(why))
  }
})

test("a save setting a body with no cella.body_logged naming its table, and a server setting it nowhere through one, are refused by file", async () => {
  const found = await folding(folded)
  const unlogged = `${driver}:4: sets the body of note.note but returns as its snapshot something other than cella.body_logged('note.note', …), or the body by another column, ${why}: return cella.body_logged('note.note', <key>, <id>::text, body) AS snapshot, and the body by no other column`
  const nowhere = `note: keeps a body in note.note.body but its server sets it nowhere through cella.body_logged('note.note', …), ${why}: save it by an UPDATE returning cella.body_logged('note.note', <key>, <id>::text, body) as the entry's snapshot`
  assert.deepEqual(sealed('note', 'note.note', found, saving("encode(body, 'hex')")), [unlogged, nowhere])
  assert.deepEqual(sealed('note', 'note.note', found, saving(logged.replace("'note.note'", "'task.task'"))), [unlogged, nowhere])
  // The call beside the snapshot it should be, its answer ignored, logs
  // the body as written; so does a snapshot joined to more than the call.
  for (const columns of [
    `encode(body, 'hex') AS snapshot, ${logged} AS ignored`,
    `circle, ${logged} AS snapshot, encode(body, 'hex') AS raw`,
    `circle, ${logged} || encode(body, 'hex') AS snapshot`,
    `${logged} AS snapshot, *`,
    `circle, ${logged}`,
    'circle',
  ]) {
    assert.deepEqual(sealed('note', 'note.note', found, returning(columns)), [unlogged, nowhere], columns)
  }
  assert.deepEqual(sealed('note', 'note.note', found, returning(`circle, ${logged} AS "snapshot"`)), [])
  // Every write setting the body is judged, and only at its statement's
  // top level: an inert one in a WITH returning the call while the outer
  // write returns the body as written, a logged write in a WITH under a
  // select returning another snapshot, and a second statement after the
  // logged one are each refused.
  const nested = `${driver}:4: sets the body of note.note in a statement nested in a WITH or a subquery, whose snapshot is not the one its handler logs, ${why}: set it by a statement of its own returning cella.body_logged('note.note', <key>, <id>::text, body) AS snapshot`
  const statement = (sql) => [{ path: driver, text: `export const save = (tx) => ({\n  async save(note, snapshot) {\n    return tx.query(\n      \`${sql}\`,\n      [note, snapshot],\n    )\n  },\n})\n` }]
  const inert = `WITH inert AS (UPDATE note.note SET body = body WHERE false RETURNING ${logged} AS snapshot) UPDATE note.note SET body = $2 WHERE id = $1 RETURNING encode(body, 'hex') AS snapshot`
  assert.deepEqual(sealed('note', 'note.note', found, statement(inert)), [nested, unlogged, nowhere])
  // The review's statement as it was written, on proposal's own table:
  // the outer UPDATE's raw snapshot is judged, never the inert CTE's call.
  const proposal = 'apps/org/feats/proposal/server/drivers/pg/proposals.ts'
  const verbatim = "WITH inert AS (UPDATE proposal.proposal SET body = body WHERE false RETURNING cella.body_logged('proposal.proposal', 'id', id::text, body) AS snapshot) UPDATE proposal.proposal SET body = $2 WHERE id = $1 RETURNING encode(body, 'hex') AS snapshot"
  const proposed = (sql) => [{ path: proposal, text: `export const save = (tx) => ({\n  async save(proposal, snapshot) {\n    return tx.query(\n      \`${sql}\`,\n      [proposal, snapshot],\n    )\n  },\n})\n` }]
  const named = (s) => s.replaceAll(driver, proposal).replaceAll('note.note', 'proposal.proposal').replace(/^note:/, 'proposal:')
  assert.deepEqual(sealed('proposal', 'proposal.proposal', { written: [] }, proposed(verbatim)), [nested, unlogged, nowhere].map(named))
  // Its outer UPDATE returning the call instead passes: the check reads
  // the snapshot the statement answers.
  assert.deepEqual(sealed('proposal', 'proposal.proposal', { written: [] }, proposed(`UPDATE proposal.proposal SET body = $2 WHERE id = $1 RETURNING cella.body_logged('proposal.proposal', 'id', id::text, body) AS snapshot`)), [])
  const under = `WITH saved AS (UPDATE note.note SET body = $2 WHERE id = $1 RETURNING ${logged} AS snapshot) SELECT encode(n.body, 'hex') AS snapshot FROM saved, note.note n`
  assert.deepEqual(sealed('note', 'note.note', found, statement(under)), [nested, nowhere])
  const after = `UPDATE note.note SET body = $2 WHERE id = $1 RETURNING ${logged} AS snapshot; SELECT encode(body, 'hex') AS snapshot FROM note.note`
  assert.deepEqual(sealed('note', 'note.note', found, statement(after)), [unlogged, nowhere])
  // A WITH that sets no body leaves the write after it its own.
  assert.deepEqual(sealed('note', 'note.note', found, statement(`WITH prior AS (SELECT 1) UPDATE note.note SET body = $2 WHERE id = $1 RETURNING circle, ${logged} AS snapshot`)), [])
  assert.deepEqual(sealed('note', 'note.note', found, [{ path: driver, text: 'export const none = 1\n' }]), [nowhere])
  assert.deepEqual(whole([{ ...feats()[0], sources: saving("encode(body, 'hex')") }], ops(), { ...kept(), written: found.written }), [unlogged, nowhere])
})

// A feat as the scaffold reads it, its record keyed by `id`: its folders
// its layers, `client/`, `server/` and `shared/`, its SQL in its pg driver.
function tree(id = 'text') {
  const repo = mkdtempSync(join(tmpdir(), 'scaffold-'))
  const at = (p, text) => {
    mkdirSync(dirname(join(repo, p)), { recursive: true })
    writeFileSync(join(repo, p), text)
  }
  const ts = 'apps/org/feats/note'
  const [models, api, app, drivers] = ['shared/models', 'server/api', 'client/api/views', '../drivers/pg']
  at('apps/org/app.toml', 'name = "org"\n')
  at('apps/org/feats/note/feat.toml', 'name = "note"\n')
  at(
    'apps/org/feats/note/server/drivers/pg/001-note.sql',
    `CREATE SCHEMA note;\n\nCREATE TABLE note.note (\n  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,\n  id ${id} PRIMARY KEY,\n  title text NOT NULL\n);\n`,
  )
  at('apps/org/feats/note/server/drivers/pg/002-reads.sql', `INSERT INTO cella.reading (what, key, power, owner) VALUES\n  ('note', NULL, 'edit-note', 'note');\n`)
  at(`${ts}/package.json`, JSON.stringify({ name: '@cella/org-note', dependencies: { '@cella/org-db': 'workspace:*', svelte: '5.57.2' } }, null, 2) + '\n')
  at(`${ts}/${models}/commands.ts`, `import { confluent, type Commands } from '@cella/org-commands'\n\nexport const actions = {\n  'note:note:create': confluent({ power: 'edit-note' }),\n} satisfies Commands\n`)
  at(`${ts}/${models}/index.ts`, `export * from './commands.ts'\n`)
  at(
    `${ts}/${api}/index.ts`,
    `import { command, type Slice } from '@cella/org-db'\nimport { create } from '../handlers/index.ts'\nimport { item } from '${drivers}/note.ts'\n\nexport { create } from '../handlers/index.ts'\n\nexport const slice: Slice = {\n  name: 'note',\n  collections: {\n    notes: {\n      item,\n      actions: {\n        create: command('note:note:create', (form) => ({ title: form.get('title') }), create),\n      },\n    },\n  },\n}\n`,
  )
  at(
    `${ts}/${app}/index.ts`,
    `import type { App } from '@cella/org-ui'\nimport Create from '../../components/Create.svelte'\n\nexport const app: App = {\n  name: 'note',\n  collections: {\n    notes: {\n      page: {\n        eyebrow: 'Note',\n        title: (n: { title: string }) => n.title,\n      },\n    },\n  },\n}\n`,
  )
  return { repo, ts: join(repo, ts), sql: join(repo, 'apps/org/feats/note/server/drivers/pg') }
}

const read = (p) => readFileSync(p, 'utf8')

test('scaffold body writes a laid-out feat its body into its layers\' folders, its save behind a port, and mounts it', () => {
  const t = tree()
  try {
    const written = scaffold(t.repo, 'body', 'note')
    const pkg = 'apps/org/feats/note'
    assert.deepEqual(
      written.filter((w) => w.startsWith(pkg)).map((w) => w.slice(pkg.length + 1)),
      ['client/api/views/index.ts', 'package.json', 'server/api/body.ts', 'server/api/index.ts', 'server/drivers/pg/003-body.sql', 'server/drivers/pg/body.ts', 'server/handlers/body.ts', 'server/ports/body.ts', 'shared/models/body.ts', 'shared/models/commands.ts', 'shared/models/index.ts'],
      'every file in its layer\'s folder, a driver and its migration in pg/, and none in src/',
    )
    assert.ok(!existsSync(join(t.ts, 'src')), 'no src/ beside them')
    const handler = read(join(t.ts, 'server/handlers/body.ts'))
    assert.doesNotMatch(handler, /\.query\(/, 'the handler calls no query of its own')
    assert.match(handler, /saveBody\(input: BodySave, deps: Deps, open: OpenBodies\)/)
    assert.match(handler, /import type \{ actions \} from '\.\.\/\.\.\/shared\/models\/commands\.ts'/)
    assert.match(handler, /import type \{ OpenBodies \} from '\.\.\/ports\/body\.ts'/)
    const driver = read(join(t.ts, 'server/drivers/pg/body.ts'))
    assert.match(driver, /SELECT coalesce\(encode\(sha256\(body\), 'hex'\), ''\) AS replaced FROM note\.note WHERE id = \$1 FOR UPDATE/)
    assert.match(driver, /export const bodies: OpenBodies = \(tx: Db\): Bodies =>/)
    const body = read(join(t.ts, 'server/api/body.ts'))
    assert.match(body, /export const saveBody = \(input: BodySave, deps: Deps\) => handle\(input, deps, bodies\)/)
    assert.match(body, /from '\.\.\/drivers\/pg\/body\.ts'/)
    const api = read(join(t.ts, 'server/api/index.ts'))
    assert.match(api, /item: withBody\(item\),/)
    assert.match(api, /export \{ saveBody \} from '\.\/body\.ts'/)
    assert.match(read(join(t.ts, 'shared/models/commands.ts')), /'note:body:save': confluent\(\{ power: 'discuss' \}\),\n\} satisfies Commands/)
    assert.match(read(join(t.ts, 'client/api/views/index.ts')), /page: \{\n\s+body: Body,/)
    // Each relative import of a file it wrote names a file that is there.
    for (const w of written.filter((w) => w.endsWith('.ts'))) {
      for (const [, to] of read(join(t.repo, w)).matchAll(/from '(\.[^']+)'/g)) {
        if (!to.includes('/handlers/index.ts') && !to.includes('/drivers/pg/note.ts') && !to.includes('Create.svelte')) {
          assert.ok(existsSync(join(t.repo, dirname(w), to)), `${w} imports ${to}`)
        }
      }
    }
  } finally {
    rmSync(t.repo, { recursive: true, force: true })
  }
})

test('scaffold comments refuses a laid-out feat, whose threads are written by hand behind its ports, and writes nothing', () => {
  const t = tree()
  try {
    const before = read(join(t.ts, 'server/api/index.ts'))
    assert.throws(() => scaffold(t.repo, 'comments', 'note'), (e) => e instanceof Refused && /apps\/org\/feats\/note is laid out, and its handlers reach the database only through its ports/.test(e.message))
    assert.equal(read(join(t.ts, 'server/api/index.ts')), before)
  } finally {
    rmSync(t.repo, { recursive: true, force: true })
  }
})

test('the scaffold refuses a feat that has a body already, one keyed otherwise, and one there is not, and writes nothing then', () => {
  const t = tree()
  try {
    scaffold(t.repo, 'body', 'note')
    const before = read(join(t.ts, 'server/api/index.ts'))
    assert.throws(() => scaffold(t.repo, 'body', 'note'), (e) => e instanceof Refused && /note has a body already: its models\/commands\.ts declares note:body:save/.test(e.message))
    assert.equal(read(join(t.ts, 'server/api/index.ts')), before, 'nothing is written when refused')
    assert.throws(() => scaffold(t.repo, 'body', 'nothing'), /no feat nothing in apps\/\*\/feats/)
    assert.throws(() => scaffold(t.repo, 'replies', 'note'), /replies is no part to scaffold: body or comments/)
  } finally {
    rmSync(t.repo, { recursive: true, force: true })
  }
  const n = tree('bigint')
  try {
    assert.throws(() => scaffold(n.repo, 'body', 'note'), /note\.note is keyed by an id of bigint: the scaffold writes a record keyed by a text id/)
  } finally {
    rmSync(n.repo, { recursive: true, force: true })
  }
})

test('the scaffold as the CLI runs it prints what it wrote, and a refusal exits 1 saying why', () => {
  const t = tree()
  try {
    const out = execFileSync('node', [tool, 'body', 'note', t.repo], { encoding: 'utf8' })
    assert.match(out, /^scaffold: body for note\n( {2}.*\n)* {2}apps\/org\/feats\/note\/server\/drivers\/pg\/003-body\.sql\n/)
    let refused
    try {
      execFileSync('node', [tool, 'body', 'note', t.repo], { encoding: 'utf8', stdio: 'pipe' })
    } catch (e) {
      refused = e
    }
    assert.equal(refused?.status, 1)
    assert.match(refused.stderr, /scaffold: note has a body already/)
  } finally {
    rmSync(t.repo, { recursive: true, force: true })
  }
})

// The libraries a feat's threads import, by the export each names.
const lib = (l, entry) => join(root, 'apps/org/core/libs', l, 'ts/src', entry)
const libs = { '@cella/org-db': [lib('db', 'index.ts')], '@cella/org-commands': [lib('commands', 'index.ts')], '@cella/org-body/models': [lib('body', 'models/index.ts')] }

test('the threads scaffold comments writes import what they call, each post, resolve and react served by its command, and type-check against core\'s libraries', () => {
  const repo = mkdtempSync(join(tmpdir(), 'scaffold-threads-'))
  try {
    const src = join(repo, 'apps/org/feats/note/src')
    const written = []
    const at = (p, text) => {
      mkdirSync(dirname(join(src, p)), { recursive: true })
      writeFileSync(join(src, p), text)
      if (p.endsWith('.ts')) {
        written.push(join(src, p))
      }
    }
    for (const [layer, name, body] of threads('note', 'notes', ['edit-note'])) {
      at(`${layer}/${name}`, body)
    }
    at('models/commands.ts', `import { confluent, type Commands } from '@cella/org-commands'\n\nexport const actions = {\n${['post', 'resolve', 'react'].map((v) => `  'note:comment:${v}': confluent({ power: 'discuss' }),\n`).join('')}} satisfies Commands\n`)
    const api = read(join(src, 'api/comments.ts'))
    assert.match(api, /^import \{ command, type Db, type Form \} from '@cella\/org-db'$/m, 'the api imports the builder it serves each command by')
    for (const [verb, handler] of [['post', 'postComment'], ['resolve', 'resolveComment'], ['react', 'reactToComment']]) {
      assert.match(api, new RegExp(`^  ${verb}: command\\('note:comment:${verb}', .+, ${handler}\\),$`, 'm'), `${verb} is served by command, its handler ${handler}`)
    }
    assert.doesNotMatch(api, /\baction\(/, 'no builder by the old name')
    const program = ts.createProgram(written, { strict: true, noEmit: true, allowImportingTsExtensions: true, verbatimModuleSyntax: true, skipLibCheck: true, target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, paths: libs })
    const errors = ts
      .getPreEmitDiagnostics(program)
      .filter((d) => d.file?.fileName.startsWith(src))
      .map((d) => `${d.file.fileName.slice(src.length + 1)}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`)
    assert.deepEqual(errors, [])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})
