// The updated check (conventions.md, "Docs"): a commit since main that
// changes a feat's code while its index.md's `updated` is older than the
// commit's day is refused by the slice, its doc and the day to write; the
// same change with the day written passes, as does one to its tests or its
// docs alone, or one carrying `Behavior: unchanged`, while one carrying
// `Behaviour: none` is refused as any other. A graft, a plugin and a
// nested feat are slices as a feat is, and a change not yet committed is
// today's. Each case is a repository of its own, its main the base.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { TRAILER, UNCHANGED, sliceOf, updatedOf } from '../updated.mjs'

const tool = new URL('../updated.mjs', import.meta.url).pathname
const doc = (updated) => `+++\ntitle = "Expense"\nupdated = ${updated}\n+++\n\nAn expense.\n`
const F = 'apps/org/feats/expense'

/** A repository on main holding a feat whose doc says 2026-12-01, and a
 * change branched from it. */
function repo() {
  const root = mkdtempSync(join(tmpdir(), 'updated-'))
  const git = (...args) => {
    const out = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' })
    assert.equal(out.status, 0, out.stderr)
    return out.stdout.trim()
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'The Operator')
  git('config', 'user.email', 'operator@cella.coop')
  const write = (files) => {
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true })
      writeFileSync(join(root, path), body)
    }
  }
  // a commit of `files` on `day`, its message carrying `trailer` where given
  const commit = (day, files, trailer) => {
    write(files)
    git('add', '-A')
    const message = trailer ? `change\n\n${trailer}` : 'change'
    git('commit', '-q', '--date', `${day}T12:00:00+01:00`, '-m', message)
    return git('rev-parse', 'HEAD')
  }
  commit('2026-12-01', { [`${F}/index.md`]: doc('2026-12-01'), [`${F}/server/handlers/add.ts`]: 'export {}\n' })
  git('checkout', '-q', '-b', 'change')
  const check = () => spawnSync('node', [tool, root], { encoding: 'utf8' })
  return { root, write, commit, check }
}

test("a feat's code changed after its doc's updated is refused by the slice, its doc and the day", () => {
  const { commit, check } = repo()
  const sha = commit('2026-12-20', { [`${F}/server/handlers/add.ts`]: 'export const add = 1\n' })
  const out = check()
  assert.equal(out.status, 1)
  assert.match(out.stderr, new RegExp(`${F}: its code changed on 2026-12-20 \\(${sha.slice(0, 12)}\\)`))
  assert.match(out.stderr, new RegExp(`${F}/index\\.md says updated = 2026-12-01`))
  assert.match(out.stderr, /write updated = 2026-12-20/)
  assert.match(out.stderr, /1 slice changed since main/)
})

test('the same change with its doc brought to the day passes', () => {
  const { commit, check } = repo()
  commit('2026-12-20', { [`${F}/server/handlers/add.ts`]: 'export const add = 1\n', [`${F}/index.md`]: doc('2026-12-20') })
  const out = check()
  assert.equal(out.status, 0, out.stderr)
})

test('the latest day of a slice its change touches is the one to write', () => {
  const { commit, check } = repo()
  commit('2026-12-20', { [`${F}/server/handlers/add.ts`]: 'export const add = 1\n', [`${F}/index.md`]: doc('2026-12-20') })
  commit('2026-12-22', { [`${F}/client/api/add.ts`]: 'export {}\n' })
  const out = check()
  assert.equal(out.status, 1)
  assert.match(out.stderr, /write updated = 2026-12-22/)
})

test('a change to its tests or its docs alone passes', () => {
  const { commit, check } = repo()
  commit('2026-12-20', {
    [`${F}/_tests/add.test.ts`]: 'export {}\n',
    [`${F}/notes.md`]: 'A note.\n',
    'apps/org/core/shells/web/_e2e/add.test.ts': 'export {}\n',
  })
  const out = check()
  assert.equal(out.status, 0, out.stderr)
})

