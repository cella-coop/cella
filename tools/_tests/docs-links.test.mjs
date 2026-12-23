// The docs shell's link check (apps/docs/index.md, Running it): a build
// whose internal links each reach a page or a file passes; a page linking
// a page that does not exist fails, named by its source and the link; a
// link to another origin, a fragment of the page and a heading of a page
// that exists pass.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { address, broken, reason, source, target } from '../docs-links.mjs'

const tool = new URL('../docs-links.mjs', import.meta.url).pathname

/** A docs shell and its build, each file of `files` written under the
 * temporary directory by its path, handed to `run`. */
function built(files, run) {
  const dir = mkdtempSync(join(tmpdir(), 'docs-links-'))
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true })
      writeFileSync(join(dir, path), text)
    }
    return run(join(dir, 'docs'), join(dir, 'docs/dist'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const page = (...hrefs) => `<html><body>${hrefs.map((h) => `<a href="${h}">x</a>`).join('')}</body></html>`

const whole = {
  'docs/src/content/docs/index.mdx': '',
  'docs/src/content/docs/books/index.md': '',
  'docs/dist/index.html': page('/', '/books/', 'books', '#_top', 'https://cella.coop/', 'mailto:hello@cella.coop', '/favicon.svg'),
  'docs/dist/books/index.html': page('../', '/books/#ledger', '/?q=1', '/_astro/x.css'),
  'docs/dist/_astro/x.css': '',
  'docs/dist/favicon.svg': '',
  'docs/dist/404.html': page('/'),
}

test('a page is served at its address and made from its source', () => {
  assert.equal(address('index.html'), '/')
  assert.equal(address('books/index.html'), '/books/')
  assert.equal(address('404.html'), '/404.html')
  assert.equal(target('/books/', '../work/'), '/work/')
  assert.equal(target('/books/', 'https://cella.coop/'), null)
  assert.equal(target('/books/', '#top'), null)
  built(whole, (docs) => {
    assert.equal(source(docs, 'index.html'), 'apps/docs/src/content/docs/index.mdx')
    assert.equal(source(docs, 'books/index.html'), 'apps/docs/src/content/docs/books/index.md')
    assert.equal(source(docs, '404.html'), 'the built 404.html')
  })
})

test('a build whose every internal link reaches a page or a file passes', () => {
  built(whole, (_, dist) => assert.deepEqual(broken(dist), []))
})

test('a page linking a page that does not exist fails, naming its source and the link', () => {
  const files = { ...whole, 'docs/dist/books/index.html': page('/', '/deciding/', '../work/#pay', '/deciding/') }
  built(files, (docs, dist) => {
    const out = broken(dist)
    assert.deepEqual(out, [
      { page: 'books/index.html', href: '/deciding/' },
      { page: 'books/index.html', href: '../work/#pay' },
    ])
    assert.match(reason(docs, out[0]), /^apps\/docs\/src\/content\/docs\/books\/index\.md: links \/deciding\/, which no page/)
    const run = spawnSync(process.execPath, [tool, docs, dist], { encoding: 'utf8' })
    assert.equal(run.status, 1)
    assert.match(run.stderr, /books\/index\.md: links \/deciding\//)
    assert.match(run.stderr, /books\/index\.md: links \.\.\/work\/#pay/)
    assert.match(run.stderr, /2 links reach no page/)
  })
})
