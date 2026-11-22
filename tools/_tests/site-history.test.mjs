// A post's dates from git (apps/site/index.md, the text): published at the
// first commit whose frontmatter does not say `draft`, across a rename,
// updated at the newest that changes it, both by author date; a root
// commit dates nothing, a post no commit holds has no dates, and a shallow
// clone is refused. Each case is a repository of its own.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { dates, published } from '../../apps/site/src/lib/history.ts'

const post = (draft) => `+++\ntitle = "A"\ndescription = "B"\n${draft ? 'draft = true\n' : ''}+++\n\nWords.\n`

/** A repository whose commits are authored on the days given and committed
 * on another, as a cherry-pick leaves them. */
function repo() {
  const root = mkdtempSync(join(tmpdir(), 'site-history-'))
  const git = (...args) => {
    const out = spawnSync('git', ['-C', root, ...args], {
      encoding: 'utf8',
      env: { ...process.env, GIT_COMMITTER_DATE: '2026-12-31T12:00:00Z' },
    })
    assert.equal(out.status, 0, out.stderr)
    return out.stdout.trim()
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'operator')
  git('config', 'user.email', 'operator@cella.coop')
  const commit = (at, files = {}) => {
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true })
      writeFileSync(join(root, path), body)
    }
    git('add', '-A')
    git('commit', '-q', '--allow-empty', '--date', at, '-m', `on ${at}`)
  }
  return { root, git, commit }
}

test('a post is published at its first commit without draft and updated at its newest, across a rename, by author date', () => {
  const { root, git, commit } = repo()
  commit('2026-01-01T09:00:00Z')
  commit('2026-02-01T09:00:00Z', { 'blog/a.mdx': post(true) })
  commit('2026-02-03T09:00:00Z', { 'blog/a.mdx': post(true) + 'More.\n' })
  commit('2026-02-05T09:00:00Z', { 'blog/a.mdx': post(false) })
  git('mv', 'blog/a.mdx', 'blog/b.mdx')
  commit('2026-02-07T09:00:00Z')
  commit('2026-02-10T09:00:00Z', { 'blog/b.mdx': post(false) + 'Later.\n' })
  assert.deepEqual(dates('blog/b.mdx', root), { published: new Date('2026-02-05T09:00:00Z'), updated: new Date('2026-02-10T09:00:00Z') })
})

test('a post git never saw published, or never saw at all, has no published date', () => {
  const { root, commit } = repo()
  commit('2026-01-01T09:00:00Z')
  commit('2026-02-01T09:00:00Z', { 'blog/a.mdx': post(true) })
  assert.deepEqual(dates('blog/a.mdx', root), { published: undefined, updated: new Date('2026-02-01T09:00:00Z') })
  writeFileSync(join(root, 'blog/c.mdx'), post(false))
  assert.deepEqual(dates('blog/c.mdx', root), { published: undefined, updated: undefined })
})

test('a root commit dates nothing, as a restart from one holds every file at once', () => {
  const { root, commit } = repo()
  commit('2026-03-01T09:00:00Z', { 'blog/a.mdx': post(false) })
  assert.deepEqual(dates('blog/a.mdx', root), { published: undefined, updated: undefined })
  commit('2026-03-04T09:00:00Z', { 'blog/a.mdx': post(false) + 'More.\n' })
  assert.deepEqual(dates('blog/a.mdx', root), { published: undefined, updated: undefined }, 'cached once a build')
})

test('a shallow clone is refused, never dated from the history it lacks', () => {
  const { root, commit } = repo()
  commit('2026-01-01T09:00:00Z')
  commit('2026-02-01T09:00:00Z', { 'blog/a.mdx': post(false) })
  commit('2026-02-02T09:00:00Z', { 'blog/a.mdx': post(false) + 'More.\n' })
  const shallow = mkdtempSync(join(tmpdir(), 'site-history-shallow-'))
  const out = spawnSync('git', ['clone', '-q', '--depth', '1', `file://${root}`, shallow], { encoding: 'utf8' })
  assert.equal(out.status, 0, out.stderr)
  assert.throws(() => dates('blog/a.mdx', shallow), /shallow clone/)
})

test('a draft is a frontmatter that says so, as a boolean or a string, or one that does not parse', () => {
  assert.equal(published(post(false)), true)
  assert.equal(published(post(true)), false)
  assert.equal(published('+++\ntitle = "A"\ndraft = "true"\n+++\n'), false)
  assert.equal(published('+++\ntitle = "A\n+++\n'), false)
  assert.equal(published('No frontmatter.\n'), false)
})
