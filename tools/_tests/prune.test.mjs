// The pruned tree: every slice above core left out of a copy of the app,
// the shell's composition root above core emptied and the manifests'
// dependencies on what was left out dropped; a core package or the shell
// that still imports a slice above core fails it, naming the file and the
// slice. Kept, one feat stands on core alone, and fails where it imports
// another feat or a graft; a joint kept stands with exactly its feats and
// the grafts and plugins among them, and fails where it imports a feat it
// does not join; and a tree kept is installed as a coop would install it,
// its app.toml naming only what it kept and its composition root
// mounting what the registry installs.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const pruner = new URL('../prune.mjs', import.meta.url).pathname

// What each test reads of the copy.
const READ = [
  'apps/org/feats/motion/feat.toml',
  'apps/org/feats/meeting/feat.toml',
  'apps/org/grafts/meeting-motion/package.json',
  'apps/org/app.toml',
  'apps/org/core/shells/web/_e2e/motion.test.ts',
  'apps/org/core/shells/web/src/lib/feats/index.ts',
  'apps/org/core/shells/web/src/lib/server/feats/index.ts',
  'apps/org/core/shells/web/package.json',
  'apps/org/core/feats/circle/src/index.ts',
  'apps/org/core/registry/ts/src/motion-meeting/server.ts',
  'apps/org/core/registry/ts/src/document-motion/server.ts',
  'apps/org/core/registry/ts/package.json',
  'apps/org/feats/document/feat.toml',
  'apps/org/grafts/document-motion/package.json',
  'apps/org/grafts/document-meeting-motion/package.json',
  'apps/org/plugins/motion-meeting/package.json',
  'apps/org/plugins/document-motion/package.json',
]

// A throwaway app: core's circle, a feat motion and a graft of it, and
// the shell, whose composition root above core names the feat; `files`
// writes each file by its path over them.
function pruned(files = {}, keep = null) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-prune-'))
  const into = mkdtempSync(join(tmpdir(), 'cella-pruned-'))
  const write = (path, text) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  const pkg = (dir, name, deps = []) =>
    write(join(dir, 'package.json'), JSON.stringify({ name, dependencies: Object.fromEntries(deps.map((d) => [d, 'workspace:*'])) }))
  spawnSync('git', ['init', '-q', repo])
  write('.gitignore', 'node_modules/\n')
  write('package.json', '{}')
  write('apps/org/app.toml', 'name = "org"\n')
  pkg('apps/org/core/feats/circle', '@t/circle')
  write('apps/org/core/feats/circle/src/index.ts', 'export const circle = 1\n')
  write('apps/org/feats/motion/feat.toml', 'name = "motion"\ngrafts = []\n')
  pkg('apps/org/feats/motion', '@t/motion', ['@t/circle'])
  write('apps/org/feats/motion/src/index.ts', "import { circle } from '@t/circle'\nexport const motion = circle\n")
  pkg('apps/org/grafts/meeting-motion', '@t/graft-meeting-motion', ['@t/motion'])
  pkg('apps/org/core/shells/web', '@t/org', ['@t/circle', '@t/motion', '@t/graft-meeting-motion'])
  write('apps/org/core/shells/web/src/lib/slices.ts', "import { circle } from '@t/circle'\nimport { feats } from './feats/index.ts'\nexport const apps = [circle, ...feats]\n")
  write('apps/org/core/shells/web/src/lib/feats/index.ts', "import { motion } from '@t/motion'\nexport const feats = [motion]\n")
  write('apps/org/core/shells/web/src/lib/server/feats/index.ts', "import { motion } from '@t/motion'\nexport const feats = [motion]\n")
  write('apps/org/core/shells/web/_e2e/motion.test.ts', "import { motion } from '@t/motion'\n")
  for (const [path, text] of Object.entries(files)) {
    write(path, text)
  }
  try {
    const run = spawnSync(process.execPath, [pruner, repo, into, ...(keep ? ['--keep', keep] : [])], { encoding: 'utf8' })
    const kept = Object.fromEntries(READ.map((p) => [p, existsSync(join(into, p)) ? readFileSync(join(into, p), 'utf8') : null]))
    return { code: run.status, errors: run.stderr, read: (path) => kept[path] }
  } finally {
    rmSync(repo, { recursive: true, force: true })
    rmSync(into, { recursive: true, force: true })
  }
}

