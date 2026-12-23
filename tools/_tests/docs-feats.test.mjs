// The guide's feats check (apps/docs/index.md, Running it): a guide whose
// every feat has a page naming it and a row linking that page passes; a
// feat with no page, a page no row links and a page naming a feat that
// does not exist each fail, named by the feat or the page and saying what
// fixes it; core's feats may be named and need no page.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { address, named, refusals, rows } from '../docs-feats.mjs'

const tool = new URL('../docs-feats.mjs', import.meta.url).pathname
const C = 'apps/docs/src/content/docs'

/** A checkout holding each file of `files` by its path, handed to `run`. */
function checkout(files, run) {
  const dir = mkdtempSync(join(tmpdir(), 'docs-feats-'))
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true })
      writeFileSync(join(dir, path), text)
    }
    return run(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const page = (feats) => `---\ntitle: A page\nfeats: [${feats.join(', ')}]\n---\n\nText.\n`

const whole = {
  'apps/org/feats/expense/feat.toml': 'name = "expense"\n',
  'apps/org/feats/motion/feat.toml': 'name = "motion"\n',
  'apps/org/feats/notes/index.md': 'no feat.toml, so no feat\n',
  'apps/org/core/feats/circle/package.json': '{}\n',
  [`${C}/index.mdx`]: '---\ntitle: Cella\n---\n',
  [`${C}/books/expenses.md`]: page(['expense']),
  [`${C}/deciding/motions.md`]: '---\ntitle: Motions\nfeats:\n  - motion\n---\n',
  [`${C}/starting/circles.md`]: page(['circle']),
  [`${C}/features/index.md`]:
    '---\ntitle: Features\n---\n\n| Feature | For |\n|---|---|\n| [Expenses](/books/expenses/) | claims |\n| [Motions](/deciding/motions) | deciding |\n',
}

test('a page names its feats inline or as a block list', () => {
  assert.deepEqual(named(page(['a', 'b'])), ['a', 'b'])
  assert.deepEqual(named('---\ntitle: x\nfeats:\n  - a\n  - "b"\nsidebar:\n  order: 1\n---\n'), ['a', 'b'])
  assert.deepEqual(named('---\ntitle: x\n---\nfeats: [a]\n'), [])
  assert.deepEqual(named('no frontmatter'), [])
})

test('a page is served at its address, a section index at its section', () => {
  assert.equal(address(`${C}/books/expenses.md`), '/books/expenses/')
  assert.equal(address(`${C}/books/index.md`), '/books/')
  assert.equal(address(`${C}/index.mdx`), '/')
})

test('the table rows are the links of its table lines alone', () => {
  const got = rows('[Out](/books/x/)\n\n| [In](/books/y) | [Too](/work/z/#h) |\n')
  assert.deepEqual([...got].sort(), ['/books/y/', '/work/z/'])
})

test('a guide whose every feat has its page and its row passes', () => {
  checkout(whole, (root) => {
    assert.deepEqual(refusals(root), [])
    const run = spawnSync('node', [tool, root], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    assert.match(run.stdout, /each of 2 feats has its page and its row/)
  })
})

test('a feat no page names fails, saying where to write it', () => {
  const files = { ...whole }
  delete files[`${C}/books/expenses.md`]
  checkout(files, (root) => {
    const out = refusals(root)
    assert.equal(out.length, 1)
    assert.match(out[0], /^apps\/org\/feats\/expense: no page of the guide names it/)
    assert.match(out[0], /feats: \[expense\]/)
    const run = spawnSync('node', [tool, root], { encoding: 'utf8' })
    assert.equal(run.status, 1)
  })
})

test('a page no row of the features table links fails', () => {
  const files = { ...whole, [`${C}/features/index.md`]: '| [Expenses](/books/expenses/) | claims |\n' }
  checkout(files, (root) => {
    assert.deepEqual(refusals(root), [
      `${C}/features/index.md: no row links motion's page; add a row linking /deciding/motions/, saying what it is for and whether it is builtin`,
    ])
  })
})

test('a page naming a feat that does not exist fails, naming the page', () => {
  const files = { ...whole, [`${C}/books/old.md`]: page(['ledger']) }
  checkout(files, (root) => {
    const out = refusals(root)
    assert.equal(out.length, 1)
    assert.match(out[0], /books\/old\.md: names ledger in its feats, which is no feat/)
  })
})
