// The site's text check (apps/site/index.md, whose words): a commit since
// main that changes apps/site/src/content/ and carries an agent's
// `Assisted-by:` trailer is refused by name, its commit, the agent and its
// files; the operator's own commits to the text, which carry none, and
// anyone's elsewhere, pass. Every commit names the same author, as the
// repository's do. Each case is a repository of its own, its main the
// base.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { ASSISTED } from '../site-text-check.mjs'

const tool = new URL('../site-text-check.mjs', import.meta.url).pathname
const author = 'The Operator <operator@cella.coop>'
const agent = 'Claude:claude-opus-5-5'
// a commit's message: the operator's alone, or an agent's with its trailer
const said = (subject, by) => (by === 'agent' ? `${subject}\n\n${ASSISTED}: ${agent}` : subject)

/** A repository on main with one commit, and a change branched from it. */
function repo() {
  const root = mkdtempSync(join(tmpdir(), 'site-text-'))
  const git = (...args) => {
    const out = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' })
    assert.equal(out.status, 0, out.stderr)
    return out.stdout.trim()
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'The Operator')
  git('config', 'user.email', 'operator@cella.coop')
  const commit = (by, files, message) => {
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true })
      writeFileSync(join(root, path), body)
    }
    git('add', '-A')
    git('commit', '-q', '--author', author, '-m', message ?? said(`write ${Object.keys(files).join(', ')}`, by))
    return git('rev-parse', 'HEAD')
  }
  commit('operator', { 'apps/site/src/content/site.toml': 'title = "Cella"\n' })
  git('checkout', '-q', '-b', 'change')
  const check = () => spawnSync('node', [tool, root], { encoding: 'utf8' })
  return { root, git, commit, check }
}

test("an agent's commit to the text is refused, naming the commit, the agent and the files", () => {
  const { commit, check } = repo()
  commit('agent', { 'apps/site/src/components/Hero.astro': '<h1/>\n' })
  const sha = commit('agent', { 'apps/site/src/content/site.toml': 'title = "Celia"\n' })
  const out = check()
  assert.equal(out.status, 1)
  assert.match(out.stderr, new RegExp(`${sha.slice(0, 12)}, made with ${agent}`))
  assert.match(out.stderr, /apps\/site\/src\/content\/site\.toml/)
  assert.doesNotMatch(out.stderr, /Hero\.astro/)
  assert.match(out.stderr, /1 commit since main/)
})

test("the operator's own commit to the text, with no trailer, passes", () => {
  const { commit, check } = repo()
  commit('operator', { 'apps/site/src/content/sections/what.mdx': 'What it is.\n' })
  const out = check()
  assert.equal(out.status, 0, out.stderr)
  assert.match(out.stdout, /every commit since main that changes it is the operator's/)
})

test('a trailer is read where git reads one, not from a line in the body', () => {
  const { commit, check } = repo()
  // the words in the body, a paragraph before the last, are no trailer
  commit('operator', { 'apps/site/src/content/site.toml': 'x\n' }, `write the text\n\n${ASSISTED}: is a trailer agents add\n\nThe end.`)
  assert.equal(check().status, 0)
})

test("an agent's removal of a file of the text is refused", () => {
  const { git, check } = repo()
  git('rm', '-q', 'apps/site/src/content/site.toml')
  git('commit', '-q', '-m', said('remove the text', 'agent'))
  const out = check()
  assert.equal(out.status, 1)
  assert.match(out.stderr, /site\.toml/)
})

test("an agent's commits elsewhere, and the text's commits already on main, pass", () => {
  const { git, commit, check } = repo()
  commit('agent', { 'apps/site/src/drafts/site.toml': 'title = "Draft"\n', 'apps/site/src/content.config.ts': '//\n' })
  assert.equal(check().status, 0)
  // On main itself there is nothing since main.
  git('checkout', '-q', 'main')
  assert.equal(check().status, 0)
})

test("the forge's main is the base where the checkout has it", () => {
  const { git, commit, check } = repo()
  commit('agent', { 'apps/site/src/content/site.toml': 'y\n' })
  // The forge's main already holds the agent's commit: it is not this change's.
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  assert.equal(check().status, 0)
})

/** The operator's commit to the text on a branch of its own, `text`, off
 * main, and an agent's commit elsewhere on the change, for a merge to join. */
function diverged() {
  const r = repo()
  r.git('checkout', '-q', '-b', 'text', 'main')
  const theirs = r.commit('operator', { 'apps/site/src/content/site.toml': 'title = "Cella, the workspace"\n' })
  r.git('checkout', '-q', 'change')
  r.commit('agent', { 'apps/site/src/components/Hero.astro': '<h1/>\n' })
  return { ...r, theirs }
}

test("an agent's merge whose resolution changes the text is refused, by the merge", () => {
  const { root, git, check } = diverged()
  git('merge', '-q', '--no-ff', '--no-commit', 'text')
  writeFileSync(join(root, 'apps/site/src/content/site.toml'), 'title = "Celia"\n')
  git('add', '-A')
  git('commit', '-q', '-m', said('merge the text', 'agent'))
  const merge = git('rev-parse', 'HEAD')
  const out = check()
  assert.equal(out.status, 1)
  assert.match(out.stderr, new RegExp(`${merge.slice(0, 12)}, made with ${agent}`))
  assert.match(out.stderr, /apps\/site\/src\/content\/site\.toml/)
  assert.match(out.stderr, /1 commit since main/)
})

test("an agent's merge that only brings the operator's commits to the text in passes", () => {
  const { git, check } = diverged()
  git('merge', '-q', '--no-ff', '-m', said('merge the text', 'agent'), 'text')
  const out = check()
  assert.equal(out.status, 0, out.stderr)
  assert.match(out.stdout, /every commit since main that changes it is the operator's/)
})