test('core and the shell stand without the slices above core, which the copy leaves out', () => {
  const { code, errors, read } = pruned()
  assert.equal(errors, '')
  assert.equal(code, 0)
  assert.equal(read('apps/org/feats/motion/feat.toml'), null)
  assert.equal(read('apps/org/grafts/meeting-motion/package.json'), null)
  assert.equal(read('apps/org/core/shells/web/_e2e/motion.test.ts'), null)
  assert.match(read('apps/org/core/shells/web/src/lib/feats/index.ts'), /export const feats: App\[\] = \[\]/)
  assert.match(read('apps/org/core/shells/web/src/lib/server/feats/index.ts'), /export const feats: Slice\[\] = \[\]/)
  assert.deepEqual(JSON.parse(read('apps/org/core/shells/web/package.json')).dependencies, { '@t/circle': 'workspace:*' })
  assert.ok(read('apps/org/core/feats/circle/src/index.ts'))
})

test('the plugin barrels, which re-export the feats their plugins tie, are left out with the plugins', () => {
  const { code, errors, read } = pruned({
    'apps/org/core/registry/ts/package.json': JSON.stringify({ name: '@t/plugin', dependencies: { '@t/motion': 'workspace:*' } }),
    'apps/org/core/registry/ts/src/motion-meeting/server.ts': "export { slice as owner } from '@t/motion/api'\n",
  })
  assert.equal(errors, '')
  assert.equal(code, 0)
  assert.equal(read('apps/org/core/registry/ts/src/motion-meeting/server.ts'), null)
})

test('a core package importing a feat fails the pruned build', () => {
  const { code, errors } = pruned({ 'apps/org/core/feats/circle/src/index.ts': "export { motion } from '@t/motion/api'\n" })
  assert.equal(code, 1)
  assert.match(errors, /apps\/org\/core\/feats\/circle\/src\/index\.ts imports @t\/motion, a slice above core: @t\/circle must stand without it/)
})

test('the shell importing a feat outside its composition root fails the pruned build', () => {
  const { code, errors } = pruned({ 'apps/org/core/shells/web/src/routes/join/+page.server.ts': "import { accept } from '@t/motion'\n" })
  assert.equal(code, 1)
  assert.match(errors, /apps\/org\/core\/shells\/web\/src\/routes\/join\/\+page\.server\.ts imports @t\/motion, a slice above core: @t\/org must stand without it/)
})

test('one feat kept stands on core alone, every other feat and every graft left out', () => {
  const { code, errors, read } = pruned({ 'apps/org/feats/meeting/feat.toml': 'name = "meeting"\n' }, 'motion')
  assert.equal(errors, '')
  assert.equal(code, 0)
  assert.ok(read('apps/org/feats/motion/feat.toml'))
  assert.equal(read('apps/org/feats/meeting/feat.toml'), null)
  assert.equal(read('apps/org/grafts/meeting-motion/package.json'), null)
  assert.match(read('apps/org/core/shells/web/src/lib/feats/index.ts'), /export const feats: App\[\] = \[\.\.\.installed\]/)
})

test('a feat kept alone that imports another feat or a graft fails', () => {
  const { code, errors } = pruned({
    'apps/org/feats/meeting/feat.toml': 'name = "meeting"\n',
    'apps/org/feats/meeting/package.json': JSON.stringify({ name: '@t/meeting' }),
    'apps/org/feats/motion/src/index.ts': "import { meeting } from '@t/meeting/api'\nimport { both } from '@t/graft-meeting-motion/api'\n",
  }, 'motion')
  assert.equal(code, 1)
  assert.match(errors, /apps\/org\/feats\/motion\/src\/index\.ts imports @t\/meeting, a slice above core: @t\/motion must stand without it/)
  assert.match(errors, /apps\/org\/feats\/motion\/src\/index\.ts imports @t\/graft-meeting-motion, a slice above core/)
})

