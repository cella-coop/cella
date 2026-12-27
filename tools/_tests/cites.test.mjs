// The cites check (tools/cites.mjs): a heading a tool cites that its doc
// lacks, a doc no file holds and a heading only a code fence holds are
// refused by file and line; a heading in another case or with its inline
// code, a path from the root, a path under _corpus/doc/, a bare name of the root and a cite wrapped
// over a comment's two lines pass; a tool in a folder of tools/ is read,
// and a test is not. A doc's link to a file or a heading the repository
// lacks, or out of it, is refused by file and line; a heading, its repeat, a
// folder, another origin and a link in code pass, and the site's text, the
// guide's pages and the dated Records are not read. Each case is a checkout
// of its own.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { anchors, headings } from '../cites.mjs'

const tool = new URL('../cites.mjs', import.meta.url).pathname

const DOCS = {
  '_corpus/doc/architecture.md': '# Architecture\n\n## Permission propagation\n\n### `Link` tables\n\n```md\n## Fenced\n```\n',
  '_corpus/doc/architecture/sql.md': '# SQL\n\n## Money\n',
  'AGENTS.md': '# Agents\n\n### Beyond the axioms\n',
  'apps/org/core/libs/body/index.md': '## The model\n',
}

/** The check over a checkout holding the docs and `tools`, each a tool's
 * name and its text. */
function run(tools) {
  const root = mkdtempSync(join(tmpdir(), 'cites-'))
  for (const [path, body] of Object.entries({ ...DOCS, ...Object.fromEntries(Object.entries(tools).map(([n, b]) => [`tools/${n}`, b])) })) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), body)
  }
  return spawnSync('node', [tool, root], { encoding: 'utf8' })
}

test('a heading the doc lacks is refused by its file and line, naming the doc', () => {
  const out = run({ 'x.mjs': `// one\nfail(\`refused (architecture.md, "Permissions")\`)\n` })
  assert.equal(out.status, 1)
  assert.match(out.stderr, /tools\/x\.mjs:2: cites architecture\.md, "Permissions", a heading _corpus\/doc\/architecture\.md lacks/)
})

test('a doc no file holds is refused, saying to name it by its path', () => {
  const out = run({ 'x.mjs': '// (index.md, "The model")\n' })
  assert.equal(out.status, 1)
  assert.match(out.stderr, /tools\/x\.mjs:1: cites index\.md, "The model", a doc no file holds.*path from the root/)
})

test('a heading only a code fence holds is refused', () => {
  const out = run({ 'x.mjs': '// (architecture.md, "Fenced")\n' })
  assert.equal(out.status, 1)
  assert.match(out.stderr, /tools\/x\.mjs:1: cites architecture\.md, "Fenced"/)
})

test('a wrapped cite is read over its comment lines, and refused at its first', () => {
  const out = run({ 'x.mjs': '// one\n// the rule (architecture.md,\n// "Threads") says\n' })
  assert.equal(out.status, 1)
  assert.match(out.stderr, /tools\/x\.mjs:2: cites architecture\.md, "Threads"/)
})

test('a heading in another case, with its inline code, by path, under _corpus/doc/, of the root or wrapped passes', () => {
  const out = run({
    'x.mjs': [
      '// (architecture.md, "permission propagation")',
      'say(`a link (architecture.md, "Link tables")`)',
      '// (apps/org/core/libs/body/index.md, "The model")',
      '// (architecture/sql.md, "Money")',
      '// (AGENTS.md, "Beyond the axioms"; architecture.md,',
      '// "Permission propagation")',
      '',
    ].join('\n'),
  })
  assert.equal(out.status, 0, out.stderr)
  assert.match(out.stdout, /every heading the tools cite and every link the docs make resolves/)
})

test('a heading is read case aside, its marks dropped, never inside a fence', () => {
  assert.deepEqual([...headings('# A `b` *c*\n```\n# Not\n```\n## D ##\n')], ['a b c', 'd'])
})

