// The registry: a coop's `app.toml` names the feats it installs and the
// grafts joining them, and the shell's registry is written from it. It
// refuses a feat or a graft the tree lacks, one named twice, a `builtin`
// feat left out, a graft named without a feat it joins and a graft whose
// feats are all installed left out, SQL alone or not, each naming what
// fixes it; it writes a slice's namespace parts after it, calls a slice
// that takes the analytics port with it, and keeps a graft with no client
// side off the client's registry. It writes each plugin it builds its two
// barrels, from its owner's and its host's contracts, and none for one
// whose feats it does not install, and --check refuses a barrel it no
// longer makes; and it lists each plugin it builds in both registries,
// its tie on the client and its effects on the server, and none whose
// host it does not install, --check refusing a registry still naming one.
// It refuses an unmatched plug: a plugin's plug whose socket its host's
// models do not export, a socket one plugin plugs twice, and two feats
// offering one embed kind, each by name, however the plugin binds plug
// and its socket, and passes the tree's own
// timesheet-employment. It writes the feats the build carries, which migrate
// holds the installs to, and --check refuses a stale list. The tree's
// own feats hold France's data, Spain's and the UK's, each read under its
// record, Telar's app.toml makes a build of its own, its country Spain,
// Arbor's one of the United States, California and Oakland, its books in
// the US codes, and Kiln's one of the UK.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BARRELS, BASES, BUILT, CLIENT, DATA, RECORD, SERVER, based, countriesOf, currencies, edged, follows, handle, judged, jurisdictionData, lacking, parse, read, registry, unmatched } from '../registry.mjs'
import { levies } from '../../apps/org/core/libs/vat/ts/src/index.ts'

const tool = new URL('../registry.mjs', import.meta.url).pathname

// A throwaway tree: the feats motion (builtin, with a `circles` part on
// both sides), task and report (its slice a function of the port), the
// grafts motion-task, with both sides, report-task, with a server side
// alone, and motion-report, SQL alone.
function tree() {
  const repo = mkdtempSync(join(tmpdir(), 'cella-registry-'))
  const write = (path, text) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  const pkg = (dir, name, layers) => {
    write(join(dir, 'package.json'), JSON.stringify({ name, exports: Object.fromEntries(Object.keys(layers).map((l) => [`./${l}`, `./src/${l}/index.ts`])) }))
    for (const [layer, text] of Object.entries(layers)) {
      write(join(dir, `src/${layer}/index.ts`), text)
    }
  }
  write('apps/org/feats/motion/feat.toml', 'name = "motion"\ngroup = "governance"\nbuiltin = true\n')
  pkg('apps/org/feats/motion', '@cella/org-motion', {
    api: "export { slice } from './slice.ts'\nexport * as circles from './circles.ts'\nexport * as forms from './forms.ts'\n",
    app: "export const app = {}\nexport * as circles from './circles.ts'\n",
  })
  write('apps/org/feats/motion/src/api/circles.ts', 'export const slice = {}\n')
  write('apps/org/feats/motion/src/api/forms.ts', 'export const kinds = []\n')
  write('apps/org/feats/motion/src/app/circles.ts', 'export const app = {}\n')
  write('apps/org/feats/task/feat.toml', 'name = "task"\ngroup = "work"\nbuiltin = false\n')
  pkg('apps/org/feats/task', '@cella/org-task', { api: 'export const slice = {}\n', app: 'export const app = {}\n' })
  write('apps/org/feats/report/feat.toml', 'name = "report"\ngroup = "office"\nbuiltin = false\n')
  pkg('apps/org/feats/report', '@cella/org-report', { api: 'export function slice(port) {\n  return {}\n}\n', app: 'export const app = {}\n' })
  pkg('apps/org/grafts/motion-task', '@cella/org-graft-motion-task', { api: 'export const slice = {}\n', app: 'export const app = {}\n' })
  pkg('apps/org/grafts/report-task', '@cella/org-graft-report-task', { api: 'export const slice = {}\n' })
  write('apps/org/core/notary/rs/src/surface.rs', "INSERT INTO cella.currency (code, exponent)\nSELECT c, 2 FROM unnest(ARRAY['CAD','EUR']) c;\nSELECT c, 0 FROM unnest(ARRAY['ISK']) c;\nREVOKE ALL ON cella.currency FROM PUBLIC;\n")
  write('apps/org/grafts/motion-report/server/drivers/pg/001-motion-report.sql', '')
  return repo
}

// A jurisdiction record, which an app.toml the tool writes from names.
const FR = '\n[jurisdiction]\ncountry = "FR"\ncurrency = "EUR"\n'

const app = (feats, grafts) => ({ coop: 'Test', feats, grafts })
const refusals = (feats, grafts) => registry(read(tree()), app(feats, grafts)).errors

test('an app.toml parses its coop and its two lists, over lines and past comments', () => {
  assert.deepEqual(parse('# Test\ncoop = "Test"\nfeats = [\n  "motion", # builtin\n  "task",\n]\ngrafts = ["motion-task"]\n'), {
    coop: 'Test',
    feats: ['motion', 'task'],
    grafts: ['motion-task'],
    jurisdiction: null,
  })
})

test('an app.toml parses its jurisdiction record, a table after its lists', () => {
  assert.deepEqual(parse('coop = "Test"\nfeats = []\ngrafts = []\n[jurisdiction]\ncountry = "CA"\nsubdivision = "CA-QC"\ncurrency = "CAD"\nfiscal_year = "04-01"\n').jurisdiction, {
    country: 'CA',
    subdivision: 'CA-QC',
    currency: 'CAD',
    fiscal_year: '04-01',
  })
})

test('a whole app.toml writes both registries, parts after their slice and the port passed', () => {
  const made = registry(read(tree()), app(['motion', 'task', 'report'], ['motion-task', 'report-task', 'motion-report']))
  assert.deepEqual(made.errors, [])
  assert.match(made.server, /import \{ slice as motion, circles as motionCircles \} from '@cella\/org-motion\/api'/)
  assert.doesNotMatch(made.server, /forms/, 'a namespace holding no slice is no part')
  assert.match(made.server, /import \{ port \} from '\.\.\/analytics\.ts'/)
  assert.match(made.server, /installed: Slice\[\] = \[\n {2}motion,\n {2}motionCircles\.slice,\n {2}task,\n {2}report\(port\),\n {2}motionTask,\n {2}reportTask,\n\]/)
  assert.match(made.client, /installed: App\[\] = \[\n {2}motion,\n {2}motionCircles\.app,\n {2}task,\n {2}report,\n {2}motionTask,\n\]/)
  assert.doesNotMatch(made.client, /report-task|reportTask|\(port\)/, 'a graft with no client side stays off the client')
})

test("a slice whose app exports its views by core's specs is mounted by spec, the others listed as their App", () => {
  const repo = tree()
  writeFileSync(join(repo, 'apps/org/feats/task/src/app/index.ts'), 'export const views = []\n')
  const made = registry(read(repo), app(['motion', 'task', 'report'], ['motion-task', 'report-task', 'motion-report']))
  assert.deepEqual(made.errors, [])
  assert.match(made.client, /import \{ mounted \} from '@cella\/org-ui'/)
  assert.match(made.client, /import \{ views as task \} from '@cella\/org-task\/app'/)
  assert.match(made.client, /installed: App\[\] = \[\n {2}motion,\n {2}motionCircles\.app,\n {2}mounted\('task', task\),\n {2}report,\n {2}motionTask,\n\]/)
  assert.doesNotMatch(registry(read(tree()), app(['motion', 'task', 'report'], ['motion-task', 'report-task', 'motion-report'])).client, /mounted/, 'no slice declaring views, no mount')
})

test('a slice exporting the collections it extends beside its views is mounted with them', () => {
  const repo = tree()
  writeFileSync(join(repo, 'apps/org/feats/task/src/app/index.ts'), 'export const extensions = { people: {} }\nexport const views = []\n')
  const made = registry(read(repo), app(['motion', 'task', 'report'], ['motion-task', 'report-task', 'motion-report']))
  assert.deepEqual(made.errors, [])
  assert.match(made.client, /import \{ views as task, extensions as taskExtensions \} from '@cella\/org-task\/app'/)
  assert.match(made.client, /mounted\('task', task, taskExtensions\)/)
})

