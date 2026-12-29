// The cites check (tools/cites.mjs): a heading a tool cites that its doc
// lacks, a doc no file holds and a heading only a code fence holds are
// refused by file and line; a heading in another case or with its inline
// code, a path from the root, a path under _corpus/doc/, a bare name of the root and a cite wrapped
// over a comment's two lines pass; a tool in a folder of tools/ is read,
// and a test is not. Each case is a checkout of its own.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { headings } from '../cites.mjs'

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
  assert.match(out.stdout, /every heading the tools cite resolves/)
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