test('a tool in a folder of tools/ is read, and a tool\'s test is not', () => {
  const out = run({ 'feat-check/x.mjs': 'fail(`refused (architecture.md, "Permissions")`)\n', '_tests/x.test.mjs': '// (architecture.md, "Permissions")\n' })
  assert.equal(out.status, 1)
  assert.match(out.stderr, /tools\/feat-check\/x\.mjs:1: cites architecture\.md, "Permissions"/)
  assert.doesNotMatch(out.stderr, /_tests/)
})

/** The check over a checkout holding `docs`, each a markdown file's path
 * and its text, and no tool. */
function linking(docs) {
  const root = mkdtempSync(join(tmpdir(), 'links-'))
  mkdirSync(join(root, 'tools'))
  for (const [path, body] of Object.entries(docs)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), body)
  }
  return spawnSync('node', [tool, root], { encoding: 'utf8' })
}

const PAGE = '# Page\n\n## Money\n\n## Money\n\n## `Link` tables, laid out\n'

test('a link to a file the repository lacks is refused by its file and line', () => {
  const out = linking({ 'AGENTS.md': '# Agents\n\nRead [it](_corpus/doc/gone.md).\n' })
  assert.equal(out.status, 1)
  assert.match(out.stderr, /AGENTS\.md:3: links _corpus\/doc\/gone\.md, which no file of the repository holds/)
  assert.match(out.stderr, /1 link of the docs resolving to nothing/)
})

test('a link to a heading its doc lacks is refused, naming the doc', () => {
  const out = linking({
    '_corpus/doc/page.md': PAGE,
    '.agents/skills/x/SKILL.md': '# X\n\nSee [money](../../../_corpus/doc/page.md#permissions).\n',
  })
  assert.equal(out.status, 1)
  assert.match(out.stderr, /\.agents\/skills\/x\/SKILL\.md:3: links \.\.\/\.\.\/\.\.\/_corpus\/doc\/page\.md#permissions, a heading _corpus\/doc\/page\.md lacks/)
})

test('a link out of the repository is refused', () => {
  const out = linking({ 'AGENTS.md': '[up](../elsewhere/AGENTS.md)\n' })
  assert.equal(out.status, 1)
  assert.match(out.stderr, /AGENTS\.md:1: links \.\.\/elsewhere\/AGENTS\.md, which no file/)
})

test('a heading, its repeat, its own page\'s, a folder, another origin and a link in code pass', () => {
  const out = linking({
    '_corpus/doc/page.md': PAGE + '\n[up](#money-1) and [it](#link-tables-laid-out)\n',
    'apps/org/index.md': '# Org\n',
    'AGENTS.md': [
      '# Agents',
      '',
      '[a](_corpus/doc/page.md#money) [b](_corpus/doc/page.md#money-1 "title") [c](_corpus/doc/page.md#link-tables-laid-out)',
      '[d](apps/org/) [e](apps/org) [f](https://cella.coop/x) [g](mailto:hello@cella.coop)',
      '`[h](gone.md)` and',
      '```md',
      '[i](gone.md)',
      '```',
      '',
    ].join('\n'),
  })
  assert.equal(out.status, 0, out.stderr)
  assert.match(out.stdout, /every link the docs make resolves/)
})

test('the site\'s text, the guide\'s pages and the dated Records are not read', () => {
  const out = linking({
    'apps/site/src/content/pages/x.md': '[a](gone.md)\n',
    'apps/docs/src/content/docs/x.md': '[a](/work/gone/)\n',
    '_corpus/update/26-12-01-x.md': '[a](gone.md)\n',
    '_corpus/doc/26-12-07-x.md': '[a](gone.md)\n',
  })
  assert.equal(out.status, 0, out.stderr)
})

test('a heading\'s address drops its marks and punctuation and numbers its repeats', () => {
  assert.deepEqual([...anchors('# A `b`, *c*!\n## D ##\n## D\n```\n# Not\n```\n## [E](x.md) f\n')], ['a-b-c', 'd', 'd-1', 'e-f'])
})