test('a slice exporting its settings pages beside its views is mounted with them', () => {
  const repo = tree()
  writeFileSync(join(repo, 'apps/org/feats/task/src/app/index.ts'), 'export const settings = {}\nexport const views = []\n')
  const made = registry(read(repo), app(['motion', 'task', 'report'], ['motion-task', 'report-task', 'motion-report']))
  assert.deepEqual(made.errors, [])
  assert.match(made.client, /import \{ views as task, settings as taskSettings \} from '@cella\/org-task\/app'/)
  assert.match(made.client, /mounted\('task', task, undefined, taskSettings\)/)
})

test('a feat or a graft the tree lacks is refused, core named as a feat with it', () => {
  const errors = refusals(['motion', 'circle'], ['motion-meeting'])
  assert.ok(errors.some((e) => /names the feat circle, which apps\/org\/feats\/ does not hold: remove it, or name a feat above core/.test(e)))
  assert.ok(errors.some((e) => /names the graft motion-meeting, which apps\/org\/grafts\/ does not hold: remove it/.test(e)))
})

test('a name given twice is refused', () => {
  assert.ok(refusals(['motion', 'task', 'motion'], ['motion-task']).some((e) => /names motion twice: name it once/.test(e)))
})

test('a builtin feat left out is refused', () => {
  assert.deepEqual(refusals(['task'], []), ["motion is builtin, in every coop's build: add it to apps/org/app.toml's feats"])
})

test('a graft named without a feat it joins is refused', () => {
  assert.deepEqual(refusals(['motion'], ['motion-task']), [
    'the graft motion-task joins task, which apps/org/app.toml does not install: install it, or remove the graft',
  ])
})

test('a graft whose feats are all installed is refused left out, one of SQL alone too', () => {
  assert.deepEqual(refusals(['motion', 'task', 'report'], ['motion-task', 'report-task']), [
    'the graft motion-report joins motion, report, every one installed, and apps/org/app.toml leaves it out: add it to its grafts',
  ])
  assert.deepEqual(refusals(['motion', 'task'], []), [
    'the graft motion-task joins motion, task, every one installed, and apps/org/app.toml leaves it out: add it to its grafts',
  ])
})

test('a folder holding only installed modules and build output is no slice, as a checkout keeps of one folded away', () => {
  const repo = tree()
  for (const path of ['apps/org/grafts/motion-report-task/node_modules/x/index.js', 'apps/org/grafts/motion-report-task/dist/index.js', 'apps/org/plugins/task-motion/ts/node_modules/x/index.js']) {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), '')
  }
  const held = read(repo)
  assert.deepEqual([...held.grafts.keys()], ['motion-report', 'motion-task', 'report-task'])
  assert.deepEqual(held.plugins, [])
  assert.deepEqual(registry(held, app(['motion', 'task', 'report'], ['motion-task', 'report-task', 'motion-report'])).errors, [])
  rmSync(repo, { recursive: true, force: true })
})

