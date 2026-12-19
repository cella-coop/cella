// The feat check's tree: every feat sits flat in its app's feats/ and
// imports only core, names its category and imports no feat it requires;
// a graft reads the feats it joins and the lower grafts, found by name
// wherever they sit in its app; a graft is named in order and
// declared by a feat it joins; a feat's name is unique in its app and has
// no hyphen. In a node's core, no core feat builds on another, nor a core
// library on one: a core graft joins them. A package's relative imports
// stay inside it and point inward through its layers, and it exports only
// its surface, each export's target in its layer; nothing re-exports
// another package of the tree, and only a shell imports a slice's app.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { unruled } from '../guards.mjs'

const checker = new URL('../feat-check.mjs', import.meta.url).pathname

// A throwaway tree: org with motion, party, membership and employment, flat
// in its feats/, and a core library, kin; each package named by its slice,
// depending on `deps`, each feat in the category `categories` names, office
// unless named, and requiring the feats `requires` names. `grafts` places each graft by the node it sits at and
// names what it declares and depends on; `plugins` places each plugin by
// its node and names what it depends on; `extra` adds feats; `files` writes
// each file by its path; `pending` is the tree's own tools/layers.mjs list,
// the grafts still holding src/; `ignore`, where given, makes the tree a git
// repository with it as its .gitignore.
function tree({ grafts = {}, plugins = {}, deps = {}, extra = [], files = {}, requires = {}, categories = {}, pending = [], ignore }) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-tree-'))
  mkdirSync(join(repo, 'tools'), { recursive: true })
  writeFileSync(join(repo, 'tools/layers.mjs'), `export const pending = new Set(${JSON.stringify(pending)})\n`)
  const pkg = (dir, name, needs = []) => {
    mkdirSync(join(repo, dir), { recursive: true })
    const dependencies = Object.fromEntries(needs.map((d) => [`@t/${d}`, 'workspace:*']))
    writeFileSync(join(repo, dir, 'package.json'), JSON.stringify({ name: `@t/${name}`, dependencies }))
  }
  const feat = (node, name, declares = []) => {
    mkdirSync(join(repo, node), { recursive: true })
    const list = (xs) => `[${xs.map((x) => `"${x}"`).join(', ')}]`
    writeFileSync(join(repo, node, 'feat.toml'), `name = "${name}"\ncategory = "${categories[name] ?? 'office'}"\nrequires = ${list(requires[name] ?? [])}\ngrafts = ${list(declares)}\n`)
    pkg(node, name, deps[name])
  }
  const declared = (f) => Object.entries(grafts).filter(([g, x]) => x.by === f).map(([g]) => g)
  mkdirSync(join(repo, 'apps/org'), { recursive: true })
  writeFileSync(join(repo, 'apps/org/app.toml'), 'name = "org"\n')
  pkg('apps/org/core/libs/kin/ts', 'kin', deps.kin)
  for (const f of ['motion', 'party', 'membership', 'employment']) {
    feat(`apps/org/feats/${f}`, f, declared(f))
  }
  for (const [node, name] of extra) {
    feat(node, name, declared(name))
  }
  for (const [g, x] of Object.entries(grafts)) {
    pkg(join(x.at, 'grafts', g), g, x.deps)
  }
  for (const [t, x] of Object.entries(plugins)) {
    pkg(join(x.at, 'plugins', t, 'ts'), t, x.deps)
  }
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(repo, path, '..'), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  if (ignore !== undefined) {
    writeFileSync(join(repo, '.gitignore'), ignore)
    spawnSync('git', ['init', '-q'], { cwd: repo })
  }
  try {
    const run = spawnSync(process.execPath, [checker, repo, '--no-sql'], { encoding: 'utf8' })
    return run.stderr
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

const org = 'apps/org'

test('a feat builds on core, and a graft reads the feats it joins and the lower grafts', () => {
  const errors = tree({
    deps: { membership: ['kin'], employment: ['kin'] },
    grafts: {
      'membership-motion': { at: org, by: 'membership', deps: ['motion', 'membership', 'kin'] },
      'employment-membership': { at: org, by: 'employment', deps: ['employment', 'membership', 'kin'] },
      'employment-membership-motion': { at: org, by: 'employment', deps: ['motion', 'employment-membership', 'membership-motion'] },
    },
  })
  assert.equal(errors, '')
})

test('a feat imports only core, never another feat', () => {
  const errors = tree({ deps: { party: ['membership'] } })
  assert.match(errors, /apps\/org\/feats\/party: depends on apps\/org\/feats\/membership, of the feat membership; a feat imports only core: a graft joins feats/)
})

test('a feat\'s code names no other feat, by its op or its schema in a query; a graft names both of its feats', () => {
  const party = 'apps/org/feats/party'
  const errors = tree({
    files: {
      [`${party}/server/handlers/join.ts`]: "export const join = (call) => call('membership:member:admit', {})\n",
      [`${party}/server/drivers/pg/members.ts`]: "export const members = (tx, id) =>\n  tx.query(`SELECT m.id FROM membership.member m WHERE m.party = ${id}`)\n",
      [`${party}/server/drivers/pg/vote.ts`]: "export const vote = (tx) => tx.query('SELECT cella:x', [])\nexport const carried = (tx) => tx.query('select motion.carried($1)', [1])\n",
      [`${party}/client/hooks/Join.svelte`]: "<p>Join</p>\n<script lang=\"ts\">\n  const op = 'cella:employment:contract:sign'\n</script>\n",
    },
  })
  assert.match(errors, /party\/server\/handlers\/join\.ts:1: names membership, another feat, by its op 'membership:member:admit'; only plugins and grafts name two feats: move what names both into the plugin or graft joining them, membership-party/)
  assert.match(errors, /party\/server\/drivers\/pg\/members\.ts:2: names membership, another feat, by its schema, membership\.\*, in a query/)
  assert.match(errors, /party\/server\/drivers\/pg\/vote\.ts:2: names motion, another feat, by its schema, motion\.\*, in a query; .*motion-party/)
  assert.match(errors, /party\/client\/hooks\/Join\.svelte:3: names employment, another feat, by its op 'cella:employment:contract:sign'/)
  const ok = tree({
    grafts: { 'membership-party': { at: org, by: 'party', deps: ['membership', 'party'] } },
    files: {
      [`${party}/server/handlers/join.ts`]: "export const join = (call) => call('party:party:join', {})\nexport const say = 'see membership.member, as prose'\n",
      [`${party}/server/drivers/pg/parties.ts`]: "export const parties = (tx) => tx.query('SELECT p.id FROM party.party p JOIN circle.circle c ON c.id = p.circle')\n",
      [`${party}/_tests/join.test.ts`]: "export const t = 'membership:member:admit'\n",
      'apps/org/grafts/membership-party/server/handlers/admit.ts': "export const admit = (call, tx) => [call('membership:member:admit', {}), tx.query('SELECT 1 FROM party.party JOIN membership.member USING (id)')]\n",
    },
  })
  assert.doesNotMatch(ok, /another feat/)
})

test('a feat sits flat in its app\'s feats/, never in another feat\'s', () => {
  const errors = tree({ deps: { tenure: ['party'] }, extra: [['apps/org/feats/party/feats/tenure', 'tenure']] })
  assert.match(errors, /apps\/org\/feats\/party\/feats\/tenure: a feat sits flat in its app's feats\/, never in another feat's, apps\/org\/feats\/party: a feat imports only core/)
})

test('each feat names its category, and requires only its app\'s other feats', () => {
  assert.equal(tree({ requires: { motion: ['party', 'membership'] } }), '')
  const errors = tree({ categories: { party: '', employment: 'finanse' }, requires: { motion: ['motion', 'ledger'] } })
  assert.match(errors, /apps\/org\/feats\/party\/feat\.toml: names no category; each feat names the category a coop finds it in/)
  assert.match(errors, /apps\/org\/feats\/employment\/feat\.toml: names the category finanse, none of governance, business, operations, people, finance, office/)
  assert.match(errors, /apps\/org\/feats\/motion\/feat\.toml: requires motion, which is no other feat of apps\/org/)
  assert.match(errors, /apps\/org\/feats\/motion\/feat\.toml: requires ledger, which is no other feat of apps\/org/)
})

test('a requirement is never an import', () => {
  const errors = tree({ requires: { motion: ['party'] }, deps: { motion: ['party'] } })
  assert.match(errors, /apps\/org\/feats\/motion: depends on apps\/org\/feats\/party, of the feat party it requires; a requirement is checked at install, never an import/)
  assert.doesNotMatch(errors, /a feat imports only core: a graft joins feats/)
})

test('a graft never joins a core feat, which every feat reads already', () => {
  const errors = tree({
    grafts: { 'motion-person': { at: org, by: 'motion' } },
    files: { 'apps/org/core/feats/person/package.json': JSON.stringify({ name: '@t/person' }), 'apps/org/core/feats/person/server/drivers/pg/001.sql': '' },
  })
  assert.match(errors, /apps\/org\/grafts\/motion-person: joins person, a core feat, which every feat and graft reads already; no graft joins core/)
  assert.doesNotMatch(errors, /joins person, which is not a feat below/)
})

test('a graft reads no core of a feat it does not join, nor a graft joining a feat it does not', () => {
  const errors = tree({
    grafts: {
      'membership-motion': { at: org, by: 'membership' },
      'employment-membership': { at: org, by: 'employment', deps: ['motion', 'membership-motion'] },
    },
  })
  assert.match(errors, /graft employment-membership .* may not depend on core apps\/org\/feats\/motion/)
  assert.match(errors, /graft employment-membership .* may not depend on graft membership-motion/)
})

test('a graft finds its smaller grafts by name, not by the folder holding them', () => {
  const errors = tree({
    extra: [['apps/org/feats/tenure', 'tenure']],
    grafts: {
      'employment-membership': { at: 'apps/org/feats/party', by: 'employment' },
      'employment-membership-tenure': { at: org, by: 'tenure', deps: ['employment', 'membership', 'tenure', 'employment-membership'] },
    },
  })
  assert.match(errors, /apps\/org\/feats\/party\/grafts\/employment-membership: joins employment, which is not a feat below apps\/org\/feats\/party/)
  assert.doesNotMatch(errors, /graft employment-membership-tenure .* may not depend on graft employment-membership/)
})
test("an app's manifest is its app.toml alone: a feat.toml at its root is refused", () => {
  const errors = tree({ files: { 'apps/org/feat.toml': 'name = "org"\n' } })
  assert.match(errors, /apps\/org\/feat\.toml: an app's manifest is its app\.toml alone; move its name and rung into apps\/org\/app\.toml and remove it/)
  assert.doesNotMatch(tree({}), /an app's manifest/)
})
test('an app is found by its app.toml alone: a directory of apps/ holding only a feat.toml is none', () => {
  const graft = { 'employment-membership': { at: 'apps/hub', by: 'employment', deps: [] } }
  assert.match(tree({ grafts: graft, files: { 'apps/hub/app.toml': 'name = "hub"\n' } }), /apps\/hub\/grafts\/employment-membership: joins employment, which is not a feat below apps\/hub/)
  assert.doesNotMatch(tree({ grafts: graft, files: { 'apps/hub/feat.toml': 'name = "hub"\n' } }), /apps\/hub/)
})
test('a graft finds its smaller grafts in its own app alone', () => {
  const errors = tree({
    grafts: { 'employment-membership-motion': { at: org, by: 'employment', deps: ['employment', 'membership', 'motion', 'hub-employment-membership'] } },
    files: {
      'apps/hub/app.toml': 'name = "hub"\n',
      'apps/hub/grafts/employment-membership/package.json': JSON.stringify({ name: '@t/hub-employment-membership' }),
    },
  })
  assert.match(errors, /graft employment-membership-motion \(apps\/org\/grafts\/employment-membership-motion\) may not depend on graft employment-membership \(apps\/hub\/grafts\/employment-membership\)/)
})

// Org's core: the library `db`, the core feats `circle`, `policy` and
// `ledger` in its feats/, each with SQL of its own, the notary, a library
// with SQL and no feat, and the web shell in its shells/; each package
// depending on those `deps` names, and core's graft joining the circles
// to the register on `graft`'s.
function core(deps = {}, graft = ['circle', 'policy', 'db']) {
  const pkg = (dir, name) => ({ [`${dir}/package.json`]: JSON.stringify({ name: `@t/${name}`, dependencies: Object.fromEntries((deps[name] ?? []).map((d) => [`@t/${d}`, 'workspace:*'])) }) })
  const files = { ...pkg('apps/org/core/libs/db/ts', 'db'), ...pkg('apps/org/core/notary/ts', 'notary'), 'apps/org/core/notary/sql/001.sql': '' }
  for (const f of ['circle', 'policy', 'ledger']) {
    Object.assign(files, pkg(`apps/org/core/feats/${f}`, f), { [`apps/org/core/feats/${f}/server/drivers/pg/001.sql`]: '' })
  }
  Object.assign(files, pkg('apps/org/core/shells/web', 'web'))
  deps['circle-policy'] = graft
  Object.assign(files, pkg('apps/org/core/grafts/circle-policy', 'circle-policy'))
  return tree({ files })
}

test('a core feat builds on its core\'s libraries and the notary, a core graft on the core feats it joins, and a shell on them all', () => {
  assert.equal(core({ circle: ['db', 'notary'], policy: ['db'], db: ['notary'], web: ['circle', 'circle-policy', 'db', 'motion'] }), '')
})

test('a library in a core\'s libs/ is that core\'s: a feat builds on it, and it imports no feat', () => {
  const lib = (needs) => ({ 'apps/org/core/libs/money/ts/package.json': JSON.stringify({ name: '@t/money', dependencies: Object.fromEntries(needs.map((d) => [`@t/${d}`, 'workspace:*'])) }) })
  assert.equal(tree({ deps: { membership: ['money', 'kin'] }, files: lib(['kin']) }), '')
  assert.match(tree({ files: lib(['membership']) }), /core apps\/org \(apps\/org\/core\/libs\/money\/ts\) may not depend on core apps\/org\/feats\/membership/)
})

test('a core library sits in core/libs/: one at core/<lib>/ts or core/<lib>/rs is refused, naming where it goes', () => {
  const ts = { 'apps/org/core/money/ts/package.json': JSON.stringify({ name: '@t/money' }) }
  assert.match(tree({ files: ts }), /apps\/org\/core\/money\/ts: a core library sits in core\/libs\/; move it to apps\/org\/core\/libs\/money\/ts/)
  const rs = { 'apps/org/core/money/rs/Cargo.toml': '[package]\nname = "money"\n' }
  assert.match(tree({ files: rs }), /apps\/org\/core\/money\/rs: a core library sits in core\/libs\/; move it to apps\/org\/core\/libs\/money\/rs/)
  const nested = { 'apps/org/feats/motion/core/tally/ts/package.json': JSON.stringify({ name: '@t/tally' }) }
  assert.match(tree({ files: nested }), /apps\/org\/feats\/motion\/core\/tally\/ts: a core library sits in core\/libs\/; move it to apps\/org\/feats\/motion\/core\/libs\/tally\/ts/)
  assert.equal(tree({ files: { 'apps/org/core/libs/money/rs/Cargo.toml': '[package]\nname = "money"\n' } }), '')
})

test('a shell builds on another shell of its node, as the cli shell starts the analytics shell; no slice builds on one, and a package elsewhere under core is refused', () => {
  const shell = (name, needs = []) => ({ [`apps/org/core/shells/${name}/package.json`]: JSON.stringify({ name: `@t/${name}`, dependencies: Object.fromEntries(needs.map((d) => [`@t/${d}`, 'workspace:*'])) }) })
  assert.equal(tree({ files: { ...shell('cli', ['analytics']), ...shell('analytics') } }), '')
  assert.match(tree({ deps: { membership: ['analytics'] }, files: shell('analytics') }), /apps\/org\/feats\/membership\) may not depend on root apps\/org \(apps\/org\/core\/shells\/analytics\)/)
  const stray = { 'apps/org/core/analytics/rs/Cargo.toml': '[package]\nname = "analytics"\n' }
  assert.match(tree({ files: stray }), /apps\/org\/core\/analytics\/rs: a core library sits in core\/libs\/; move it to apps\/org\/core\/libs\/analytics\/rs/)
  const nested = { 'apps/org/core/shells/analytics/rs/Cargo.toml': '[package]\nname = "analytics"\n' }
  assert.match(tree({ files: nested }), /apps\/org\/core\/shells\/analytics\/rs: not on the tree/)
})

test('the tree is read only where git does not ignore it: a core/<lib>/ts left holding ignored files is no package', () => {
  const left = { 'apps/org/core/money/ts/node_modules/x/package.json': '{}', 'apps/org/core/money/ts/build/index.js': '' }
  assert.equal(tree({ files: left, ignore: 'node_modules/\nbuild/\n' }), '')
  const stray = { ...left, 'apps/org/core/money/ts/package.json': JSON.stringify({ name: '@t/money' }) }
  assert.match(tree({ files: stray, ignore: 'node_modules/\nbuild/\n' }), /apps\/org\/core\/money\/ts: a core library sits in core\/libs\//)
  const dist = { 'apps/org/core/money/ts/dist/index.js': '' }
  assert.match(tree({ files: dist }), /apps\/org\/core\/money\/ts: a core library sits in core\/libs\//)
  assert.equal(tree({ files: dist, ignore: 'dist/\n' }), '')
})

test('a core feat never builds on another core feat, its package depending on it', () => {
  const errors = core({ circle: ['policy'] })
  assert.match(errors, /apps\/org\/core\/feats\/circle: depends on apps\/org\/core\/feats\/policy, the core feat policy; a core feat uses only core's libraries and the notary: a core graft joins core feats/)
})

test('a core feat builds on no core graft, nor on a shell', () => {
  const errors = core({ ledger: ['circle-policy', 'web'] })
  assert.match(errors, /apps\/org\/core\/feats\/ledger: depends on apps\/org\/core\/grafts\/circle-policy, the core graft circle-policy; a core feat uses only core's libraries and the notary/)
  assert.match(errors, /core apps\/org \(apps\/org\/core\/feats\/ledger\) may not depend on root apps\/org \(apps\/org\/core\/shells\/web\)/)
})

test('a core library imports no feat: no core feat, no core graft and no feat of the app', () => {
  const errors = core({ db: ['circle-policy', 'motion'] })
  assert.match(errors, /apps\/org\/core\/libs\/db\/ts: depends on apps\/org\/core\/grafts\/circle-policy, the core graft circle-policy; a core library imports no feat/)
  assert.match(errors, /core apps\/org \(apps\/org\/core\/libs\/db\/ts\) may not depend on core apps\/org\/feats\/motion \(apps\/org\/feats\/motion\)/)
})

test('core holds its feats in feats/, so the notary, a package of core/notary/ with SQL, is a library and no feat', () => {
  const errors = core({ circle: ['notary'] })
  assert.doesNotMatch(errors, /the core feat notary/)
})

test('a core library builds on no core feat, so none routes one core feat to another', () => {
  const errors = core({ circle: ['db'], db: ['policy'] })
  assert.match(errors, /apps\/org\/core\/libs\/db\/ts: depends on apps\/org\/core\/feats\/policy, the core feat policy; a core library imports no feat/)
})

test('a core feat and a core graft are laid out as every feat is, holding no src/ and no file outside a layer', () => {
  const laidCore = (extra) =>
    tree({
      files: {
        'apps/org/core/feats/policy/package.json': JSON.stringify({ name: '@t/policy', exports: { '.': './shared/models/index.ts' } }),
        'apps/org/core/feats/policy/shared/models/index.ts': "export type Kind = 'rule'\n",
        'apps/org/core/feats/policy/server/drivers/pg/policy.ts': "import type { Kind } from '../../../shared/models/index.ts'\n",
        'apps/org/core/feats/policy/_tests/policy.test.ts': "import type { Kind } from '../shared/models/index.ts'\n",
        'apps/org/core/grafts/circle-policy/package.json': JSON.stringify({ name: '@t/circle-policy' }),
        'apps/org/core/grafts/circle-policy/server/handlers/mandate.ts': 'export const granting = 1\n',
        ...extra,
      },
    })
  assert.equal(laidCore({}), '')
  const errors = laidCore({
    'apps/org/core/feats/policy/src/index.ts': "export type Kind = 'rule'\n",
    'apps/org/core/grafts/circle-policy/src/handlers/index.ts': 'export const granting = 1\n',
    'apps/org/core/feats/analytics/package.json': JSON.stringify({ name: '@t/analytics' }),
    'apps/org/core/feats/analytics/report.ts': 'export const MAX_ROWS = 1\n',
  })
  assert.match(errors, /apps\/org\/core\/feats\/policy\/src: a core feat is laid out as every feat is, its code in client, server, shared, each file in its layer, and no src\//)
  assert.match(errors, /apps\/org\/core\/grafts\/circle-policy\/src: a core graft is laid out as every feat is/)
  assert.match(errors, /apps\/org\/core\/feats\/analytics\/report\.ts: sits in no layer/)
  assert.doesNotMatch(errors, /policy\/src\/index\.ts: sits in no layer/)
})

test('every feat and graft is laid out, holding no src/, but a graft still pending its layout', () => {
  const laidFeat = {
    'apps/org/feats/party/shared/models/index.ts': "export type Party = 'party'\n",
    'apps/org/feats/party/_tests/party.test.ts': "import type { Party } from '../shared/models/index.ts'\n",
    'apps/org/grafts/membership-motion/server/api/index.ts': 'export const join = 1\n',
  }
  const grafts = {
    'membership-motion': { at: org, by: 'membership', deps: ['motion', 'membership'] },
    'employment-membership': { at: org, by: 'employment', deps: ['employment', 'membership'] },
  }
  const pending = ['employment-membership']
  assert.equal(tree({ grafts, pending, files: { ...laidFeat, 'apps/org/grafts/employment-membership/src/api/index.ts': 'export const hire = 1\n' } }), '')
  const errors = tree({
    grafts,
    files: {
      ...laidFeat,
      'apps/org/feats/motion/src/models/index.ts': "export type Motion = 'motion'\n",
      'apps/org/grafts/membership-motion/src/api/index.ts': 'export const join = 1\n',
      'apps/org/feats/party/vite.config.ts': 'export default {}\n',
    },
  })
  assert.match(errors, /apps\/org\/feats\/motion\/src: every feat is laid out, its code in client, server, shared, each file in its layer, and no src\/; lay it out as apps\/org\/feats\/expense is/)
  assert.match(errors, /apps\/org\/grafts\/membership-motion\/src: every graft is laid out/)
  assert.match(errors, /apps\/org\/feats\/party\/vite\.config\.ts: sits in no layer/)
  assert.doesNotMatch(errors, /employment-membership|party\/_tests/)
  const stale = tree({ grafts, pending, files: { ...laidFeat, 'apps/org/grafts/employment-membership/server/api/index.ts': 'export const hire = 1\n' } })
  assert.match(stale, /tools\/layers\.mjs: employment-membership is laid out and still pending; take it out of pending, a list that only shrinks/)
  // Its src/ gone with no layer in its place, or its package gone, it is refused all the same.
  const emptied = tree({ grafts, pending, files: laidFeat })
  assert.match(emptied, /tools\/layers\.mjs: employment-membership is pending and holds no src\/; take it out of pending, a list that only shrinks/)
  const gone = tree({ grafts: { 'membership-motion': grafts['membership-motion'] }, pending, files: laidFeat })
  assert.match(gone, /tools\/layers\.mjs: employment-membership is pending and names no graft's package; take it out of pending, a list that only shrinks/)
})

test('a core graft builds on no core feat it does not join', () => {
  const errors = core({}, ['circle', 'policy', 'ledger'])
  assert.match(errors, /apps\/org\/core\/grafts\/circle-policy: depends on apps\/org\/core\/feats\/ledger, the core feat ledger; core graft circle-policy joins no ledger/)
})

test('any package may depend on one outside the tree, the brand, which depends on none of the tree', () => {
  const brand = (deps) => JSON.stringify({ name: '@t/brand', exports: { '.': './src/index.ts', './tokens.css': './tokens.css' }, dependencies: deps })
  const ok = tree({ deps: { motion: ['brand'] }, files: { 'packages/brand/package.json': brand({}), 'packages/brand/tokens.css': ':root {}\n' } })
  assert.equal(ok, '')
  const errors = tree({ files: { 'packages/brand/package.json': brand({ '@t/motion': 'workspace:*' }) } })
  assert.match(errors, /packages\/brand: depends on apps\/org\/feats\/motion; a package outside the tree depends on no package of the repository/)
})

test('the site depends on the brand alone, and no package depends on the site', () => {
  const brand = JSON.stringify({ name: '@t/brand', exports: { '.': './src/index.ts' } })
  const site = (deps) => JSON.stringify({ name: '@t/site', dependencies: deps })
  const kit = JSON.stringify({ name: '@t/kit', exports: { '.': './src/index.ts' } })
  const ok = tree({ files: { 'packages/brand/package.json': brand, 'apps/site/package.json': site({ '@t/brand': 'workspace:*' }) } })
  assert.equal(ok, '')
  const errors = tree({
    deps: { party: ['site'] },
    files: { 'packages/brand/package.json': brand, 'packages/kit/package.json': kit, 'apps/site/package.json': site({ '@t/motion': 'workspace:*', '@t/kit': 'workspace:*' }) },
  })
  assert.match(errors, /apps\/site: depends on apps\/org\/feats\/motion; the site depends on no package of the repository but one outside the tree/)
  assert.match(errors, /apps\/site: depends on packages\/kit; the site depends on the brand and the diagrams alone among the packages outside the tree/)
  assert.match(errors, /apps\/org\/feats\/party: depends on apps\/site; no package depends on the site/)
})

test('the docs shell depends on the brand alone, and no package depends on it', () => {
  const brand = JSON.stringify({ name: '@t/brand', exports: { '.': './src/index.ts' } })
  const diagrams = JSON.stringify({ name: '@t/diagrams', dependencies: { '@t/brand': 'workspace:*' } })
  const docs = (deps) => JSON.stringify({ name: '@t/docs', dependencies: deps })
  const kit = JSON.stringify({ name: '@t/kit', exports: { '.': './src/index.ts' } })
  const files = (deps) => ({ 'packages/brand/package.json': brand, 'packages/diagrams/package.json': diagrams, 'packages/kit/package.json': kit, 'apps/docs/package.json': docs(deps) })
  assert.equal(tree({ files: files({ '@t/brand': 'workspace:*' }) }), '')
  const errors = tree({ deps: { party: ['docs'] }, files: files({ '@t/diagrams': 'workspace:*', '@t/kit': 'workspace:*', '@t/motion': 'workspace:*' }) })
  assert.match(errors, /apps\/docs: depends on packages\/diagrams; only the site depends on the diagrams, and the docs shell on the brand alone/)
  assert.match(errors, /apps\/docs: depends on packages\/kit; the docs shell depends on the brand alone among the packages outside the tree/)
  assert.match(errors, /apps\/docs: depends on apps\/org\/feats\/motion; the docs shell depends on no package of the repository but one outside the tree/)
  assert.match(errors, /apps\/org\/feats\/party: depends on apps\/docs; no package depends on the docs shell/)
})

test('a feat\'s name is unique in its app', () => {
  const errors = tree({ extra: [['apps/org/feats/motion/feats/membership', 'membership']] })
  assert.match(errors, /a feat's name is unique in its app/)
})

const src = 'apps/org/feats/motion/src'
const declaring = "import { confluent, type Commands } from '@cella/org-commands'\n\nexport const actions = {\n  'motion:motion:propose': confluent({ power: 'propose' }),\n} satisfies Commands\n"

test('a feat declares its commands in its models/commands.ts', () => {
  const errors = tree({ files: { [`${src}/models/commands.ts`]: declaring, [`${src}/handlers/propose.ts`]: "import type { Outcome } from '@cella/org-commands'\n" } })
  assert.doesNotMatch(errors, /declares a command|commands are declared|is not a command of/)
})

test('a command declared outside models/commands.ts is refused, as is a models/ops.ts', () => {
  const errors = tree({ files: { [`${src}/handlers/propose.ts`]: declaring, [`${src}/models/ops.ts`]: declaring } })
  assert.match(errors, /handlers\/propose\.ts: declares a command outside .*models\/commands\.ts/)
  assert.match(errors, /models\/ops\.ts: commands are declared in models\/commands\.ts/)
})

test('a command is its feat\'s own', () => {
  const errors = tree({ files: { [`${src}/models/commands.ts`]: declaring.replace('motion:motion', 'party:motion') } })
  assert.match(errors, /party:motion:propose is not a command of motion/)
})

test('a package\'s relative imports stay inside it', () => {
  const ok = tree({ files: { [`${src}/handlers/propose.ts`]: "import { actions } from '../models/commands.ts'\n" } })
  assert.doesNotMatch(ok, /outside its package/)
  const errors = tree({ files: { [`${src}/handlers/propose.ts`]: "import { party } from '../../../party/src/index.ts'\n" } })
  assert.match(errors, /handlers\/propose\.ts: imports \.\.\/\.\.\/\.\.\/party\/src\/index\.ts, outside its package apps\/org\/feats\/motion; depend on the package instead/)
})

// A graft still pending its layout (layers.mjs), its code in src/<layer>/.
const pended = 'apps/org/grafts/employment-membership/src'
const pendedGraft = { 'employment-membership': { at: org, by: 'employment', deps: ['employment', 'membership'] } }

test('a package\'s layers import only the layers inside them', () => {
  const ok = tree({
    grafts: pendedGraft,
    pending: Object.keys(pendedGraft),
    files: {
      [`${pended}/drivers/motions.ts`]: "import { actions } from '../models/commands.ts'\nimport type { Motions } from '../interfaces/motions.ts'\n",
      [`${pended}/components/Motion.svelte`]: "<script lang=\"ts\">\n  import { useMotion } from '../hooks/useMotion.ts'\n</script>\n",
      [`${pended}/index.ts`]: "export * from './app/index.ts'\n",
    },
  })
  assert.doesNotMatch(ok, /a layer outside its own|no src\//)
  const errors = tree({
    grafts: pendedGraft,
    pending: Object.keys(pendedGraft),
    files: {
      [`${pended}/models/motion.ts`]: "import { propose } from '../handlers/propose.ts'\n",
      [`${pended}/handlers/propose.ts`]: "import { motions } from '../drivers/motions.ts'\n",
      [`${pended}/hooks/useMotion.ts`]: "const pane = await import('../components/Motion.svelte')\n",
    },
  })
  assert.match(errors, /models\/motion\.ts: imports \.\.\/handlers\/propose\.ts, in handlers, a layer outside its own models; imports point inward/)
  assert.match(errors, /handlers\/propose\.ts: imports \.\.\/drivers\/motions\.ts, in drivers, a layer outside its own handlers/)
  assert.match(errors, /hooks\/useMotion\.ts: imports \.\.\/components\/Motion\.svelte, in components, a layer outside its own hooks/)
})

// A laid-out package, its code in client/, server/ and shared/.
const laid = 'apps/org/feats/motion'

test('a laid-out package\'s layers import only the layers inside them, and each of its files sits in one', () => {
  const ok = tree({
    files: {
      [`${laid}/shared/models/motion.ts`]: "export const status = ['open']\n",
      [`${laid}/server/handlers/propose.ts`]: "import { status } from '../../shared/models/motion.ts'\n",
      [`${laid}/server/drivers/pg/motions.ts`]: "import { status } from '../../../shared/models/motion.ts'\n",
      [`${laid}/server/api/index.ts`]: "import { propose } from '../handlers/propose.ts'\nimport { motions } from '../drivers/pg/motions.ts'\n",
      [`${laid}/client/components/Motion.svelte`]: "<script lang=\"ts\">\n  import { status } from '../../shared/models/motion.ts'\n</script>\n",
      [`${laid}/client/api/views/index.ts`]: "import Motion from '../../components/Motion.svelte'\n",
    },
  })
  assert.doesNotMatch(ok, /a layer outside its own|sits in no layer|no src\//)
  const errors = tree({
    files: {
      [`${laid}/shared/models/motion.ts`]: "import { propose } from '../../server/handlers/propose.ts'\n",
      [`${laid}/server/handlers/propose.ts`]: "import { motions } from '../drivers/pg/motions.ts'\n",
      [`${laid}/client/components/Motion.svelte`]: "<script lang=\"ts\">\n  import { app } from '../api/views/index.ts'\n</script>\n",
      [`${laid}/server/util.ts`]: "export const x = 1\n",
      [`${laid}/src/models/old.ts`]: "export const y = 1\n",
    },
  })
  assert.match(errors, /shared\/models\/motion\.ts: imports \.\.\/\.\.\/server\/handlers\/propose\.ts, in handlers, a layer outside its own models; imports point inward/)
  assert.match(errors, /server\/handlers\/propose\.ts: imports \.\.\/drivers\/pg\/motions\.ts, in drivers, a layer outside its own handlers/)
  assert.match(errors, /client\/components\/Motion\.svelte: imports \.\.\/api\/views\/index\.ts, in app, a layer outside its own components/)
  assert.match(errors, /server\/util\.ts: sits in no layer; a laid-out package's file sits in its layer's folder/)
  assert.match(errors, /motion\/src: every feat is laid out, its code in client, server, shared, each file in its layer, and no src\//)
})

// A feat at its folder: its package.json beside its feat.toml, its layers
// its folders.
const folder = 'apps/org/feats/ledger'
const ledger = (dependencies = {}) => ({
  [`${folder}/feat.toml`]: 'name = "ledger"\ncategory = "finance"\nrequires = []\ngrafts = []\n',
  [`${folder}/package.json`]: JSON.stringify({ name: '@t/ledger', dependencies }),
})

test('a feat at its own folder is on the tree, its folders its layers, and imports only core', () => {
  const ok = tree({
    files: {
      ...ledger({ '@t/kin': 'workspace:*' }),
      [`${folder}/shared/models/ledger.ts`]: "export const status = ['open']\n",
      [`${folder}/server/handlers/post.ts`]: "import { status } from '../../shared/models/ledger.ts'\n",
      [`${folder}/server/drivers/pg/001-ledger.sql`]: 'CREATE SCHEMA ledger;\n',
    },
  })
  assert.doesNotMatch(ok, /ledger/)
  const errors = tree({
    files: {
      ...ledger({ '@t/motion': 'workspace:*' }),
      [`${folder}/shared/models/ledger.ts`]: "import { post } from '../../server/handlers/post.ts'\n",
      [`${folder}/server/handlers/post.ts`]: 'export const post = 1\n',
      [`${folder}/server/util.ts`]: 'export const x = 1\n',
    },
  })
  assert.match(errors, /apps\/org\/feats\/ledger: depends on apps\/org\/feats\/motion, of the feat motion; a feat imports only core/)
  assert.match(errors, /ledger\/shared\/models\/ledger\.ts: imports \.\.\/\.\.\/server\/handlers\/post\.ts, in handlers, a layer outside its own models/)
  assert.match(errors, /ledger\/server\/util\.ts: sits in no layer/)
})

test('a slice\'s package anywhere but its own folder is refused, naming the folder it belongs at', () => {
  const left = (name) => JSON.stringify({ name: `@t/${name}-left` })
  const errors = tree({
    files: {
      'apps/org/feats/motion/core/ts/package.json': left('motion'),
      'apps/org/feats/party/ts/package.json': left('party'),
      'apps/org/grafts/membership-motion/ts/package.json': left('membership-motion'),
      'apps/org/core/feats/policy/ts/package.json': left('policy'),
      'apps/org/core/grafts/circle-policy/ts/package.json': left('circle-policy'),
    },
  })
  for (const [dir, folder] of [
    ['apps/org/feats/motion/core/ts', 'apps/org/feats/motion'],
    ['apps/org/feats/party/ts', 'apps/org/feats/party'],
    ['apps/org/grafts/membership-motion/ts', 'apps/org/grafts/membership-motion'],
    ['apps/org/core/feats/policy/ts', 'apps/org/core/feats/policy'],
    ['apps/org/core/grafts/circle-policy/ts', 'apps/org/core/grafts/circle-policy'],
  ]) {
    assert.ok(errors.includes(`${dir}: a slice's folders are its layers; its package sits at ${folder}, its code in client/, server/, shared/, its _tests/ beside them and its SQL in its pg driver, server/drivers/pg/`), `${dir}\n${errors}`)
  }
  assert.doesNotMatch(errors, /core\/libs\/kin\/ts: a slice's folders/)
})

test('a laid-out package\'s handlers reach the database only through its ports', () => {
  const ok = tree({
    files: {
      [`${laid}/server/ports/index.ts`]: 'export interface Motions { open(id: string): Promise<void> }\n',
      [`${laid}/server/handlers/propose.ts`]: "import type { Motions } from '../ports/index.ts'\nexport const propose = (m: Motions) => m.open('m-1')\n",
      [`${laid}/server/drivers/pg/motions.ts`]: "export const pg = (tx) => ({ open: (id) => tx.query('SELECT 1', [id]) })\n",
    },
  })
  assert.doesNotMatch(ok, /calls a query of its own/)
  const errors = tree({
    files: {
      [`${laid}/server/handlers/propose.ts`]: "export const propose = (tx) => tx.query<{ id: string }>('SELECT 1')\n",
      'apps/org/feats/task/src/handlers/task.ts': "export const make = (tx) => tx.query('SELECT 1')\n",
    },
  })
  assert.match(errors, /server\/handlers\/propose\.ts: a handler calls a query of its own; a laid-out package's handlers reach the database only through its ports, server\/ports\//)
  assert.doesNotMatch(errors, /src\/handlers\/task\.ts: a handler calls a query/)
})

test('a rule\'s body uses only the builder: the state, its methods and literals', () => {
  const rules = (text) => tree({ files: { [`${laid}/shared/models/rules.ts`]: text } })
  const ok = rules(`import { rule, day } from '@cella/org-models'
import * as models from '@cella/org-models'
import type { Status } from './motion.ts'
export const rules = [
  rule<{ status: Status; votes: number }>({ on: 'motion:motion:close', when: (s) => s.status.eq('open').and(s.votes.ge(-1)).or(s.status.in(['a', 'b']).not()), refuse: { reason: 'r', fix: 'f' } }),
  rule({ on: 'a', when: (s) => s.opened.le(day('2026-10-24')).and(s.closed.gt(models.day(\`2026-10-24\`))), refuse: { reason: 'r', fix: 'f' } }),
]
`)
  assert.doesNotMatch(ok, /rules\.ts/)
  const errors = rules(`import { rule } from '@cella/org-models'
import { today } from '@cella/org-db'
const limit = 3
export const rules = [
  rule({ on: 'a', when: (s) => s.votes.le(limit), refuse: { reason: 'r', fix: 'f' } }),
  rule({ on: 'a', when: (s) => s.day.eq(today()), refuse: { reason: 'r', fix: 'f' } }),
  rule({ on: 'a', when: (s) => s['day'].exists(), refuse: { reason: 'r', fix: 'f' } }),
  rule({ on: 'a', when: check, refuse: { reason: 'r', fix: 'f' } }),
]
`)
  assert.match(errors, /rules\.ts:2: imports @cella\/org-db; a rules file imports only @cella\/org-models and its own models/)
  assert.match(errors, /rules\.ts:5: limit, a name not the state's, in a rule's when; a rule's body uses only the builder/)
  assert.match(errors, /rules\.ts:6: today\(\), a call of a function, in a rule's when/)
  assert.match(errors, /rules\.ts:7: s\['day'\] in a rule's when/)
  assert.match(errors, /rules\.ts:8: a rule's when is an arrow over the state, returning its condition/)
  const aliased = rules(`import { rule as define } from '@cella/org-models'
import * as models from '@cella/org-models'
export const rules = [
  define({ on: 'a', when: (s) => s.day.eq(new Date().toISOString()), refuse: { reason: 'r', fix: 'f' } }),
  models.rule({ on: 'a', when: (s) => s.day.eq(limit), refuse: { reason: 'r', fix: 'f' } }),
]
`)
  assert.match(aliased, /rules\.ts:4: toISOString\(\), no method of the builder, in a rule's when/)
  assert.match(aliased, /rules\.ts:5: limit, a name not the state's, in a rule's when/)
  const kept = rules(`import { rule } from '@cella/org-models'
import * as models from '@cella/org-models'
const define = rule
const also = models.rule
export const rules = [
  define({ on: 'a', when: (s) => s.amount.le(limit), refuse: { reason: 'r', fix: 'f' } }),
  rule({ on: 'a', when: (s) => s.amount.eq(s.amount.eq.constructor('return 1').call(null)), refuse: { reason: 'r', fix: 'f' } }),
  rule({ on: 'a', when: (s) => s.amount.value.eq(1), refuse: { reason: 'r', fix: 'f' } }),
]
`)
  assert.match(kept, /rules\.ts:3: rule is the builder's rule, which a rules file only calls/)
  assert.match(kept, /rules\.ts:4: models, the builder's namespace, is read only to call its rule/)
  assert.match(kept, /rules\.ts:7: call\(\), no method of the builder, in a rule's when/)
  assert.match(kept, /rules\.ts:8: s\.amount\.value in a rule's when; a field is the state's own/)
  // The builder's day is called of one literal alone.
  const dated = rules(`import { rule, day } from '@cella/org-models'
export const rules = [
  rule({ on: 'a', when: (s) => s.opened.le(day(s.today)), refuse: { reason: 'r', fix: 'f' } }),
  rule({ on: 'a', when: (s) => s.opened.le(day('2026-10-24', 'x')), refuse: { reason: 'r', fix: 'f' } }),
]
`)
  assert.match(dated, /rules\.ts:3: day\(s\.today\), a day of no literal, in a rule's when/)
  assert.match(dated, /rules\.ts:4: day\('2026-10-24', 'x'\), a day of no literal, in a rule's when/)
  // A rule marked sqlOnly has no when and says why; one marked tsOnly
  // keeps its when and says why; never both.
  const marked = rules(`import { rule } from '@cella/org-models'
const why = 'several records'
export const rules = [
  rule({ on: 'a', sqlOnly: 'several records: its lines', refuse: { reason: 'r', fix: 'f' } }),
  rule({ on: 'a', when: (s) => s.amount.le(3), tsOnly: 'a preview alone', refuse: { reason: 'r', fix: 'f' } }),
  rule({ on: 'a', sqlOnly: why, refuse: { reason: 'r', fix: 'f' } }),
  rule({ on: 'a', sqlOnly: 'lines', when: (s) => s.amount.le(3), refuse: { reason: 'r', fix: 'f' } }),
  rule({ on: 'a', sqlOnly: 'lines', tsOnly: 'both', refuse: { reason: 'r', fix: 'f' } }),
  rule({ on: 'a', when: (s) => s.amount.le(3), tsOnly: '', refuse: { reason: 'r', fix: 'f' } }),
]
`)
  assert.doesNotMatch(marked, /rules\.ts:[45]:/)
  assert.match(marked, /rules\.ts:6: a rule marked sqlOnly says why, as a literal/)
  assert.match(marked, /rules\.ts:7: a rule marked sqlOnly has no when/)
  assert.match(marked, /rules\.ts:8: a rule is marked sqlOnly or tsOnly, never both/)
  assert.match(marked, /rules\.ts:9: a rule marked tsOnly says why, as a literal/)
})

test('a laid-out package\'s export sits in the folder of the layer its key names', () => {
  const pkg = (exports) => ({ [`${laid}/package.json`]: JSON.stringify({ name: '@t/motion', exports }), [`${laid}/shared/models/index.ts`]: '' })
  assert.equal(tree({ files: pkg({ './models': './shared/models/index.ts', './api': './server/api/index.ts', './bindings': './client/api/index.ts', './app': './client/api/views/index.ts' }) }), '')
  const errors = tree({ files: pkg({ './models': './src/models/index.ts', './bindings': './client/api/views/index.ts' }) })
  assert.match(errors, /exports \.\/models as \.\/src\/models\/index\.ts, outside shared\/models\//)
  assert.match(errors, /exports \.\/bindings as \.\/client\/api\/views\/index\.ts, outside client\/api\//)
})

test('a package exports only its surface', () => {
  const pkg = (exports) => ({ 'apps/org/feats/motion/package.json': JSON.stringify({ name: '@t/motion', exports }) })
  assert.equal(tree({ files: pkg({ './models': './src/models/index.ts', './api': './src/api/index.ts', './bindings': './src/bindings/index.ts', './app': './src/app/index.ts' }) }), '')
  const errors = tree({ files: pkg({ './models': './src/models/index.ts', './internal': './src/internal.ts' }) })
  assert.match(errors, /apps\/org\/feats\/motion\/package\.json: exports \.\/internal; a package exports only \., \.\/models, \.\/api, \.\/bindings, \.\/app/)
})

test('a graft is named by the feats it joins, in alphabetical order', () => {
  const errors = tree({ grafts: { 'motion-membership': { at: org, by: 'membership' } } })
  assert.match(errors, /apps\/org\/grafts\/motion-membership: a graft is named by two or more distinct feats, in alphabetical order/)
})

test('a folder holding only installed modules and build output is no graft nor plugin, as a checkout keeps of one folded away', () => {
  const errors = tree({
    files: {
      'apps/org/grafts/membership-motion/node_modules/x/index.js': '',
      'apps/org/grafts/membership-motion/.svelte-kit/x.js': '',
      'apps/org/plugins/motion-party/ts/node_modules/x/index.js': '',
    },
  })
  assert.equal(errors, '')
})

test('a graft is declared by a feat it joins, and a feat declares only the grafts that join it', () => {
  const errors = tree({ grafts: { 'membership-motion': { at: org } } })
  assert.match(errors, /apps\/org\/grafts\/membership-motion: no feat it joins declares it in its feat\.toml/)
  const stray = tree({ grafts: { 'membership-motion': { at: org, by: 'party' } } })
  assert.match(stray, /apps\/org\/feats\/party: declares membership-motion, which does not join it; the feat that extends declares a graft/)
})

test('a feat\'s name has no hyphen', () => {
  const errors = tree({ extra: [['apps/org/feats/motion-plan', 'motion-plan']] })
  assert.match(errors, /apps\/org\/feats\/motion-plan: a feat's name has no hyphen; hyphens join feats in a graft's name/)
})

const membership = 'apps/org/feats/membership'
const manifest = (name, deps = {}, more = {}) => JSON.stringify({ name: `@t/${name}`, dependencies: Object.fromEntries(Object.entries(deps).map(([k, v]) => [k, v])), ...more })

test('an export\'s target sits in the layer its key names', () => {
  const pkg = (exports) => ({ 'apps/org/feats/motion/package.json': JSON.stringify({ name: '@t/motion', exports }) })
  const errors = tree({ files: pkg({ './models': './src/models/index.ts', './api': './src/app/index.ts', './bindings': '../party/src/app/index.ts' }) })
  assert.match(errors, /motion\/package\.json: exports \.\/api as \.\/src\/app\/index\.ts, outside src\/api\/; an export's target sits in the layer its key names/)
  assert.match(errors, /exports \.\/bindings as \.\.\/party\/src\/app\/index\.ts, outside src\/bindings\//)
  assert.doesNotMatch(errors, /exports \.\/models as/)
})

test('nothing re-exports another package of the tree, by export from or by exporting a name it imported', () => {
  const ok = tree({
    deps: { membership: ['kin'] },
    files: {
      [`${membership}/shared/models/index.ts`]: "export * from './member.ts'\nexport { brand } from '@t/brand'\n",
      [`${membership}/shared/models/member.ts`]: "import type { Kin } from '@t/kin'\nexport type Member = { kin: Kin }\n",
      'packages/brand/package.json': JSON.stringify({ name: '@t/brand', exports: { '.': './src/index.ts' } }),
    },
  })
  assert.equal(ok, '')
  const errors = tree({
    deps: { membership: ['party'] },
    files: {
      [`${membership}/shared/models/index.ts`]: "export * from '@t/party/models'\nexport type { Party as P } from '@t/party/models'\n",
      [`${membership}/server/api/index.ts`]: "import { party, type Party } from '@t/party/api'\nexport { party }\nexport type { Party }\n",
    },
  })
  assert.match(errors, /membership\/shared\/models\/index\.ts: re-exports @t\/party\/models, of @t\/party; nothing re-exports another package of the tree/)
  assert.match(errors, /membership\/server\/api\/index\.ts: re-exports party, imported from @t\/party\/api/)
  assert.match(errors, /membership\/server\/api\/index\.ts: re-exports Party, imported from @t\/party\/api/)
})

test('a re-export through an aliased dependency is refused as any', () => {
  const errors = tree({
    files: {
      [`${membership}/package.json`]: manifest('membership', { p: 'workspace:@t/party@*' }),
      [`${membership}/src/models/index.ts`]: "export { party } from 'p/models'\n",
    },
  })
  assert.match(errors, /src\/models\/index\.ts: re-exports p\/models, of @t\/party/)
  assert.doesNotMatch(errors, /not in the workspace/)
})

test('only a shell imports a slice\'s app; a graft uses a feat\'s contract, and a library\'s app is open', () => {
  const ok = tree({
    deps: { membership: ['body'] },
    files: {
      'apps/org/core/shells/web/package.json': manifest('org', { '@t/motion': 'workspace:*', '@t/membership-motion': 'workspace:*' }),
      'apps/org/core/shells/web/src/slices.ts': "import { app } from '@t/motion/app'\nimport { app as joined } from '@t/membership-motion/app'\n",
      'apps/org/core/libs/body/ts/package.json': manifest('body', {}, { exports: { './app': './src/app/index.ts' } }),
      [`${membership}/client/components/Member.svelte`]: "<script lang=\"ts\">\n  import { Reader } from '@t/body/app'\n</script>\n",
      'apps/org/grafts/membership-motion/client/components/Motion.svelte': "<script lang=\"ts\">\n  import { Card } from '@t/motion/bindings'\n</script>\n",
    },
    grafts: { 'membership-motion': { at: org, by: 'membership', deps: ['motion', 'membership'] } },
  })
  assert.equal(ok, '')
  const errors = tree({
    deps: { membership: ['party'] },
    grafts: { 'membership-motion': { at: org, by: 'membership', deps: ['motion', 'membership'] } },
    files: {
      [`${membership}/client/components/Member.svelte`]: "<script lang=\"ts\">\n  import { Card } from '@t/party/app'\n</script>\n",
      'apps/org/grafts/membership-motion/package.json': manifest('membership-motion', { '@t/motion': 'workspace:*' }, { imports: { '#motion': '@t/motion/app' } }),
      'apps/org/grafts/membership-motion/client/api/views/index.ts': "import { Card } from '#motion'\n",
    },
  })
  assert.match(errors, /membership\/client\/components\/Member\.svelte: imports @t\/party\/app, the app of @t\/party; only a shell imports a slice's app/)
  assert.match(errors, /membership-motion\/client\/api\/views\/index\.ts: imports #motion, the app of @t\/motion; only a shell imports a slice's app/)
})

test('a graft imports only the contracts of its feats and of its smaller grafts', () => {
  const g = 'apps/org/grafts/employment-membership-motion/src/api/index.ts'
  const ok = tree({
    grafts: {
      'membership-motion': { at: org, by: 'membership' },
      'employment-membership-motion': { at: org, by: 'employment', deps: ['employment', 'membership', 'motion', 'membership-motion'] },
    },
    pending: ['employment-membership-motion'],
    files: { [g]: "import { m } from '@t/motion/models'\nimport { a } from '@t/membership/api'\nimport { b } from '@t/employment/bindings'\nimport { j } from '@t/membership-motion/api'\n" },
  })
  assert.equal(ok, '')
  const errors = tree({
    grafts: {
      'membership-motion': { at: org, by: 'membership' },
      'employment-membership-motion': { at: org, by: 'employment', deps: ['employment', 'membership', 'motion', 'membership-motion'] },
    },
    pending: ['employment-membership-motion'],
    files: { [g]: "import { m } from '@t/motion'\nimport { h } from '@t/membership/src/handlers/admit.ts'\nimport { j } from '@t/membership-motion/src/drivers/seat.ts'\nimport { x } from '@t/motion/application/private'\n" },
  })
  assert.match(errors, /imports @t\/motion, past the contract of @t\/motion; a graft imports only the contracts of its feats and of its smaller grafts, here \.\/models, \.\/api, \.\/bindings/)
  assert.match(errors, /imports @t\/membership\/src\/handlers\/admit\.ts, past the contract of @t\/membership/)
  assert.match(errors, /imports @t\/membership-motion\/src\/drivers\/seat\.ts, past the contract of @t\/membership-motion/)
  assert.match(errors, /imports @t\/motion\/application\/private, past the contract of @t\/motion/)
})

test('a feat\'s root export is no contract a graft may import', () => {
  const errors = tree({
    grafts: { 'membership-motion': { at: org, by: 'membership', deps: ['motion', 'membership'] } },
    files: {
      'apps/org/feats/motion/package.json': JSON.stringify({ name: '@t/motion', exports: { '.': './src/index.ts', './models': './src/models/index.ts' } }),
      'apps/org/grafts/membership-motion/src/api/index.ts': "import { x } from '@t/motion'\n",
    },
  })
  assert.match(errors, /membership-motion\/src\/api\/index\.ts: imports @t\/motion, past the contract of @t\/motion; .* here \.\/models/)
})

test('a core graft imports only the contracts of the core feats it joins, a library-shaped one\'s `.`', () => {
  const files = (imports) => ({
    'apps/org/core/feats/circle/package.json': JSON.stringify({ name: '@t/circle', exports: { './models': './shared/models/index.ts', './app': './client/api/views/index.ts' } }),
    'apps/org/core/feats/circle/shared/models/index.ts': '',
    'apps/org/core/feats/policy/package.json': JSON.stringify({ name: '@t/policy', exports: { '.': './shared/models/index.ts', './api': './server/api/index.ts' } }),
    'apps/org/core/feats/policy/shared/models/index.ts': '',
    'apps/org/core/grafts/circle-policy/package.json': JSON.stringify({ name: '@t/circle-policy', dependencies: { '@t/circle': 'workspace:*', '@t/policy': 'workspace:*' } }),
    'apps/org/core/grafts/circle-policy/server/drivers/pg/mandate.ts': imports,
  })
  assert.equal(tree({ files: files("import { c } from '@t/circle/models'\nimport { p } from '@t/policy'\nimport { s } from '@t/policy/api'\n") }), '')
  const errors = tree({ files: files("import { c } from '@t/circle'\nimport { p } from '@t/policy/shared/models/index.ts'\n") })
  assert.match(errors, /circle-policy\/server\/drivers\/pg\/mandate\.ts: imports @t\/circle, past the contract of @t\/circle; .* here \.\/models/)
  assert.match(errors, /circle-policy\/server\/drivers\/pg\/mandate\.ts: imports @t\/policy\/shared\/models\/index\.ts, past the contract of @t\/policy; .* here \./)
})
test('a conditional `#` import is resolved through every target it names', () => {
  const conditional = { '#motion': { types: './shared/models/types.ts', default: '@t/motion/app' } }
  const errors = tree({
    files: {
      [`${membership}/package.json`]: manifest('membership', { '@t/motion': 'workspace:*' }, { imports: conditional }),
      [`${membership}/shared/models/types.ts`]: 'export type Card = unknown\n',
      [`${membership}/client/api/views/index.ts`]: "import { Card } from '#motion'\n",
      [`${membership}/shared/models/index.ts`]: "export { motion } from '#motion'\n",
    },
  })
  assert.match(errors, /membership\/client\/api\/views\/index\.ts: imports #motion, the app of @t\/motion; only a shell imports a slice's app/)
  assert.match(errors, /membership\/shared\/models\/index\.ts: re-exports #motion, of @t\/motion; nothing re-exports another package of the tree/)
  const ok = tree({
    files: {
      [`${membership}/package.json`]: manifest('membership', {}, { imports: { '#own/*': { types: './shared/models/*.d.ts', default: './shared/models/*.ts' } } }),
      [`${membership}/shared/models/index.ts`]: "export { member } from '#own/member'\n",
      [`${membership}/shared/models/member.ts`]: 'export const member = 1\n',
    },
  })
  assert.equal(ok, '')
})

test('a package\'s imports stay inside it', () => {
  const errors = tree({ files: { [`${membership}/package.json`]: manifest('membership', {}, { imports: { '#party/*': '../../../../core/ts/src/*' } }) } })
  assert.match(errors, /membership\/package\.json: imports #party\/\* as \.\.\/\.\.\/\.\.\/\.\.\/core\/ts\/src\/\*, outside its package/)
})

const shell = (needs) => ({ 'apps/org/core/shells/web/package.json': JSON.stringify({ name: '@t/shell', dependencies: Object.fromEntries(needs.map((d) => [`@t/${d}`, 'workspace:*'])) }) })

// The plugin barrels, the app's core/registry, as `cella registry`
// generates them: depending on the feats its plugins tie, re-exporting
// their contracts.
const barrels = (needs, text = "export * from '@t/motion/models'\n") => ({
  'apps/org/core/registry/ts/package.json': JSON.stringify({
    name: '@t/plugin',
    exports: { './motion-membership/client': './src/motion-membership/client.ts', './motion-membership/server': './src/motion-membership/server.ts' },
    dependencies: Object.fromEntries(needs.map((d) => [`@t/${d}`, 'workspace:*'])),
  }),
  'apps/org/core/registry/ts/src/motion-membership/client.ts': text,
})

test('a plugin depends on its app\'s core, its barrels among it, and imports only its own two barrels, core and its own files; a shell depends on the plugin; a plugin sits beside the graft of its feats in the other order', () => {
  const errors = tree({
    plugins: { 'motion-membership': { at: org, deps: ['plugin', 'kin'] } },
    grafts: { 'membership-motion': { at: org, by: 'membership', deps: ['membership', 'motion'] } },
    files: {
      ...shell(['motion-membership']),
      ...barrels(['motion', 'membership', 'kin']),
      'apps/org/plugins/motion-membership/ts/package.json': JSON.stringify({ name: '@t/motion-membership', imports: { '#own/*': './src/*' }, dependencies: { '@t/plugin': 'workspace:*', '@t/kin': 'workspace:*' } }),
      'apps/org/plugins/motion-membership/ts/src/index.ts':
        "import { quickCreate } from '@t/plugin/motion-membership/client'\nimport { owner } from '@t/plugin/motion-membership/server'\nimport { plug } from '@t/kin'\nimport { x } from '#own/x.ts'\nimport { y } from './y.ts'\n",
    },
  })
  assert.equal(errors, '')
})

// Employment's package as the tree holds it: its models and bindings
// exported, its models' index re-exporting each of its modules.
const employed = (models = ['panels']) => ({
  'apps/org/feats/employment/package.json': JSON.stringify({
    name: '@t/employment',
    exports: { './models': './shared/models/index.ts', './bindings': './client/api/index.ts' },
    dependencies: { '@t/kin': 'workspace:*' },
  }),
  'apps/org/feats/employment/shared/models/index.ts': models.map((m) => `export * from './${m}.ts'\n`).join(''),
})

test('a feat\'s socket is named for it and typed by core\'s and its own types, and passes', () => {
  const errors = tree({
    deps: { employment: ['kin'] },
    files: {
      ...employed(),
      'apps/org/feats/employment/shared/models/panels.ts':
        "import { socket } from '@t/kin'\nimport type { Worker } from './worker.ts'\n// socket('motion', 'x') in a comment is no socket\nexport const panels = socket<{ person: string; data: Record<string, Worker> }>('employment', 'panels')\n",
      'apps/org/feats/employment/client/api/index.ts': "import { plug } from '@t/kin'\nimport Hours from '../components/Hours.svelte'\nexport { Hours }\n",
      'apps/org/core/registry/ts/package.json': JSON.stringify({
        name: '@t/plugin',
        exports: { './motion-employment/client': './src/motion-employment/client.ts' },
        dependencies: { '@t/motion': 'workspace:*', '@t/employment': 'workspace:*' },
      }),
      'apps/org/core/registry/ts/src/motion-employment/client.ts': "export { panels } from '@t/employment/models'\n",
      'apps/org/plugins/motion-employment/ts/src/app/index.ts': "import { plug } from '@t/kin'\nimport { panels } from '@t/plugin/motion-employment/client'\nimport Votes from './Votes.svelte'\nexport const tie = { name: 'motion-employment', plugs: [plug(panels, Votes)] }\n",
    },
    plugins: { 'motion-employment': { at: org, deps: ['plugin', 'kin'] } },
  })
  assert.equal(errors, '')
})

// A socket a feat's models declare, with the joint that fills it or none.
const panels = (joint = {}) =>
  tree({
    deps: { employment: ['kin'] },
    ...joint,
    files: { ...employed(), 'apps/org/feats/employment/shared/models/panels.ts': "import { socket } from '@t/kin'\nexport const panels = socket<{ person: string }>('employment', 'panels')\n", ...joint.files },
  })

test('a socket no plugin or graft plugs is refused by name', () => {
  assert.match(panels(), /shared\/models\/panels\.ts: declares the socket panels, panels, which no plugin of plugins\/ and no graft joining employment plugs; a feat adds a socket only when a joint fills it/)
})

test('a socket plugged only by a joint of other feats is refused, and one a graft joining it plugs, under another name, passes', () => {
  const stranger = panels({
    plugins: { 'motion-party': { at: org, deps: ['plugin', 'kin'] } },
    files: { 'apps/org/plugins/motion-party/ts/src/app/index.ts': "import { plug } from '@t/kin'\nconst panels = {}\nexport const tie = { name: 'motion-party', plugs: [plug(panels, null)] }\n" },
  })
  assert.match(stranger, /declares the socket panels, panels, which no plugin of plugins\/ and no graft joining employment plugs/)
  const grafted = panels({
    grafts: { 'employment-membership': { at: org, by: 'employment', deps: ['employment', 'membership', 'kin'] } },
    files: { 'apps/org/grafts/employment-membership/src/app/index.ts': "import { plug } from '@t/kin'\nimport { panels as work } from '@t/employment/models'\nexport const plugs = [plug(work, null)]\n" },
  })
  assert.doesNotMatch(grafted, /declares the socket/)
})

test('a socket an employment joint plugs only by a local or an import of the same name from elsewhere is refused, and one through its barrel passes', () => {
  const plugin = { 'employment-party': { at: org, deps: ['plugin', 'party', 'kin'] } }
  const own = panels({
    plugins: plugin,
    files: { 'apps/org/plugins/employment-party/ts/src/app/index.ts': "import { plug } from '@t/kin'\nconst panels = {}\nexport const tie = { name: 'employment-party', plugs: [plug(panels, null)] }\n" },
  })
  assert.match(own, /declares the socket panels, panels, which no plugin of plugins\/ and no graft joining employment plugs/)
  const elsewhere = panels({
    plugins: plugin,
    files: { 'apps/org/plugins/employment-party/ts/src/app/index.ts': "import { plug } from '@t/kin'\nimport { panels } from '@t/party/models'\nexport const tie = { name: 'employment-party', plugs: [plug(panels, null)] }\n" },
  })
  assert.match(elsewhere, /declares the socket panels, panels, which no plugin of plugins\/ and no graft joining employment plugs/)
  const barrel = panels({
    plugins: plugin,
    files: {
      'apps/org/core/registry/ts/package.json': JSON.stringify({
        name: '@t/plugin',
        exports: { './employment-party/client': './src/employment-party/client.ts' },
        dependencies: { '@t/employment': 'workspace:*', '@t/party': 'workspace:*' },
      }),
      'apps/org/core/registry/ts/src/employment-party/client.ts': "export * from '@t/party/bindings'\nexport * from '@t/employment/models'\n",
      'apps/org/plugins/employment-party/ts/src/app/index.ts': "import { plug } from '@t/kin'\nimport { panels as work } from '@t/plugin/employment-party/client'\nexport const tie = { name: 'employment-party', plugs: [plug(work, null)] }\n",
    },
  })
  assert.doesNotMatch(barrel, /declares the socket/)
})

test('a socket an employment joint plugs only by another export of employment of the same name is refused, and the socket itself, renamed on the way, passes', () => {
  const plugin = { 'employment-party': { at: org, deps: ['employment', 'party', 'kin'] } }
  const tie = (spec) => `import { plug } from '@t/kin'\nimport { panels } from '${spec}'\nexport const tie = { name: 'employment-party', plugs: [plug(panels, null)] }\n`
  const other = panels({
    plugins: plugin,
    files: {
      'apps/org/feats/employment/client/api/index.ts': 'export const panels = {}\n',
      'apps/org/plugins/employment-party/ts/src/app/index.ts': tie('@t/employment/bindings'),
    },
  })
  assert.match(other, /declares the socket panels, panels, which no plugin of plugins\/ and no graft joining employment plugs/)
  const sibling = panels({
    plugins: plugin,
    files: {
      ...employed(['panels', 'other']),
      'apps/org/feats/employment/shared/models/other.ts': 'export const panels = {}\n',
      'apps/org/feats/employment/shared/models/index.ts': "export { panels } from './other.ts'\n",
      'apps/org/plugins/employment-party/ts/src/app/index.ts': tie('@t/employment/models'),
    },
  })
  assert.match(sibling, /declares the socket panels, panels, which no plugin of plugins\/ and no graft joining employment plugs/)
  const renamed = panels({
    plugins: plugin,
    files: {
      'apps/org/feats/employment/shared/models/index.ts': "export { panels as hours } from './panels.ts'\n",
      'apps/org/plugins/employment-party/ts/src/app/index.ts': "import { plug } from '@t/kin'\nimport { hours as panels } from '@t/employment/models'\nexport const tie = { name: 'employment-party', plugs: [plug(panels, null)] }\n",
    },
  })
  assert.doesNotMatch(renamed, /declares the socket/)
})

test('a feat\'s socket named for another feat is refused', () => {
  const errors = tree({
    deps: { employment: ['kin'] },
    files: { 'apps/org/feats/employment/shared/models/panels.ts': "import { socket } from '@t/kin'\nexport const panels = socket<{ person: string }>('membership', 'panels')\n" },
  })
  assert.match(errors, /shared\/models\/panels\.ts: declares the socket panels under membership's name; a feat declares its sockets under its own, socket\('employment', 'panels'\)/)
})

test('a socket whose props import another feat\'s model is refused, with no dependency declared', () => {
  const errors = tree({
    deps: { employment: ['kin'] },
    files: {
      'apps/org/feats/employment/shared/models/panels.ts':
        "import { socket } from '@t/kin'\nimport type { Seat } from '@t/membership/models'\nexport const panels = socket<{ seat: Seat }>('employment', 'panels')\n",
    },
  })
  assert.match(errors, /shared\/models\/panels\.ts: declares a socket and imports @t\/membership\/models, of @t\/membership; a feat's sockets and plugs name only core's types and its own/)
})

test('a plug in a feat\'s ./bindings typed by a peer\'s model is refused', () => {
  const errors = tree({
    deps: { employment: ['kin'] },
    files: {
      'apps/org/feats/employment/package.json': JSON.stringify({ name: '@t/employment', imports: { '#peer': '@t/motion/models' }, dependencies: { '@t/kin': 'workspace:*' } }),
      'apps/org/feats/employment/client/api/index.ts': "import type { Motion } from '#peer'\nimport Hours from '../components/Hours.svelte'\nexport { Hours }\n",
    },
  })
  assert.match(errors, /client\/api\/index\.ts: is of its \.\/bindings, where its plugs are, and imports #peer, of @t\/motion/)
})

test('a plugin is named by two distinct feats of its app, owner first', () => {
  const errors = tree({
    plugins: {
      motion: { at: org },
      'motion-motion': { at: org },
      'motion-ghost': { at: org },
    },
  })
  assert.match(errors, /apps\/org\/plugins\/motion: a plugin is named by its owner and its host, two feats, <owner>-<host>/)
  assert.match(errors, /apps\/org\/plugins\/motion-motion: a plugin is named by its owner and its host/)
  assert.match(errors, /apps\/org\/plugins\/motion-ghost: ties ghost, which is not a feat below apps\/org/)
})

test('a plugin shares no graft\'s name: the graft holds that tie', () => {
  const errors = tree({
    plugins: { 'membership-motion': { at: org } },
    grafts: { 'membership-motion': { at: org, by: 'membership' } },
  })
  assert.match(errors, /apps\/org\/plugins\/membership-motion: the graft membership-motion holds this tie/)
})

test('a plugin depends on no feat and no graft, and no feat depends on it nor on the barrels', () => {
  const errors = tree({
    deps: { motion: ['membership-motion'], party: ['plugin'] },
    plugins: { 'membership-motion': { at: org, deps: ['motion', 'employment-membership'] } },
    grafts: { 'employment-membership': { at: org, by: 'employment' } },
    files: barrels(['motion']),
  })
  assert.match(errors, /plugin membership-motion \(apps\/org\/plugins\/membership-motion\/ts\) may not depend on core apps\/org\/feats\/motion/)
  assert.match(errors, /plugin membership-motion \(apps\/org\/plugins\/membership-motion\/ts\) may not depend on graft employment-membership/)
  assert.match(errors, /core apps\/org\/feats\/motion \(apps\/org\/feats\/motion\) may not depend on plugin membership-motion/)
  assert.match(errors, /core apps\/org\/feats\/party \(apps\/org\/feats\/party\) may not depend on core apps\/org/)
})

test('a plugin imports nothing but its own two barrels, its app\'s core and its own files: not its feats\' contracts, another plugin\'s barrels, nor a package off the tree', () => {
  const errors = tree({
    plugins: { 'motion-membership': { at: org, deps: ['plugin', 'motion', 'kin'] } },
    files: {
      ...barrels(['motion', 'membership']),
      'apps/org/plugins/motion-membership/ts/src/index.ts':
        "import { Card } from '@t/motion/models'\nimport { socket } from '@t/plugin/party-motion/client'\nimport { mount } from 'svelte'\nimport { owner } from '@t/plugin/motion-membership/server'\n",
    },
  })
  const refused = (spec) => new RegExp(`plugins/motion-membership/ts/src/index\\.ts: imports ${spec.replace(/[/.]/g, '\\$&')}; a plugin imports only its two generated barrels, @t/plugin/motion-membership/client and @t/plugin/motion-membership/server, its app's core and its own files`)
  assert.match(errors, refused('@t/motion/models'))
  assert.match(errors, refused('@t/plugin/party-motion/client'))
  assert.match(errors, refused('svelte'))
  assert.doesNotMatch(errors, /imports @t\/plugin\/motion-membership\/server;/)
})

test('a plugin\'s `#` import is held under every condition it maps', () => {
  const errors = tree({
    plugins: { 'motion-membership': { at: org, deps: ['kin', 'motion'] } },
    files: {
      'apps/org/plugins/motion-membership/ts/package.json': JSON.stringify({
        name: '@t/motion-membership',
        imports: { '#x': { browser: 'svelte', default: '@t/kin' }, '#y': { browser: '@t/motion/models', default: './src/y.ts' }, '#z': '@t/kin' },
        dependencies: { '@t/kin': 'workspace:*', '@t/motion': 'workspace:*' },
      }),
      'apps/org/plugins/motion-membership/ts/src/index.ts': "import { x } from '#x'\nimport { y } from '#y'\nimport { z } from '#z'\n",
    },
  })
  assert.match(errors, /plugins\/motion-membership\/ts\/src\/index\.ts: imports #x; a plugin imports only its two generated barrels/)
  assert.match(errors, /plugins\/motion-membership\/ts\/src\/index\.ts: imports #y; a plugin imports only its two generated barrels/)
  assert.doesNotMatch(errors, /imports #z;/)
})

test('a plugin\'s client side imports no server barrel, by its name, a `#` import or an alias', () => {
  const errors = tree({
    plugins: { 'motion-membership': { at: org } },
    files: {
      ...barrels(['motion']),
      'apps/org/plugins/motion-membership/ts/package.json': JSON.stringify({
        name: '@t/motion-membership',
        imports: { '#server': '@t/plugin/motion-membership/server' },
        dependencies: { '@t/plugin': 'workspace:*', barrel: 'workspace:@t/plugin@*' },
      }),
      'apps/org/plugins/motion-membership/ts/src/hooks/useX.ts': "import { owner } from '#server'\nimport { events } from 'barrel/motion-membership/server'\n",
      'apps/org/plugins/motion-membership/ts/src/app/X.svelte': "<script lang=\"ts\">\n  import { owner } from '@t/plugin/motion-membership/server'\n</script>\n",
      'apps/org/plugins/motion-membership/ts/src/api/effects.ts': "import { owner } from '@t/plugin/motion-membership/server'\n",
      'apps/org/plugins/motion-membership/ts/src/bindings/plugs.ts': "import { owner } from '#server'\n",
    },
  })
  assert.match(errors, /src\/hooks\/useX\.ts: imports #server, its server barrel, from a client layer/)
  assert.match(errors, /src\/hooks\/useX\.ts: imports barrel\/motion-membership\/server, its server barrel, from a client layer/)
  assert.match(errors, /src\/app\/X\.svelte: imports @t\/plugin\/motion-membership\/server, its server barrel, from a client layer/)
  assert.match(errors, /src\/bindings\/plugs\.ts: imports #server, its server barrel, from a client layer/)
  assert.doesNotMatch(errors, /effects\.ts/)
})

test('a plugin imports no slice\'s app, a core feat\'s neither', () => {
  const errors = tree({
    plugins: { 'motion-membership': { at: org, deps: ['circle'] } },
    files: {
      'apps/org/core/feats/circle/package.json': JSON.stringify({ name: '@t/circle', exports: { './app': './src/app/index.ts' } }),
      'apps/org/plugins/motion-membership/ts/src/index.ts': "import { app } from '@t/circle/app'\n",
    },
  })
  assert.match(errors, /plugins\/motion-membership\/ts\/src\/index\.ts: imports @t\/circle\/app, the app of @t\/circle; only a shell imports a slice's app/)
})

test('the barrels export each plugin\'s two and re-export the contracts of the feats their plugins tie, which no other package may', () => {
  assert.equal(tree({ files: barrels(['motion']) }), '')
  const stray = barrels(['motion'])
  stray['apps/org/core/registry/ts/package.json'] = JSON.stringify({ name: '@t/plugin', exports: { './models': './src/models/index.ts', './motion-membership/client': './src/elsewhere.ts' } })
  const refused = tree({ files: stray })
  assert.match(refused, /core\/registry\/ts\/package\.json: exports \.\/models; the barrels export only \.\/<owner>-<host>\/client and \/server/)
  assert.match(refused, /core\/registry\/ts\/package\.json: exports \.\/motion-membership\/client; the barrels export only/)
  assert.match(tree({ deps: { kin: ['motion'] }, files: { 'apps/org/core/libs/kin/ts/src/index.ts': "export * from '@t/motion/models'\n" } }), /re-exports @t\/motion\/models/)
})

test('a plugin holds no commands, handlers or state', () => {
  const at = 'apps/org/plugins/motion-party/ts/src'
  const ok = tree({
    plugins: { 'motion-party': { at: org } },
    files: { [`${at}/index.ts`]: "const label = 'agenda'\n\nexport const tie = () => label\n", [`${at}/models/plugs.ts`]: 'export const plugs = () => []\n' },
  })
  assert.doesNotMatch(ok, /plugin holds no/)
  const errors = tree({
    plugins: { 'motion-party': { at: org } },
    files: {
      [`${at}/models/commands.ts`]: 'export const actions = {}\n',
      [`${at}/api/propose.ts`]: declaring,
      [`${at}/handlers/propose.ts`]: 'export const propose = () => 1\n',
      [`${at}/drivers/db.ts`]: 'export const db = () => 1\n',
      [`${at}/models/status.ts`]: 'export const status = () => 1\n',
      [`${at}/index.ts`]: 'export let seen = 0\n',
    },
  })
  const why = /a plugin holds no SQL, commands, handlers or state; a tie that must remember is a graft/
  assert.match(errors, new RegExp(`${at}/models/commands\\.ts: declares a command; ${why.source}`))
  assert.match(errors, new RegExp(`${at}/api/propose\\.ts: declares a command`))
  assert.match(errors, new RegExp(`${at}/handlers/propose\\.ts: is a handler`))
  assert.match(errors, new RegExp(`${at}/drivers/db\\.ts: keeps state`))
  assert.match(errors, new RegExp(`${at}/models/status\\.ts: keeps state`))
  assert.match(errors, new RegExp(`${at}/index\\.ts: keeps module-level mutable state`))
})

test('an e2e scenario covers slices the tree holds, and one driving the shell names them or walks them', () => {
  const e2e = 'apps/org/core/shells/web/_e2e'
  const errors = tree({
    grafts: { 'membership-motion': { at: org, by: 'membership', deps: ['motion', 'membership'] } },
    files: {
      [`${e2e}/browser.ts`]: '// the browsers\n',
      [`${e2e}/walk.ts`]: "import { open } from './browser.ts'\n",
      [`${e2e}/admit.test.ts`]: "// covers: membership-motion motion party\n\nimport { open } from './browser.ts'\n",
      [`${e2e}/sign.test.ts`]: "// covers: core\n\nimport { open } from './browser.ts'\n",
      [`${e2e}/every.test.ts`]: '// covers: all\n',
      [`${e2e}/plain.test.ts`]: "import { a } from '@t/motion'\n",
      [`${e2e}/bad.test.ts`]: "// covers: motion payroll\n\nimport { a } from '@t/motion'\n",
      [`${e2e}/bare.test.ts`]: "import { open } from './browser.ts'\n",
      [`${e2e}/through.test.ts`]: "import { walk } from './walk.ts'\n",
      [`${e2e}/walking.test.ts`]: "// walks: collections\n\nimport { open } from './browser.ts'\n",
      [`${e2e}/strays.test.ts`]: "// walks: pages\n\nimport { open } from './browser.ts'\n",
    },
  })
  assert.deepEqual(errors.trim().split('\n').sort(), [
    `feat check: ${e2e}/bad.test.ts: covers payroll, a slice apps/org lacks`,
    `feat check: ${e2e}/bare.test.ts: drives the shell and has no \`// covers: <slice> …\` line naming the slices whose pages it drives, nor a \`// walks:\` line`,
    `feat check: ${e2e}/strays.test.ts: walks pages, neither \`collections\` nor \`slices\``,
    `feat check: ${e2e}/through.test.ts: drives the shell and has no \`// covers: <slice> …\` line naming the slices whose pages it drives, nor a \`// walks:\` line`,
  ])
})

test('a slice that registers a guard holds a conformance test, or is pending, and a pending one holds none', () => {
  const guard = "INSERT INTO cella.guard (op, fn, owner) VALUES ('party:party:hold', 'party.holds(jsonb)', 'party');\n"
  const unheld = tree({ files: { 'apps/org/feats/party/server/drivers/pg/001-party.sql': guard } })
  assert.match(unheld, /party registers a guard and holds no _tests\/conformance\.test\.ts; every guard comes from a rule/)
  const held = tree({ files: { 'apps/org/feats/party/server/drivers/pg/001-party.sql': guard, 'apps/org/feats/party/_tests/conformance.test.ts': 'unsaid(sql, rules, guards)\n' } })
  assert.doesNotMatch(held, /conformance/)
})

test('a ruled slice\'s conformance test holds its guards\' words, or it is unsaid, and an unsaid one holds them not', () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-unsaid-'))
  const sql = 'apps/org/feats/party/server/drivers/pg'
  const test = 'apps/org/feats/party/_tests/conformance.test.ts'
  mkdirSync(join(repo, sql), { recursive: true })
  mkdirSync(join(repo, dirname(test)), { recursive: true })
  writeFileSync(join(repo, sql, '001-party.sql'), "INSERT INTO cella.guard (op, fn, owner) VALUES ('party:party:hold', 'party.holds(jsonb)', 'party');\n")
  writeFileSync(join(repo, test), 'assert.deepEqual(unheld(sql, rules, guards), [])\n')
  try {
    assert.deepEqual(unruled(repo, [sql], new Set(), new Set()).errors, [
      `apps/org/feats/party/_tests/conformance.test.ts: party's test holds not its guards' words to its rules'; call unsaid, so a refusal reads the same in the preview and from the notary (architecture.md, "Conformance")`,
    ])
    assert.deepEqual(unruled(repo, [sql], new Set(), new Set(['party'])).errors, [])
    writeFileSync(join(repo, test), 'assert.deepEqual(unsaid(sql, rules, guards), [])\n')
    assert.deepEqual(unruled(repo, [sql], new Set(), new Set()).errors, [])
    assert.deepEqual(unruled(repo, [sql], new Set(), new Set(['party'])).errors, ["tools/guards.mjs: party's conformance test calls unsaid and is still listed unsaid; take it out of unsaid"])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a slice whose collection names its records\' readers holds them equal to row-level security\'s, calling unread', () => {
  const repo = mkdtempSync(join(tmpdir(), 'cella-unread-'))
  const sql = 'apps/org/feats/party/server/drivers/pg'
  const test = 'apps/org/feats/party/_tests/conformance.test.ts'
  mkdirSync(join(repo, sql), { recursive: true })
  mkdirSync(join(repo, dirname(test)), { recursive: true })
  mkdirSync(join(repo, 'apps/org/feats/party/server/api'), { recursive: true })
  writeFileSync(join(repo, sql, '001-party.sql'), "INSERT INTO cella.guard (op, fn, owner) VALUES ('party:party:hold', 'party.holds(jsonb)', 'party');\n")
  writeFileSync(join(repo, test), 'assert.deepEqual(unsaid(sql, rules, guards), [])\n')
  writeFileSync(join(repo, 'apps/org/feats/party/server/api/index.ts'), 'export const slice = {\n  collection: {\n    readers,\n  },\n}\n')
  try {
    assert.deepEqual(unruled(repo, [sql], new Set(), new Set()).errors, [
      `apps/org/feats/party: party's collection names its records' readers, and its _tests/conformance.test.ts holds them not; call unread, so the preview names as readers those row-level security lets read (architecture.md, "Conformance")`,
    ])
    writeFileSync(join(repo, test), 'assert.deepEqual(unsaid(sql, rules, guards), [])\nassert.deepEqual(await unread(db, { table, make, readers }), [])\n')
    assert.deepEqual(unruled(repo, [sql], new Set(), new Set()).errors, [])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a pending slice registers its guards without a conformance test, and one that holds one leaves the list', () => {
  // The repository's list is empty; this one names motion pending, as the list did while it shrank,
  // and unsaid, so its empty conformance test is held to nothing but leaving pending.
  const repo = mkdtempSync(join(tmpdir(), 'cella-guards-'))
  const sql = 'apps/org/feats/motion/server/drivers/pg'
  mkdirSync(join(repo, sql), { recursive: true })
  writeFileSync(join(repo, sql, '001-motion.sql'), "INSERT INTO cella.guard (op, fn, owner) VALUES ('motion:motion:close', 'motion.closes(jsonb)', 'motion');\n")
  const held = new Set(['motion'])
  const quiet = new Set(['motion'])
  try {
    assert.deepEqual(unruled(repo, [sql], held, quiet).errors, [])
    mkdirSync(join(repo, 'apps/org/feats/motion/_tests'), { recursive: true })
    writeFileSync(join(repo, 'apps/org/feats/motion/_tests/conformance.test.ts'), '')
    assert.deepEqual(unruled(repo, [sql], held, quiet).errors, ['tools/guards.mjs: motion holds a conformance test and is still pending; take it out of pending'])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a feat declares each change flag it reads, reads only its own, and none stands that nothing reads', () => {
  const party = 'apps/org/feats/party'
  const toml = (flags) => `name = "party"\ncategory = "office"\nrequires = []\ngrafts = []\nflags = ${JSON.stringify(flags)}\n`
  assert.equal(
    tree({
      files: {
        [`${party}/feat.toml`]: toml(['split', 'quick-join']),
        [`${party}/server/handlers/join.ts`]: "export const join = async (db) => (await flagged(db, 'party', 'split')) ? 1 : 0\n",
        [`${party}/client/components/Join.svelte`]: "<script lang=\"ts\">\n  const quick = useFlag('party', 'quick-join')\n</script>\n",
      },
    }),
    '',
  )
  const errors = tree({
    files: {
      [`${party}/feat.toml`]: toml(['split', 'gone', 'Bad_Name']),
      [`${party}/server/handlers/join.ts`]: "export const join = (db) => flagged(db, 'party', 'split')\nexport const late = (db) => flagged(db, 'party', 'later')\n",
      [`${party}/server/drivers/pg/002-join.sql`]: "SELECT cella.flagged('motion', 'fast');\n",
      [`${party}/_tests/join.test.ts`]: "flagged(db, 'party', 'gone')\n",
    },
  })
  assert.match(errors, /apps\/org\/feats\/party\/feat\.toml: declares the change flag gone, which nothing of party reads; once its change is whole, remove the flag with the branch it chose between/)
  assert.match(errors, /apps\/org\/feats\/party\/feat\.toml: declares the change flag "Bad_Name"; a flag is a lowercase word, or words joined by hyphens/)
  assert.match(errors, /party\/server\/handlers\/join\.ts:2: reads the change flag later, which apps\/org\/feats\/party\/feat\.toml does not declare/)
  assert.match(errors, /party\/server\/drivers\/pg\/002-join\.sql:1: reads the change flag fast of motion; only the feat declaring a flag reads it, never another slice/)
  assert.doesNotMatch(errors, /declares the change flag split/)
})