// Three feats and the grafts among them, for a joint kept with its feats.
const JOINED = {
  'apps/org/feats/meeting/feat.toml': 'name = "meeting"\n',
  'apps/org/feats/meeting/package.json': JSON.stringify({ name: '@t/meeting' }),
  'apps/org/feats/document/feat.toml': 'name = "document"\n',
  'apps/org/feats/document/package.json': JSON.stringify({ name: '@t/document' }),
  'apps/org/grafts/document-motion/package.json': JSON.stringify({ name: '@t/graft-document-motion' }),
  'apps/org/grafts/document-meeting-motion/package.json': JSON.stringify({ name: '@t/graft-document-meeting-motion' }),
  'apps/org/app.toml': 'coop = "Test"\n\nfeats = [\n  "document",\n  "motion",\n  "meeting",\n]\n\ngrafts = [\n  "document-motion",\n  "meeting-motion",\n  "document-meeting-motion",\n]\n\n[jurisdiction]\ncountry = "FR"\n',
}

test('a graft kept keeps exactly its feats and the grafts joining some of them', () => {
  const pair = pruned(JOINED, 'meeting-motion')
  assert.equal(pair.errors, '')
  assert.equal(pair.code, 0)
  assert.ok(pair.read('apps/org/feats/motion/feat.toml'))
  assert.ok(pair.read('apps/org/feats/meeting/feat.toml'))
  assert.ok(pair.read('apps/org/grafts/meeting-motion/package.json'))
  assert.equal(pair.read('apps/org/feats/document/feat.toml'), null)
  assert.equal(pair.read('apps/org/grafts/document-motion/package.json'), null)
  assert.equal(pair.read('apps/org/grafts/document-meeting-motion/package.json'), null)
  assert.equal(pair.read('apps/org/app.toml'), 'coop = "Test"\n\nfeats = [\n  "motion",\n  "meeting",\n]\n\ngrafts = [\n  "meeting-motion",\n]\n\n[jurisdiction]\ncountry = "FR"\n')
  assert.match(pair.read('apps/org/core/shells/web/src/lib/feats/index.ts'), /import \{ installed \} from '\.\/registry\.ts'\n[\s\S]*export const feats: App\[\] = \[\.\.\.installed\]\nexport \{ plugins \} from '\.\/registry\.ts'/)
  assert.match(pair.read('apps/org/core/shells/web/src/lib/server/feats/index.ts'), /export const feats: Slice\[\] = \[\.\.\.installed\]\nexport \{ along, plugins \} from '\.\/registry\.ts'/)
  const three = pruned(JOINED, 'document-meeting-motion')
  assert.equal(three.errors, '')
  assert.equal(three.code, 0)
  assert.ok(three.read('apps/org/feats/document/feat.toml'))
  assert.ok(three.read('apps/org/grafts/meeting-motion/package.json'))
  assert.ok(three.read('apps/org/grafts/document-motion/package.json'))
  assert.ok(three.read('apps/org/grafts/document-meeting-motion/package.json'))
  assert.match(three.read('apps/org/app.toml'), /feats = \[\n {2}"document",\n {2}"motion",\n {2}"meeting",\n\]\n\ngrafts = \[\n {2}"document-motion",\n {2}"meeting-motion",\n {2}"document-meeting-motion",\n\]/)
})

test('a graft kept keeps the plugins joining some of its feats, with their barrels, and no other', () => {
  const { code, errors, read } = pruned(
    {
      ...JOINED,
      'apps/org/plugins/motion-meeting/package.json': JSON.stringify({ name: '@t/plugin-motion-meeting' }),
      'apps/org/plugins/document-motion/package.json': JSON.stringify({ name: '@t/plugin-document-motion' }),
      'apps/org/core/registry/ts/package.json': JSON.stringify({ name: '@t/plugin', dependencies: { '@t/motion': 'workspace:*', '@t/document': 'workspace:*' } }),
      'apps/org/core/registry/ts/src/motion-meeting/server.ts': "export { motion as owner } from '@t/motion/api'\n",
      'apps/org/core/registry/ts/src/document-motion/server.ts': "export { document as owner } from '@t/document/api'\n",
    },
    'meeting-motion',
  )
  assert.equal(errors, '')
  assert.equal(code, 0)
  assert.ok(read('apps/org/plugins/motion-meeting/package.json'))
  assert.ok(read('apps/org/core/registry/ts/src/motion-meeting/server.ts'))
  assert.equal(read('apps/org/plugins/document-motion/package.json'), null)
  assert.equal(read('apps/org/core/registry/ts/src/document-motion/server.ts'), null)
})