test(`a commit carrying \`${TRAILER}: ${UNCHANGED}\` is passed over, and one without it not`, () => {
  const { commit, check } = repo()
  commit('2026-12-20', { [`${F}/server/handlers/add.ts`]: '// a comment\nexport {}\n' }, `${TRAILER}: ${UNCHANGED}\nAssisted-by: Claude:claude-opus-5-5`)
  assert.equal(check().status, 0)
  commit('2026-12-21', { [`${F}/server/handlers/add.ts`]: 'export const add = 2\n' }, 'Assisted-by: Claude:claude-opus-5-5')
  const out = check()
  assert.equal(out.status, 1)
  assert.match(out.stderr, /write updated = 2026-12-21/)
})

test('a commit carrying `Behaviour: none` is refused as any other, naming the trailer to write', () => {
  const { commit, check } = repo()
  commit('2026-12-20', { [`${F}/server/handlers/add.ts`]: '// a comment\nexport {}\n' }, 'Behaviour: none\nAssisted-by: Claude:claude-opus-5-5')
  const out = check()
  assert.equal(out.status, 1)
  assert.match(out.stderr, /write updated = 2026-12-20/)
  assert.match(out.stderr, /the trailer `Behavior: unchanged`/)
})

test('a graft with no updated is refused, and a code change outside every slice passes', () => {
  const { commit, check } = repo()
  commit('2026-12-20', {
    'apps/org/grafts/expense-motion/index.md': '+++\ntitle = "Expense and motion"\n+++\n',
    'apps/org/grafts/expense-motion/package.json': '{}\n',
    'apps/org/core/libs/db/ts/index.ts': 'export {}\n',
    'tools/thing.mjs': 'export {}\n',
  })
  const out = check()
  assert.equal(out.status, 1)
  assert.match(out.stderr, /apps\/org\/grafts\/expense-motion\/index\.md says no updated/)
  assert.doesNotMatch(out.stderr, /libs|tools/)
})

test('a change not yet committed is judged as today’s', () => {
  const { write, check } = repo()
  write({ [`${F}/server/handlers/add.ts`]: 'export const add = 3\n' })
  const out = check()
  assert.equal(out.status, 1)
  assert.match(out.stderr, /not yet committed/)
})

test('on main itself nothing is judged', () => {
  const root = mkdtempSync(join(tmpdir(), 'updated-'))
  const git = (...args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' })
  git('init', '-q', '-b', 'main')
  git('-c', 'user.name=O', '-c', 'user.email=o@cella.coop', 'commit', '-q', '--allow-empty', '-m', 'start')
  assert.equal(spawnSync('node', [tool, root], { encoding: 'utf8' }).status, 0)
})

test('a slice is the deepest feat, graft or plugin folder; its docs, tests and the registry’s output are no code', () => {
  assert.equal(sliceOf(`${F}/server/handlers/add.ts`), F)
  assert.equal(sliceOf('apps/org/core/feats/circle/shared/models/commands.ts'), 'apps/org/core/feats/circle')
  assert.equal(sliceOf('apps/org/core/grafts/circle-person/package.json'), 'apps/org/core/grafts/circle-person')
  assert.equal(sliceOf('apps/org/plugins/timesheet-employment/ts/src/app/index.ts'), 'apps/org/plugins/timesheet-employment')
  assert.equal(sliceOf('apps/org/feats/project/feats/milestone/feat.toml'), 'apps/org/feats/project/feats/milestone')
  assert.equal(sliceOf(`${F}/index.md`), undefined)
  assert.equal(sliceOf(`${F}/_tests/add.test.ts`), undefined)
  assert.equal(sliceOf('apps/org/core/feats/circle/built.json'), undefined)
  assert.equal(sliceOf('apps/org/core/libs/db/ts/index.ts'), undefined)
  assert.equal(sliceOf('apps/docs/src/content/docs/feats/x.md'), undefined)
})

test("a doc's updated is read from its frontmatter alone", () => {
  assert.equal(updatedOf(doc('2026-12-24')), '2026-12-24')
  assert.equal(updatedOf('+++\ntitle = "X"\n+++\n\nupdated = 2026-12-24\n'), null)
  assert.equal(updatedOf('# No frontmatter\n'), null)
})