test('--check fails on a registry its app.toml no longer makes, and passes once written', () => {
  const repo = tree()
  writeFileSync(join(repo, 'apps/org/app.toml'), 'coop = "Test"\nfeats = ["motion", "task"]\ngrafts = ["motion-task"]\n' + FR)
  mkdirSync(join(repo, dirname(CLIENT)), { recursive: true })
  mkdirSync(join(repo, dirname(SERVER)), { recursive: true })
  writeFileSync(join(repo, CLIENT), '')
  const stale = spawnSync(process.execPath, [tool, '--check', repo], { encoding: 'utf8' })
  assert.equal(stale.status, 1)
  assert.match(stale.stderr, /apps\/org\/core\/shells\/web\/src\/lib\/feats\/registry\.ts is not what apps\/org\/app\.toml makes: run `cella registry`/)
  const wrote = spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' })
  assert.equal(wrote.status, 0, wrote.stderr)
  assert.equal(spawnSync(process.execPath, [tool, '--check', repo], { encoding: 'utf8' }).status, 0)
  assert.match(readFileSync(join(repo, SERVER), 'utf8'), /^\/\/ Generated by `cella registry` from apps\/org\/app\.toml, Test's build/)
  const other = join(repo, 'other.toml')
  writeFileSync(other, 'coop = "Other"\nfeats = ["task"]\ngrafts = []\n')
  const refused = spawnSync(process.execPath, [tool, '--app', other, repo], { encoding: 'utf8' })
  assert.equal(refused.status, 1)
  assert.match(refused.stderr, /motion is builtin, in every coop's build: add it to other\.toml's feats/)
})

test('the libraries\' base currency is its jurisdiction\'s, --check failing on a stale one, and an app.toml naming none is refused', () => {
  const repo = tree()
  const toml = join(repo, 'apps/org/app.toml')
  writeFileSync(toml, 'coop = "Test"\nfeats = ["motion"]\ngrafts = []\n' + FR.replace('EUR', 'ISK'))
  assert.equal(spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' }).status, 0)
  for (const rel of BASES) {
    assert.match(readFileSync(join(repo, rel), 'utf8'), /^export const base = 'ISK'$/m)
  }
  writeFileSync(toml, 'coop = "Test"\nfeats = ["motion"]\ngrafts = []\n' + FR)
  const stale = spawnSync(process.execPath, [tool, '--check', repo], { encoding: 'utf8' })
  assert.equal(stale.status, 1)
  assert.match(stale.stderr, /apps\/org\/core\/libs\/db\/ts\/src\/jurisdiction\.ts is not what apps\/org\/app\.toml makes/)
  writeFileSync(toml, 'coop = "Test"\nfeats = ["motion"]\ngrafts = []\n')
  const none = spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' })
  assert.equal(none.status, 1)
  assert.match(none.stderr, /apps\/org\/app\.toml names no \[jurisdiction\]: name the coop's, with its country and base currency/)
})

// The tree with the plugin task-motion: motion, its host, declares a
// socket in its models, another under an alias, one it imports and
// exports, and one it does not export, and has two public ops; task, its owner, shares
// plugs in its bindings. The plugin's own package exports its tie and its
// effects.
function plugged() {
  const repo = tree()
  const write = (path, text) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  const motion = 'apps/org/feats/motion'
  const manifest = JSON.parse(readFileSync(join(repo, motion, 'package.json'), 'utf8'))
  write(join(motion, 'package.json'), JSON.stringify({ ...manifest, exports: { ...manifest.exports, './models': './src/models/index.ts' } }))
  write(join(motion, 'src/models/index.ts'), "export * from './sockets.ts'\nexport { inner as agendaItems } from './inner.ts'\nimport { slots } from './slots.ts'\nexport { slots }\n")
  write(join(motion, 'src/models/sockets.ts'), "export const agendaActions = socket<{ item: string }>('motion', 'agendaActions')\nexport const later = 1\n")
  write(join(motion, 'src/models/slots.ts'), "export const slots = socket('motion', 'slots')\n")
  write(join(motion, 'src/models/inner.ts'), "const hidden = socket('motion', 'hidden')\nconst items = socket('motion', 'agendaItems')\nexport { items as inner }\n")
  const task = 'apps/org/feats/task'
  const owner = JSON.parse(readFileSync(join(repo, task, 'package.json'), 'utf8'))
  write(join(task, 'package.json'), JSON.stringify({ ...owner, exports: { ...owner.exports, './bindings': './src/bindings/index.ts' } }))
  write('apps/org/plugins/task-motion/ts/package.json', JSON.stringify({ name: '@cella/org-plugin-task-motion', exports: { './app': './src/app/index.ts', './api': './src/api/index.ts' } }))
  write('apps/org/plugins/task-motion/ts/src/app/index.ts', "export const tie = { name: 'task-motion', plugs: [] }\n")
  write('apps/org/plugins/task-motion/ts/src/api/index.ts', "export const plugin = { name: 'task-motion', effects: [] }\n")
  write('apps/org/public.json', JSON.stringify({ 'motion:motion:close': {}, 'motion:motion:propose': {}, 'task:task:create': {} }))
  return repo
}

test('each plugin built gets its two barrels: its owner\'s plugs and api, its host\'s sockets and public domain events', () => {
  const made = registry(read(plugged()), app(['motion', 'task'], ['motion-task'])).barrels
  assert.deepEqual([...made.keys()], ['src/task-motion/client.ts', 'src/task-motion/server.ts', 'package.json'])
  assert.match(made.get('src/task-motion/client.ts'), /\nexport \* from '@cella\/org-task\/bindings'\nexport \{ agendaActions, agendaItems, slots \} from '@cella\/org-motion\/models'\n$/)
  assert.match(made.get('src/task-motion/server.ts'), /\nimport \{ domainEvent \} from '@cella\/org-db'\nexport \{ slice as owner \} from '@cella\/org-task\/api'\nexport const events = \{ motionClose: domainEvent\('motion:motion:close'\), motionPropose: domainEvent\('motion:motion:propose'\) \} as const\n$/)
  assert.deepEqual(JSON.parse(made.get('package.json')), {
    name: '@cella/plugin',
    private: true,
    type: 'module',
    exports: { './task-motion/client': './src/task-motion/client.ts', './task-motion/server': './src/task-motion/server.ts' },
    dependencies: { '@cella/org-db': 'workspace:*', '@cella/org-motion': 'workspace:*', '@cella/org-task': 'workspace:*' },
  })
})

test('a public domain event is named in its barrel by its noun and verb, the handle a plugin hooks', () => {
  assert.equal(handle('meeting:item:agree'), 'itemAgree')
  assert.equal(handle('motion:motion:close'), 'motionClose')
  assert.equal(handle('circle:circle_role:grant-power'), 'circleRoleGrantPower')
})

test('a plugin whose owner and host the coop installs is listed in both registries, its tie and its effects', () => {
  const made = registry(read(plugged()), app(['motion', 'task'], ['motion-task']))
  assert.deepEqual(made.errors, [])
  assert.match(made.client, /^import type \{ App, Tie \} from '@cella\/org-ui'$/m)
  assert.match(made.client, /^import \{ tie as taskMotion \} from '@cella\/org-plugin-task-motion\/app'$/m)
  assert.match(made.client, /\nexport const plugins: readonly Tie\[\] = Object\.freeze\(\[taskMotion\]\)\n$/)
  assert.match(made.server, /^import type \{ Plugin, Slice \} from '@cella\/org-db'$/m)
  assert.match(made.server, /^import \{ plugin as taskMotion \} from '@cella\/org-plugin-task-motion\/api'$/m)
  assert.match(made.server, /\nexport const plugins: readonly Plugin\[\] = Object\.freeze\(\[taskMotion\]\)\n$/)
})

test("the server's registry lists a plugin along a requirement edge, whose host requires its owner or which it requires, and no other", () => {
  const held = read(plugged())
  assert.match(registry(held, app(['motion', 'task'], ['motion-task'])).server, /\nexport const along: readonly string\[\] = Object\.freeze\(\[\]\)\n/)
  held.feats.get('motion').requires = ['task']
  const made = registry(held, app(['motion', 'task'], ['motion-task']))
  assert.match(made.server, /\nexport const along: readonly string\[\] = Object\.freeze\(\['task-motion'\]\)\n/)
  assert.doesNotMatch(made.client, /along/)
  held.feats.get('motion').requires = []
  held.feats.get('task').requires = ['motion']
  assert.deepEqual(edged(held, ['task-motion']), ['task-motion'])
  assert.deepEqual(edged(read(plugged()), ['task-motion']), [])
})

test("cella migrate lets each of the owner's public ops follow each of its host's for a plugin along a requirement edge alone, and no op that is not public", () => {
  const held = read(plugged())
  const ops = ['motion:motion:propose', 'motion:motion:close', 'task:task:create', 'note:note:write']
  assert.deepEqual(follows(held, ['task-motion'], ops), [], 'a plain plugin registers no follows')
  held.feats.get('motion').requires = ['task']
  assert.deepEqual(follows(held, ['task-motion'], ops), [
    { cause: 'motion:motion:propose', op: 'task:task:create', plugin: 'task-motion' },
    { cause: 'motion:motion:close', op: 'task:task:create', plugin: 'task-motion' },
  ], 'a write task serves but declares no op of public, as task:task:move, has no row, and a carried call of it fails in the shell (plugin.test.ts)')
})

test('a plugin whose host the coop does not install is left out of both registries', () => {
  // motion, the host, made optional here, so a coop may leave it out.
  const held = read(plugged())
  held.feats.get('motion').builtin = false
  const made = registry(held, app(['task'], []))
  assert.deepEqual(made.errors, [])
  for (const side of [made.client, made.server]) {
    assert.doesNotMatch(side, /task-motion|taskMotion/)
    assert.match(side, /\nexport const plugins: readonly (Tie|Plugin)\[\] = Object\.freeze\(\[\]\)\n$/)
  }
})

test('--check refuses a registry still naming a plugin whose feat app.toml no longer installs', () => {
  const repo = plugged()
  const toml = join(repo, 'apps/org/app.toml')
  writeFileSync(toml, 'coop = "Test"\nfeats = ["motion", "task"]\ngrafts = ["motion-task"]\n' + FR)
  assert.equal(spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' }).status, 0)
  assert.match(readFileSync(join(repo, CLIENT), 'utf8'), /taskMotion/)
  // motion, the host, is builtin, so here the owner is the feat left out.
  writeFileSync(toml, 'coop = "Test"\nfeats = ["motion"]\ngrafts = []\n' + FR)
  const stale = spawnSync(process.execPath, [tool, '--check', repo], { encoding: 'utf8' })
  assert.equal(stale.status, 1)
  assert.match(stale.stderr, /apps\/org\/core\/shells\/web\/src\/lib\/feats\/registry\.ts is not what apps\/org\/app\.toml makes: run `cella registry`/)
  assert.match(stale.stderr, /apps\/org\/core\/shells\/web\/src\/lib\/server\/feats\/registry\.ts is not what apps\/org\/app\.toml makes: run `cella registry`/)
  assert.equal(spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' }).status, 0)
  assert.doesNotMatch(readFileSync(join(repo, CLIENT), 'utf8'), /taskMotion/)
  assert.doesNotMatch(readFileSync(join(repo, SERVER), 'utf8'), /taskMotion/)
  rmSync(repo, { recursive: true, force: true })
})

test('a plugin whose owner or host the coop does not install gets no barrels', () => {
  assert.equal(registry(read(plugged()), app(['motion'], [])).barrels.size, 0)
})

test('--check fails on a barrel missing or stale, and on one no plugin built makes; writing makes and removes them', () => {
  const repo = plugged()
  writeFileSync(join(repo, 'apps/org/app.toml'), 'coop = "Test"\nfeats = ["motion", "task"]\ngrafts = ["motion-task"]\n' + FR)
  assert.equal(spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' }).status, 0)
  assert.ok(existsSync(join(repo, BARRELS, 'src/task-motion/server.ts')))
  rmSync(join(repo, BARRELS, 'src/task-motion/server.ts'))
  writeFileSync(join(repo, BARRELS, 'src/task-motion/client.ts'), 'export {}\n')
  const lacking = spawnSync(process.execPath, [tool, '--check', repo], { encoding: 'utf8' })
  assert.equal(lacking.status, 1)
  assert.match(lacking.stderr, /apps\/org\/core\/registry\/ts\/src\/task-motion\/server\.ts is not what apps\/org\/app\.toml makes/)
  assert.match(lacking.stderr, /apps\/org\/core\/registry\/ts\/src\/task-motion\/client\.ts is not what apps\/org\/app\.toml makes/)
  assert.equal(spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' }).status, 0)
  assert.equal(spawnSync(process.execPath, [tool, '--check', repo], { encoding: 'utf8' }).status, 0)
  writeFileSync(join(repo, 'apps/org/app.toml'), 'coop = "Test"\nfeats = ["motion"]\ngrafts = []\n' + FR)
  const stale = spawnSync(process.execPath, [tool, '--check', repo], { encoding: 'utf8' })
  assert.equal(stale.status, 1)
  assert.match(stale.stderr, /apps\/org\/core\/registry\/ts\/src\/task-motion\/client\.ts is a barrel apps\/org\/app\.toml does not make: run `cella registry`/)
  assert.equal(spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' }).status, 0)
  assert.ok(!existsSync(join(repo, BARRELS, 'src/task-motion/server.ts')))
  assert.equal(spawnSync(process.execPath, [tool, '--check', repo], { encoding: 'utf8' }).status, 0)
})

test('a jurisdiction record is refused without a country, with a currency the notary lacks, a subdivision outside its country or a fiscal year no year starts', () => {
  const held = new Set(['EUR', 'CAD'])
  assert.deepEqual(judged({ country: 'CA', subdivision: 'CA-QC', currency: 'CAD', fiscal_year: '04-01' }, 'app.toml', held), [])
  assert.deepEqual(judged(null, 'app.toml', held), ["app.toml names no [jurisdiction]: name the coop's, with its country and base currency"])
  assert.deepEqual(judged({ currency: 'ZZZ', subdivision: 'US-CA', fiscal_year: '02-29' }, 'app.toml', held), [
    "app.toml's [jurisdiction] country is missing: name it by its ISO 3166-1 code, FR",
    "app.toml's [jurisdiction] subdivision is US-CA: name the state or province by its ISO 3166-2 code, the country's code first",
    "app.toml's [jurisdiction] currency is ZZZ: name the coop's base currency by an ISO 4217 code the notary holds, EUR",
    'app.toml\'s [jurisdiction] fiscal_year is 02-29: name the day it starts as "MM-DD", one every year has',
  ])
  assert.deepEqual(judged({ country: 'FR', currency: 'EUR', fiscal_year: '13-01', locality: '' }, 'app.toml', held).length, 2)
  assert.deepEqual(judged({ country: 'FR', currency: 'EUR', rounding: 'up' }, 'app.toml', held), [
    "app.toml's [jurisdiction] rounding is up: name one of half-away-from-zero, half-even, toward-zero, away-from-zero, or leave it out for half-away-from-zero",
  ])
})

test('the feats the build carries are those its app.toml names, which migrate holds the installs to, --check failing on a stale list', () => {
  const repo = tree()
  writeFileSync(join(repo, 'apps/org/app.toml'), 'coop = "Test"\nfeats = ["task", "motion"]\ngrafts = ["motion-task"]\n' + FR)
  assert.equal(spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' }).status, 0)
  assert.deepEqual(JSON.parse(readFileSync(join(repo, BUILT), 'utf8')), ['motion', 'task'])
  writeFileSync(join(repo, BUILT), '["motion"]\n')
  const stale = spawnSync(process.execPath, [tool, '--check', repo], { encoding: 'utf8' })
  assert.equal(stale.status, 1)
  assert.match(stale.stderr, /apps\/org\/core\/feats\/circle\/built\.json is not what apps\/org\/app\.toml makes: run `cella registry`/)
})

test('another app.toml makes its own record and base, which migrate and the libraries read alike', () => {
  const repo = tree()
  const other = join(repo, 'other.toml')
  writeFileSync(other, 'coop = "Other"\nfeats = ["motion"]\ngrafts = []\n[jurisdiction]\ncountry = "CA"\nsubdivision = "CA-QC"\ncurrency = "CAD"\nfiscal_year = "04-01"\nrounding = "half-even"\n')
  const wrote = spawnSync(process.execPath, [tool, '--app', other, repo], { encoding: 'utf8' })
  assert.equal(wrote.status, 0, wrote.stderr)
  assert.deepEqual(JSON.parse(readFileSync(join(repo, RECORD), 'utf8')), { country: 'CA', subdivision: 'CA-QC', locality: null, currency: 'CAD', fiscal_month: 4, fiscal_day: 1, rounding: 'half-even' })
  for (const rel of BASES) {
    assert.match(readFileSync(join(repo, rel), 'utf8'), /^export const base = 'CAD'$/m)
    assert.match(readFileSync(join(repo, rel), 'utf8'), /^export const rounding = 'half-even'$/m)
    assert.match(readFileSync(join(repo, rel), 'utf8'), /^export const country = 'CA'$/m)
  }
  assert.equal(spawnSync(process.execPath, [tool, '--check', '--app', other, repo], { encoding: 'utf8' }).status, 0)
})

test('each installed slice\'s data for the record\'s country is the data migrate writes, plain data alone', () => {
  const repo = tree()
  const write = (path, text) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  const models = (dir, name) => {
    const file = join(repo, dir, 'package.json')
    const manifest = JSON.parse(readFileSync(file, 'utf8'))
    writeFileSync(file, JSON.stringify({ name, exports: { ...manifest.exports, './models': './src/models/index.ts' } }))
    write(join(dir, 'src/models/index.ts'), "export * from './jurisdiction.ts'\n")
    write(join(dir, 'src/models/jurisdiction.ts'), 'export type Data = { codes: Record<string, string> }\n')
  }
  models('apps/org/feats/task', '@cella/org-task')
  models('apps/org/feats/report', '@cella/org-report')
  write('apps/org/feats/task/src/models/jurisdictions/fr.ts', "import type { Data } from '../jurisdiction.ts'\n\nexport default { FR: { codes: { bank: '512' } } } satisfies Record<string, Data>\n")
  write('apps/org/feats/task/src/models/jurisdictions/ca.ts', "export default { CA: { codes: { bank: '1000' } } }\n")
  write('apps/org/feats/report/src/models/jurisdictions/fr.ts', "export default { FR: { codes: { bank: '5120' } } }\n")
  const toml = join(repo, 'apps/org/app.toml')
  // Report is not installed, so its data is not the build's; Canada's is
  // not France's.
  writeFileSync(toml, 'coop = "Test"\nfeats = ["motion", "task"]\ngrafts = ["motion-task"]\n' + FR)
  const wrote = spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' })
  assert.equal(wrote.status, 0, wrote.stderr)
  assert.deepEqual(JSON.parse(readFileSync(join(repo, DATA), 'utf8')), { task: { codes: { bank: '512' } } })
  assert.equal(spawnSync(process.execPath, [tool, '--check', repo], { encoding: 'utf8' }).status, 0)
  write('apps/org/feats/task/src/models/jurisdictions/fr.ts', "export default { FR: { codes: { bank: '5121' } } }\n")
  const stale = spawnSync(process.execPath, [tool, '--check', repo], { encoding: 'utf8' })
  assert.equal(stale.status, 1)
  assert.match(stale.stderr, /apps\/org\/core\/notary\/jurisdiction-data\.json is not what apps\/org\/app\.toml makes/)
  // The file is read, never run: anything but type imports and one
  // default export of literals is refused, naming where.
  const refused = [
    ["import { x } from './x.ts'\n\nexport default { codes: x }\n", /fr\.ts:1 holds import \{ x \} from '\.\/x\.ts'/],
    ["export default { codes: { bank: () => 512 } }\n", /fr\.ts:1 \(\) => 512 is no literal/],
    ["export default { codes: { bank: String(512) } }\n", /fr\.ts:1 String\(512\) is no literal/],
    ["export default { codes: { bank: await import('./x.ts') } }\n", /fr\.ts:1 await import/],
    ["const bank = '512'\nexport default { codes: { bank } }\n", /fr\.ts:1 holds const bank = '512'/],
    ["export default { codes: { ['bank']: '512' } }\n", /fr\.ts:1 \['bank'\]: '512' is no literal/],
    ["export default { codes: { ...{ bank: '512' } } }\n", /is no literal/],
    ["globalThis.x = 1\nexport default { codes: {} }\n", /fr\.ts:1 holds globalThis\.x = 1/],
    ["export default ['512']\n", /fr\.ts:1 exports no object by default/],
    ["export const codes = { bank: '512' }\n", /fr\.ts:1 holds export const codes/],
    ["export default { FR: { codes: { bank: '512' } }\n", /fr\.ts:2 does not parse/],
    ["export default { FR: { codes: {} }, FR: { codes: {} } }\n", /fr\.ts:1 FR: \{ codes: \{\} \} is no literal/],
  ]
  for (const [text, why] of refused) {
    write('apps/org/feats/task/src/models/jurisdictions/fr.ts', text)
    const run = spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' })
    assert.equal(run.status, 1, text)
    assert.match(run.stderr, why, text)
    assert.match(run.stderr, /jurisdiction data is plain data, its type imported alone and its default export literals/, text)
  }
  // Literals of every kind, as const or satisfying a shape, are read.
  write('apps/org/feats/task/src/models/jurisdictions/fr.ts', "import type { Data } from '../jurisdiction.ts'\n\nexport default { FR: { codes: { bank: '512' }, rate: -1.5, on: true, none: null, list: [1, 'a'], 'a-b': `x` } } as const satisfies Record<string, Data>\n")
  assert.equal(spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' }).status, 0)
  assert.deepEqual(JSON.parse(readFileSync(join(repo, DATA), 'utf8')).task, { codes: { bank: '512' }, rate: -1.5, on: true, none: null, list: [1, 'a'], 'a-b': 'x' })
})

// A slice's file for a country, by level: the country whole, a state or
// province and a locality what they change of it.
const US = "export default {\n  US: { tax: { rate: '0', name: 'none' }, language: 'en', codes: ['1000'] },\n  'US-CA': { tax: { rate: '7.25' }, codes: ['1100'] },\n  'US-CA/San Francisco': { tax: { rate: '8.625' } },\n  'US-NY': { tax: { rate: '4' } },\n}\n"

test('a slice\'s data is the levels the record names merged, the most specific winning, and a level outside its country refused', () => {
  const repo = tree()
  const write = (path, text) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  const file = join(repo, 'apps/org/feats/task/package.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), exports: { ...JSON.parse(readFileSync(file, 'utf8')).exports, './models': './src/models/index.ts' } }))
  write('apps/org/feats/task/src/models/index.ts', 'export {}\n')
  write('apps/org/feats/task/src/models/jurisdictions/us.ts', US)
  const toml = join(repo, 'apps/org/app.toml')
  const app = (j) => writeFileSync(toml, 'coop = "Test"\nfeats = ["motion", "task"]\ngrafts = ["motion-task"]\n[jurisdiction]\ncountry = "US"\ncurrency = "CAD"\n' + j)
  const data = () => {
    const run = spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    return JSON.parse(readFileSync(join(repo, DATA), 'utf8')).task
  }
  app('')
  assert.deepEqual(data(), { tax: { rate: '0', name: 'none' }, language: 'en', codes: ['1000'] })
  app('subdivision = "US-CA"\n')
  assert.deepEqual(data(), { tax: { rate: '7.25', name: 'none' }, language: 'en', codes: ['1100'] })
  app('subdivision = "US-CA"\nlocality = "San Francisco"\n')
  assert.deepEqual(data(), { tax: { rate: '8.625', name: 'none' }, language: 'en', codes: ['1100'] })
  // A locality with no level of its own, in a state that sets none, reads
  // the country's.
  app('subdivision = "US-TX"\nlocality = "Austin"\n')
  assert.deepEqual(data(), { tax: { rate: '0', name: 'none' }, language: 'en', codes: ['1000'] })
  // The registry's view lists each level as the file writes it, and writes
  // nothing: the tree reads the same, file by file, after every view.
  const files = () =>
    Object.fromEntries(
      readdirSync(repo, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name))
        .sort()
        .map((path) => [path, readFileSync(path, 'utf8')]),
    )
  const before = files()
  const view = spawnSync(process.execPath, [tool, '--view', 'US', repo], { encoding: 'utf8' })
  assert.equal(view.status, 0, view.stderr)
  assert.deepEqual(Object.keys(JSON.parse(view.stdout).task), ['US', 'US-CA', 'US-CA/San Francisco', 'US-NY'])
  assert.deepEqual(JSON.parse(spawnSync(process.execPath, [tool, '--view', 'FR', repo], { encoding: 'utf8' }).stdout), {})
  assert.match(spawnSync(process.execPath, [tool, '--view', 'us', repo], { encoding: 'utf8' }).stderr, /--view names us: name a country by its ISO 3166-1 code, FR/)
  assert.deepEqual(files(), before)
  for (const [text, why] of [
    ["export default { US: {}, 'CA-QC': {} }\n", /us\.ts sets the level CA-QC, which is not US, a state or province of it by its ISO 3166-2 code, or a locality after either and a slash/],
    ["export default { 'US-CA': {} }\n", /us\.ts sets nothing for US itself: give the country its data whole, the levels under it what they change/],
  ]) {
    write('apps/org/feats/task/src/models/jurisdictions/us.ts', text)
    const run = spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' })
    assert.equal(run.status, 1, text)
    assert.match(run.stderr, why, text)
  }
})

test('the tree\'s feats under Spain\'s record hold Spain\'s data, the journal\'s and the chart\'s, invoice\'s mentions, and France\'s under France\'s', () => {
  const repo = fileURLToPath(new URL('../..', import.meta.url))
  const app = parse(readFileSync(join(repo, 'apps/org/app.toml'), 'utf8'))
  const spain = jurisdictionData(repo, { ...app, jurisdiction: { country: 'ES', currency: 'EUR', fiscal_year: '01-01' } })
  assert.deepEqual(spain.errors, [])
  assert.deepEqual(Object.keys(spain.data).sort(), ['account', 'expense', 'invoice', 'transaction'])
  assert.deepEqual(spain.data.account, { codes: { 'paid-capital': '100' } })
  assert.equal(spain.data.transaction.codes.bank, '572')
  assert.equal(spain.data.transaction.codes['vat-collected'], '477')
  const france = jurisdictionData(repo, app)
  assert.deepEqual(Object.keys(france.data.transaction.codes).sort(), Object.keys(spain.data.transaction.codes).sort())
  assert.deepEqual(france.data, JSON.parse(readFileSync(join(repo, DATA), 'utf8')))
  const view = spawnSync(process.execPath, [tool, '--view', 'ES', repo], { encoding: 'utf8' })
  assert.equal(view.status, 0, view.stderr)
  assert.deepEqual(Object.keys(JSON.parse(view.stdout)).sort(), ['account', 'expense', 'invoice', 'transaction'])
})

test('Telar\'s app.toml makes a build of its own, refused nothing, its libraries\' country Spain, whose standard VAT rate a line left without one takes', () => {
  const repo = fileURLToPath(new URL('../..', import.meta.url))
  const shown = 'apps/org/fixtures/telar/app.toml'
  const telar = parse(readFileSync(join(repo, shown), 'utf8'))
  assert.equal(telar.coop, 'Telar')
  assert.deepEqual(registry(read(repo), telar, shown).errors, [])
  assert.deepEqual(judged(telar.jurisdiction, shown, currencies(repo)), [])
  const lib = based(telar.jurisdiction.currency, telar.jurisdiction.rounding, shown, telar.jurisdiction.country)
  assert.match(lib, /^export const country = 'ES'$/m)
  assert.match(lib, /^export const base = 'EUR'$/m)
  assert.equal(levies[telar.jurisdiction.country][0].standard, '21')
})

test('Arbor\'s app.toml makes a build of its own, refused nothing, its libraries\' country the United States and its base the dollar, the ledger\'s data the US codes', () => {
  const repo = fileURLToPath(new URL('../..', import.meta.url))
  const shown = 'apps/org/fixtures/arbor/app.toml'
  const arbor = parse(readFileSync(join(repo, shown), 'utf8'))
  assert.equal(arbor.coop, 'Arbor')
  assert.deepEqual(registry(read(repo), arbor, shown).errors, [])
  assert.deepEqual(judged(arbor.jurisdiction, shown, currencies(repo)), [])
  assert.deepEqual([arbor.jurisdiction.subdivision, arbor.jurisdiction.locality], ['US-CA', 'Oakland'])
  const lib = based(arbor.jurisdiction.currency, arbor.jurisdiction.rounding, shown, arbor.jurisdiction.country)
  assert.match(lib, /^export const country = 'US'$/m)
  assert.match(lib, /^export const base = 'USD'$/m)
  const us = jurisdictionData(repo, arbor)
  assert.deepEqual(us.errors, [])
  assert.equal(us.data.transaction.codes.bank, '1010')
  assert.equal(us.data.transaction.codes.supplier, '2000')
  assert.equal(us.data.account.codes['paid-capital'], '3100')
  assert.deepEqual(us.data.invoice, { mentions: ['name', 'seat'], taxed: [], rates: 'cdtfa' }, 'California\'s level names its rate service over the country\'s none')
  assert.equal(us.data.expense.categories[0].code, '6200')
})

test('the tree\'s feats under the UK\'s record hold the UK\'s data, the journal\'s and the chart\'s, invoice\'s mentions, and its registry view lists them', () => {
  const repo = fileURLToPath(new URL('../..', import.meta.url))
  const app = parse(readFileSync(join(repo, 'apps/org/app.toml'), 'utf8'))
  const uk = jurisdictionData(repo, { ...app, jurisdiction: { country: 'GB', currency: 'GBP', fiscal_year: '01-01' } })
  assert.deepEqual(uk.errors, [])
  assert.deepEqual(Object.keys(uk.data).sort(), ['account', 'expense', 'invoice', 'transaction'])
  assert.deepEqual(uk.data.account, { codes: { 'paid-capital': '3000' } })
  assert.equal(uk.data.transaction.codes.bank, '1200')
  assert.equal(uk.data.transaction.codes['vat-collected'], '2200')
  assert.deepEqual(uk.data.invoice, { mentions: ['name', 'seat'], taxed: ['vat'], rates: null })
  assert.deepEqual(uk.data.expense.categories.map((c) => c.code), ['6200', '6210', '6300', '6400', '6410'], 'expense charges the UK\'s overheads')
  assert.ok(uk.data.account.codes['paid-capital'].startsWith(uk.data.transaction.codes.capital), 'share capital begins with the capital role\'s code')
  const france = jurisdictionData(repo, app)
  assert.deepEqual(Object.keys(uk.data.transaction.codes).sort(), Object.keys(france.data.transaction.codes).sort())
  const view = spawnSync(process.execPath, [tool, '--view', 'GB', repo], { encoding: 'utf8' })
  assert.equal(view.status, 0, view.stderr)
  assert.deepEqual(JSON.parse(view.stdout), { account: { GB: uk.data.account }, expense: { GB: uk.data.expense }, invoice: { GB: uk.data.invoice }, transaction: { GB: uk.data.transaction } })
})

test('Kiln\'s app.toml makes a build of its own, refused nothing, its libraries\' country the UK and their base the pound, whose standard VAT rate a line left without one takes', () => {
  const repo = fileURLToPath(new URL('../..', import.meta.url))
  const shown = 'apps/org/fixtures/kiln/app.toml'
  const kiln = parse(readFileSync(join(repo, shown), 'utf8'))
  assert.equal(kiln.coop, 'Kiln')
  assert.deepEqual(registry(read(repo), kiln, shown).errors, [])
  assert.deepEqual(judged(kiln.jurisdiction, shown, currencies(repo)), [])
  assert.deepEqual(jurisdictionData(repo, kiln).errors, [])
  const lib = based(kiln.jurisdiction.currency, kiln.jurisdiction.rounding, shown, kiln.jurisdiction.country)
  assert.match(lib, /^export const country = 'GB'$/m)
  assert.match(lib, /^export const base = 'GBP'$/m)
  assert.equal(levies[kiln.jurisdiction.country][0].standard, '20')
})

test('Ruche\'s app.toml makes a build of its own, refused nothing, its libraries\' country Canada and province Quebec, its base the Canadian dollar, the ledger\'s data the Canadian codes', () => {
  const repo = fileURLToPath(new URL('../..', import.meta.url))
  const shown = 'apps/org/fixtures/ruche/app.toml'
  const ruche = parse(readFileSync(join(repo, shown), 'utf8'))
  assert.equal(ruche.coop, 'Ruche')
  assert.deepEqual(registry(read(repo), ruche, shown).errors, [])
  assert.deepEqual(judged(ruche.jurisdiction, shown, currencies(repo)), [])
  assert.deepEqual([ruche.jurisdiction.subdivision, ruche.jurisdiction.locality], ['CA-QC', 'Montréal'])
  const lib = based(ruche.jurisdiction.currency, ruche.jurisdiction.rounding, shown, ruche.jurisdiction.country, ruche.jurisdiction.subdivision)
  assert.match(lib, /^export const country = 'CA'$/m)
  assert.match(lib, /^export const subdivision: string \| null = 'CA-QC'$/m)
  assert.match(lib, /^export const base = 'CAD'$/m)
  assert.deepEqual(levies['CA-QC'].map((l) => [l.levy, l.standard]), [['vat', '5'], ['qst', '9.975']])
  const ca = jurisdictionData(repo, ruche)
  assert.deepEqual(ca.errors, [])
  assert.equal(ca.data.transaction.codes.bank, '1010')
  assert.equal(ca.data.transaction.codes['vat-collected'], '2200')
  assert.deepEqual(ca.data.transaction.taxes, { qst: { collected: '2210', deductible: '1260' } }, 'Quebec\'s level names the accounts of the QST it stacks')
  assert.equal(ca.data.account.codes['paid-capital'], '3100')
  assert.deepEqual(ca.data.invoice, {
    mentions: ['name', 'seat'], taxed: ['vat'], rates: null,
    levied: { qst: ['qst'] }, numbers: { vat: 'GST/HST registration number', qst: 'QST registration number' },
  }, 'Quebec\'s level asks the QST number where a line carries the QST, and names each number as the PDF prints it')
  assert.deepEqual(ca.data.expense.categories.map((c) => c.code), ['6200', '6210', '6300', '6400', '6410'], 'expense charges Canada\'s customary codes, no French one')
  assert.match(based('EUR', 'half-away-from-zero', 'apps/org/app.toml', 'FR'), /^export const subdivision: string \| null = null$/m)
})

test('an app.toml installing a feat that keeps jurisdiction data and holds none for its country is refused, naming the feat and the country, and one keeping none passes', () => {
  const repo = tree()
  const write = (path, text) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  const file = join(repo, 'apps/org/feats/task/package.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), exports: { ...JSON.parse(readFileSync(file, 'utf8')).exports, './models': './src/models/index.ts' } }))
  write('apps/org/feats/task/src/models/index.ts', 'export {}\n')
  write('apps/org/feats/task/src/models/jurisdictions/fr.ts', "export default { FR: { codes: { bank: '512' } } }\n")
  write('apps/org/feats/task/src/models/jurisdictions/es.ts', "export default { ES: { codes: { bank: '572' } } }\n")
  assert.deepEqual(countriesOf(join(repo, 'apps/org/feats/task/src/models')), ['ES', 'FR'])
  assert.equal(countriesOf(join(repo, 'apps/org/feats/report/src/models')), null, 'report keeps no jurisdiction data')
  const toml = join(repo, 'apps/org/app.toml')
  const germany = '\n[jurisdiction]\ncountry = "DE"\ncurrency = "EUR"\n'
  writeFileSync(toml, 'coop = "Test"\nfeats = ["motion", "task"]\ngrafts = ["motion-task"]\n' + germany)
  const refused = spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' })
  assert.equal(refused.status, 1)
  assert.match(refused.stderr, /task holds no data for DE, the coop's country, only for ES, FR: add its jurisdictions\/de\.ts, or leave it out of app\.toml/)
  assert.ok(!existsSync(join(repo, DATA)), 'a refused build writes nothing')
  // France is one of its countries; a feat keeping none passes in Germany.
  writeFileSync(toml, 'coop = "Test"\nfeats = ["motion", "task"]\ngrafts = ["motion-task"]\n' + FR)
  assert.equal(spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' }).status, 0)
  writeFileSync(toml, 'coop = "Test"\nfeats = ["motion", "report"]\ngrafts = ["motion-report"]\n' + germany)
  const kept = spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' })
  assert.equal(kept.status, 0, kept.stderr)
  // Given Germany's data, task passes there too.
  write('apps/org/feats/task/src/models/jurisdictions/de.ts', "export default { DE: { codes: { bank: '1200' } } }\n")
  writeFileSync(toml, 'coop = "Test"\nfeats = ["motion", "task"]\ngrafts = ["motion-task"]\n' + germany)
  const given = spawnSync(process.execPath, [tool, repo], { encoding: 'utf8' })
  assert.equal(given.status, 0, given.stderr)
})

test('the tree\'s feats keeping jurisdiction data hold France\'s, Spain\'s and the UK\'s, and Germany\'s none', () => {
  const repo = fileURLToPath(new URL('../..', import.meta.url))
  const app = parse(readFileSync(join(repo, 'apps/org/app.toml'), 'utf8'))
  assert.deepEqual(lacking(repo, app, 'FR'), [])
  assert.deepEqual(lacking(repo, app, 'ES'), [])
  assert.deepEqual(lacking(repo, app, 'GB'), [])
  assert.deepEqual(lacking(repo, app, 'DE').map((e) => e.split(' ')[0]), ['invoice', 'account', 'transaction', 'expense'])
})

// The plugin task-motion's tie, its source as written: its plugs, each
// importing its socket from its client barrel, or from elsewhere.
function tied(repo, source) {
  writeFileSync(join(repo, 'apps/org/plugins/task-motion/ts/src/app/index.ts'), source)
  return repo
}
const barrel = "import { plug } from '@cella/org-ui'\nimport { agendaActions, slots as places, QuickCreate } from '@cella/plugin/task-motion/client'\n"

test('a plugin plugging only sockets its host exports, each once, is refused nothing', () => {
  const repo = tied(plugged(), `${barrel}// plug(hidden, …) in a comment is no plug\nexport const tie = { name: 'task-motion', plugs: [plug(agendaActions, QuickCreate), plug(places, QuickCreate, 'Slot')] }\n`)
  assert.deepEqual(registry(read(repo), app(['motion', 'task'], ['motion-task'])).errors, [])
})

test('a plugin plugging a socket its host does not export is refused, naming the plugin, the plug and the host', () => {
  const lacking = tied(plugged(), `${barrel}export const tie = { name: 'task-motion', plugs: [plug(QuickCreate, QuickCreate)] }\n`)
  assert.deepEqual(registry(read(lacking), app(['motion', 'task'], ['motion-task'])).errors, [
    "the plugin task-motion plugs QuickCreate, which motion's models do not export as a socket: export the socket from motion's models, or drop the plug",
  ])
  // A socket taken from anywhere but its barrel, the host's unexported one.
  const elsewhere = tied(plugged(), `import { plug } from '@cella/org-ui'\nimport { hidden } from '@cella/org-motion/models'\nexport const tie = { name: 'task-motion', plugs: [plug(hidden, X)] }\n`)
  assert.deepEqual(registry(read(elsewhere), app(['motion', 'task'], ['motion-task'])).errors, [
    "the plugin task-motion plugs hidden, which it takes from no socket of its barrel @cella/plugin/task-motion/client: plug one of motion's sockets (agendaActions, agendaItems, slots), or drop the plug",
  ])
})

test('a plug is matched however the plugin binds plug and its socket: aliased, off a namespace, with a type argument or written by hand', () => {
  const refused = (source) => registry(read(tied(plugged(), source)), app(['motion', 'task'], ['motion-task'])).errors
  const hidden = "the plugin task-motion plugs hidden, which it takes from no socket of its barrel @cella/plugin/task-motion/client: plug one of motion's sockets (agendaActions, agendaItems, slots), or drop the plug"
  const lacking = "the plugin task-motion plugs QuickCreate, which motion's models do not export as a socket: export the socket from motion's models, or drop the plug"
  const outside = "import { hidden } from '@cella/org-motion/models'\n"
  // plug aliased, and given a local name of its own.
  assert.deepEqual(refused(`import { plug as attach } from '@cella/org-ui'\n${outside}export const tie = { name: 'task-motion', plugs: [attach(hidden, View)] }\n`), [hidden])
  assert.deepEqual(refused(`import { plug } from '@cella/org-ui'\n${outside}const attach = plug\nconst fix = attach\nexport const tie = { name: 'task-motion', plugs: [fix(hidden, View)] }\n`), [hidden])
  // plug off ui's namespace, and called with a type argument.
  assert.deepEqual(refused(`import * as ui from '@cella/org-ui'\n${outside}export const tie = { name: 'task-motion', plugs: [ui.plug(hidden, View), ui['plug'](hidden, View)] }\n`), [hidden, hidden])
  assert.deepEqual(refused(`import { plug as attach } from '@cella/org-ui'\n${outside}export const tie = { name: 'task-motion', plugs: [attach<{ id: string }>(hidden, View)] }\n`), [hidden])
  // A plug written by hand, its socket by key and by shorthand.
  assert.deepEqual(refused(`${outside}const socket = hidden\nexport const tie = { name: 'task-motion', plugs: [{ socket: hidden, component: View }, { socket, component: View }] }\n`), [hidden, hidden.replace('plugs hidden', 'plugs socket')])
  // A socket off the barrel's namespace, or aliased from it, is matched by the name the barrel exports.
  assert.deepEqual(refused(`import { plug } from '@cella/org-ui'\nimport * as task from '@cella/plugin/task-motion/client'\nexport const tie = { name: 'task-motion', plugs: [plug(task.agendaActions, task.QuickCreate), plug(task.QuickCreate, task.QuickCreate)] }\n`), [lacking])
  assert.deepEqual(refused(`import { plug as attach } from '@cella/org-ui'\nimport { slots as places, QuickCreate } from '@cella/plugin/task-motion/client'\nexport const tie = { name: 'task-motion', plugs: [attach<{}>(places, QuickCreate), attach(QuickCreate, QuickCreate)] }\n`), [lacking])
  // plug destructured off ui's namespace, or off a name given the namespace, or its rest.
  assert.deepEqual(refused(`import * as ui from '@cella/org-ui'\n${outside}const { plug: attach } = ui\nexport const tie = { name: 'task-motion', plugs: [attach(hidden, View)] }\n`), [hidden])
  assert.deepEqual(refused(`import * as ui from '@cella/org-ui'\n${outside}const kit = ui\nconst { Card, ...rest } = kit\nconst { plug } = rest\nexport const tie = { name: 'task-motion', plugs: [plug(hidden, Card)] }\n`), [hidden])
  // A use of plug or the namespace it cannot follow is refused, saying where.
  const unread = (at) => `the plugin task-motion uses core's plug where the registry cannot follow it, in ${at}: call plug, or a name a const gives it, in the module that imports it`
  assert.deepEqual(refused(`import { plug } from '@cella/org-ui'\nexport const tie = { name: 'task-motion', plugs: [make(plug)] }\n`), [unread('make(plug)')])
  assert.deepEqual(refused(`import { plug } from '@cella/org-ui'\nexport const attach = plug\nexport const tie = { name: 'task-motion', plugs: [] }\n`), [unread('attach = plug')])
  assert.deepEqual(refused(`import { plug } from '@cella/org-ui'\nexport { plug as attach }\nexport const tie = { name: 'task-motion', plugs: [] }\n`), [unread('plug as attach')])
  assert.deepEqual(refused(`import * as ui from '@cella/org-ui'\nconst k = 'plug'\nexport const tie = { name: 'task-motion', plugs: [ui[k](hidden, View)] }\n`), [unread('ui[k]')])
  assert.deepEqual(refused(`import * as ui from '@cella/org-ui'\nexport const tie = { name: 'task-motion', plugs: [Reflect.get(ui, 'plug')(hidden, View)] }\n`), [unread("Reflect.get(ui, 'plug')")])
  assert.deepEqual(refused(`import * as ui from '@cella/org-ui'\nconst { plug: { call } } = ui\nexport const tie = { name: 'task-motion', plugs: [] }\n`), [unread('{ plug: { call } } = ui')])
  // A type of plug, and the namespace's other members, are no use of it.
  assert.deepEqual(refused(`import * as ui from '@cella/org-ui'\nimport { plug } from '@cella/org-ui'\nimport { agendaActions, QuickCreate } from '@cella/plugin/task-motion/client'\ntype P = ReturnType<typeof plug>\nconst x: typeof ui.plug = plug\nexport const tie: ui.Tie = { name: 'task-motion', plugs: [x(agendaActions, ui.Card ?? QuickCreate)] }\n`), [])
  // A function of another module named plug is no plug.
  assert.deepEqual(refused(`import { plug } from './own.ts'\n${outside}export const tie = { name: 'task-motion', plugs: [] }\nplug(hidden)\n`), [])
})

test('a plug in any source of the plugin is matched: a .tsx module, a component\'s script, a module beside its tie', () => {
  const repo = tied(plugged(), `${barrel}export const tie = { name: 'task-motion', plugs: [plug(agendaActions, QuickCreate)] }\n`)
  const dir = join(repo, 'apps/org/plugins/task-motion/ts/src')
  writeFileSync(join(dir, 'app/more.tsx'), `import { plug } from '@cella/org-ui'\nimport { QuickCreate } from '@cella/plugin/task-motion/client'\nexport const more = plug<{}>(QuickCreate, QuickCreate)\n`)
  mkdirSync(join(dir, 'parts'))
  writeFileSync(join(dir, 'parts/Panel.svelte'), `<script lang="ts">\n  import * as ui from '@cella/org-ui'\n  import { hidden } from '@cella/org-motion/models'\n  const p = ui.plug(hidden, View)\n</script>\n<p>{p}</p>\n`)
  mkdirSync(join(dir, '_tests'))
  writeFileSync(join(dir, '_tests/tie.test.ts'), `import { plug } from '@cella/org-ui'\nplug(nowhere, View)\n`)
  assert.deepEqual(registry(read(repo), app(['motion', 'task'], ['motion-task'])).errors, [
    "the plugin task-motion plugs QuickCreate, which motion's models do not export as a socket: export the socket from motion's models, or drop the plug",
    "the plugin task-motion plugs hidden, which it takes from no socket of its barrel @cella/plugin/task-motion/client: plug one of motion's sockets (agendaActions, agendaItems, slots), or drop the plug",
  ])
})

test('a plugin plugging one socket twice is refused, naming the socket', () => {
  const repo = tied(plugged(), `${barrel}export const tie = { name: 'task-motion', plugs: [plug(agendaActions, QuickCreate), plug(agendaActions, QuickCreate, 'Again')] }\n`)
  assert.deepEqual(registry(read(repo), app(['motion', 'task'], ['motion-task'])).errors, ["the plugin task-motion plugs motion's socket agendaActions twice: plug each socket once"])
})

test('a plugin the coop does not build is not matched', () => {
  const repo = tied(plugged(), `${barrel}export const tie = { name: 'task-motion', plugs: [plug(QuickCreate, QuickCreate)] }\n`)
  assert.deepEqual(registry(read(repo), app(['motion'], [])).errors, [])
})

test('two feats offering one embed kind on core\'s embed socket are refused, naming both and the kind', () => {
  const repo = tree()
  const page = (embed) => `export const app = { name: 'x', collections: { motions: { view: {}, page: { eyebrow: 'X'${embed ? ", embed: { label: 'X' }" : ''} } }, tasks: { page: {} } } }\n`
  writeFileSync(join(repo, 'apps/org/feats/motion/src/app/index.ts'), `${page(true)}export * as circles from './circles.ts'\n`)
  writeFileSync(join(repo, 'apps/org/feats/task/src/app/index.ts'), page(false))
  assert.deepEqual(registry(read(repo), app(['motion', 'task'], ['motion-task'])).errors, [])
  writeFileSync(join(repo, 'apps/org/feats/task/src/app/index.ts'), page(true))
  assert.deepEqual(registry(read(repo), app(['motion', 'task'], ['motion-task'])).errors, [
    "the feats motion and task both offer the embed kind motions on core's embed socket, each its collection motions's page's embed: rename one's collection, or drop its embed",
  ])
  // Uninstalled, task offers nothing.
  assert.deepEqual(registry(read(repo), app(['motion'], [])).errors, [])
})

test('an embed is matched however the app assembles its collections: imported, spread, re-exported or shorthand', () => {
  const repo = tree()
  const feat = (f) => join(repo, `apps/org/feats/${f}/src/app`)
  const errors = () => registry(read(repo), app(['motion', 'task'], ['motion-task'])).errors
  const twice = "the feats motion and task both offer the embed kind motions on core's embed socket, each its collection motions's page's embed: rename one's collection, or drop its embed"
  // motion's collection imported from a module beside its app, its page a name, its embed shorthand.
  writeFileSync(join(feat('motion'), 'motions.ts'), "const embed = { label: 'Motion' }\nconst page = { eyebrow: 'Motion', embed }\nexport const motions = { view: {}, page } satisfies object\n")
  writeFileSync(join(feat('motion'), 'index.ts'), "import { motions } from './motions.ts'\nexport const app = { name: 'motion', collections: { motions } }\nexport * as circles from './circles.ts'\n")
  // task's collections spread from an object re-exported through a module beside it.
  writeFileSync(join(feat('task'), 'own.ts'), "const all = { motions: { page: { ...{ embed: { label: 'X' } } } } }\nexport { all as collections }\n")
  writeFileSync(join(feat('task'), 'shared.ts'), "export * from './own.ts'\n")
  writeFileSync(join(feat('task'), 'index.ts'), "import { collections as theirs } from './shared'\nconst app = { name: 'task', collections: { ...theirs, tasks: { page: {} } } }\nexport { app }\n")
  assert.deepEqual(errors(), [twice])
  writeFileSync(join(feat('task'), 'own.ts'), "export const collections = { motions: { page: {} } }\n")
  assert.deepEqual(errors(), [])
})

test('an embed is matched on views declared by core\'s specs, the collection imported from a module beside them', () => {
  const repo = tree()
  const feat = (f) => join(repo, `apps/org/feats/${f}/src/app`)
  const errors = () => registry(read(repo), app(['motion', 'task'], ['motion-task'])).errors
  const twice = "the feats motion and task both offer the embed kind motions on core's embed socket, each its collection motions's page's embed: rename one's collection, or drop its embed"
  const spec = "import { collection, page, card } from '@cella/org-ui'\n"
  writeFileSync(join(feat('motion'), 'collections.ts'), `${spec}export const motions = collection('motions', { title: 'Motions' })\n`)
  writeFileSync(join(feat('motion'), 'index.ts'), `${spec}import { motions } from './collections.ts'\nconst embed = { label: 'Motion' }\nconst motionPage = page(motions, { eyebrow: 'Motion', embed })\nexport const views = [motions, motionPage]\nexport * as circles from './circles.ts'\n`)
  writeFileSync(join(feat('task'), 'index.ts'), `${spec}const tasks = collection('tasks', {})\nexport const views = Object.freeze([tasks, card(tasks, ['title']), page(tasks, {})])\n`)
  assert.deepEqual(errors(), [])
  assert.deepEqual(read(repo).feats.get('motion').pkg.embeds, ['motions'])
  writeFileSync(join(feat('task'), 'index.ts'), `${spec}const motions = collection('motions', {})\nexport const views = [motions, page(motions, { embed: { label: 'X' } })]\n`)
  assert.deepEqual(errors(), [twice])
})

test('an app whose embeds the registry cannot read is refused, naming the feat and what it cannot read', () => {
  const repo = tree()
  const index = join(repo, 'apps/org/feats/task/src/app/index.ts')
  const refusal = (what) => `the feat task's app offers what the registry cannot read for core's embed socket: ${what}. Declare its views by core's specs, each page's fields an object and its collection named by a string, in its app's modules, so its embeds are matched`
  const errors = (source) => {
    writeFileSync(index, source)
    return registry(read(repo), app(['motion', 'task'], ['motion-task'])).errors
  }
  assert.deepEqual(errors("import { made } from '@cella/org-ui'\nexport const app = { name: 'task', collections: made() }\n"), [refusal('its collections are made()')])
  assert.deepEqual(errors("import { tasks } from '@cella/org-ui'\nexport const app = { name: 'task', collections: { tasks } }\n"), [refusal('its collection tasks is tasks')])
  assert.deepEqual(errors("const k = 'tasks'\nexport const app = { name: 'task', collections: { [k]: { page: {} } } }\n"), [refusal('its collections names a member by [k]')])
  assert.deepEqual(errors("const page = () => ({})\nexport const app = { name: 'task', collections: { tasks: { page: page() } } }\n"), [refusal("its collection tasks's page is page()")])
  assert.deepEqual(errors("export const app = { name: 'task', collections: { tasks: { ...view(), page: {} } } }\n"), [refusal('its collection tasks spreads view()')])
  // Views by core's specs the registry cannot follow.
  assert.deepEqual(errors("import { made } from '@cella/org-ui'\nexport const views = made()\n"), [refusal('its views are made()')])
  assert.deepEqual(errors("import { tasks } from '@cella/org-ui'\nexport const views = [tasks]\n"), [refusal("its view tasks is no call of core's specs")])
  assert.deepEqual(errors("import { collection, page } from '@cella/org-ui'\nconst tasks = collection('tasks', {})\nconst fields = () => ({})\nexport const views = [tasks, page(tasks, fields())]\n"), [refusal("its page page(tasks, fields())'s fields are fields()")])
  assert.deepEqual(errors("import { collection, page } from '@cella/org-ui'\nconst k = 'tasks'\nconst tasks = collection(k, {})\nexport const views = [tasks, page(tasks, { embed: {} })]\n"), [refusal("its page page(tasks, { embed: {} })'s collection is tasks")])
  // Uninstalled, task is not read.
  assert.deepEqual(registry(read(repo), app(['motion'], [])).errors, [])
})

test('the tool refuses an unmatched plug and writes nothing, and --check refuses it too', () => {
  const repo = tied(plugged(), `${barrel}export const tie = { name: 'task-motion', plugs: [plug(QuickCreate, QuickCreate)] }\n`)
  writeFileSync(join(repo, 'apps/org/app.toml'), 'coop = "Test"\nfeats = ["motion", "task"]\ngrafts = ["motion-task"]\n' + FR)
  for (const args of [[tool, repo], [tool, '--check', repo]]) {
    const run = spawnSync(process.execPath, args, { encoding: 'utf8' })
    assert.equal(run.status, 1)
    assert.match(run.stderr, /registry: the plugin task-motion plugs QuickCreate, which motion's models do not export as a socket/)
  }
  assert.ok(!existsSync(join(repo, CLIENT)))
  rmSync(repo, { recursive: true, force: true })
})

test('the tree\'s own plugin, timesheet-employment, plugs employment\'s panels, and the tree\'s embeds are one feat\'s each', () => {
  const held = read(fileURLToPath(new URL('../..', import.meta.url)))
  assert.deepEqual(held.ties.get('timesheet-employment').plugs, [{ local: 'panels', socket: 'panels' }])
  assert.ok(held.feats.get('employment').pkg.sockets.includes('panels'))
  assert.deepEqual(held.feats.get('motion').pkg.embeds, ['motions'])
  const all = [...held.feats.keys()].filter((f) => held.feats.get(f).pkg)
  assert.deepEqual(unmatched(held, new Set(all)), [])
})