test('a graft kept with its feats that imports a feat it does not join fails', () => {
  const { code, errors } = pruned(
    { ...JOINED, 'apps/org/grafts/meeting-motion/server/index.ts': "import { document } from '@t/document/api'\n" },
    'meeting-motion',
  )
  assert.equal(code, 1)
  assert.match(errors, /apps\/org\/grafts\/meeting-motion\/server\/index\.ts imports @t\/document, a slice above core: @t\/graft-meeting-motion must stand without it/)
})

test('a plugin kept keeps its feats and its own barrel, and no other plugin\'s', () => {
  const { code, errors, read } = pruned(
    {
      ...JOINED,
      'apps/org/plugins/motion-meeting/package.json': JSON.stringify({ name: '@t/plugin-motion-meeting' }),
      'apps/org/core/registry/ts/package.json': JSON.stringify({ name: '@t/plugin', dependencies: { '@t/motion': 'workspace:*', '@t/document': 'workspace:*' } }),
      'apps/org/core/registry/ts/src/motion-meeting/server.ts': "export { motion as owner } from '@t/motion/api'\n",
      'apps/org/core/registry/ts/src/document-motion/server.ts': "export { document as owner } from '@t/document/api'\n",
    },
    'motion-meeting',
  )
  assert.equal(errors, '')
  assert.equal(code, 0)
  assert.ok(read('apps/org/plugins/motion-meeting/package.json'))
  assert.ok(read('apps/org/feats/meeting/feat.toml'))
  assert.ok(read('apps/org/core/registry/ts/src/motion-meeting/server.ts'))
  assert.equal(read('apps/org/core/registry/ts/src/document-motion/server.ts'), null)
  assert.deepEqual(JSON.parse(read('apps/org/core/registry/ts/package.json')).dependencies, { '@t/motion': 'workspace:*' })
  assert.equal(read('apps/org/feats/document/feat.toml'), null)
})

test('keeping a slice the app lacks, or a joint of a feat it lacks, is refused', () => {
  const none = pruned({}, 'ledger')
  assert.equal(none.code, 2)
  assert.match(none.errors, /prune: no feat, graft or plugin ledger in apps\/org/)
  const lacking = pruned({ 'apps/org/grafts/ledger-motion/package.json': JSON.stringify({ name: '@t/graft-ledger-motion' }) }, 'ledger-motion')
  assert.equal(lacking.code, 2)
  assert.match(lacking.errors, /prune: apps\/org\/grafts\/ledger-motion joins ledger, no feat of apps\/org\/feats/)
})

test('a folder a removed joint left holding only ignored files is no joint', () => {
  const left = { 'apps/org/grafts/meeting-proposal/node_modules/x/package.json': '{}', 'apps/org/grafts/document-motion/node_modules/x/package.json': '{}' }
  const gone = pruned(left, 'meeting-proposal')
  assert.equal(gone.code, 2)
  assert.match(gone.errors, /prune: no feat, graft or plugin meeting-proposal in apps\/org/)
  const joined = Object.fromEntries(Object.entries(JOINED).filter(([path]) => !path.startsWith('apps/org/grafts/document-motion/')))
  const among = pruned({ ...joined, ...left }, 'document-meeting-motion')
  assert.equal(among.errors, '')
  assert.equal(among.code, 0)
  assert.match(among.read('apps/org/app.toml'), /grafts = \[\n {2}"meeting-motion",\n {2}"document-meeting-motion",\n\]/)
})
