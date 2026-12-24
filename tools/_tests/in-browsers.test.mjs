// What failed in a browser under `inBrowsers`, `_e2e/browser.ts`, begins
// with the browser's name, its browsers at once and one at a time, which
// the run reads to name each browser a scenario failed in (`cella test
// e2e`, `failed_in`), in the shape Node's TAP reporter writes it. No
// browser launches: each drive only answers.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// `browsers()` asks only that the path is set.
process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/nonexistent'
process.env.BROWSERS = 'chromium,firefox,webkit'
const { inBrowsers } = await import('../../apps/org/core/shells/web/_e2e/browser.ts')

// A drive failing in the browsers `bad` names, by `thrown`.
const failing = (bad, thrown = () => new Error('timed out')) => async (name) => {
  if (bad.includes(name)) throw thrown()
}

// `run` with the browsers one at a time, as a `// browsers: one at a time`
// line has the run set.
async function apart(run) {
  process.env.CELLA_BROWSERS_APART = '1'
  try {
    await run()
  } finally {
    delete process.env.CELLA_BROWSERS_APART
  }
}

test('one at a time, the browser that failed begins its message', () =>
  apart(() => assert.rejects(inBrowsers(failing(['firefox'])), { message: 'firefox: timed out' })))

test('one at a time, a failure that is no Error is named too', () =>
  apart(() => assert.rejects(inBrowsers(failing(['chromium'], () => 'gone')), { message: 'chromium: gone' })))

test('at once, the one browser that failed begins its message', async () => {
  await assert.rejects(inBrowsers(failing(['webkit'])), { message: 'webkit: timed out' })
})

test('at once, each browser that failed begins a line', async () => {
  await assert.rejects(inBrowsers(failing(['chromium', 'webkit'])), {
    name: 'AggregateError',
    message: 'chromium: timed out\nwebkit: timed out',
  })
})

test('every browser passing passes', async () => {
  await inBrowsers(failing([]))
  await apart(() => inBrowsers(failing([])))
})

// What the run reads: a scenario driving `inBrowsers`, failing in the
// browsers `bad` names, run by Node with TAP's reporter as a run without
// `--verbose` runs it, with `env` beside.
function reported(bad, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'in-browsers-'))
  const file = join(dir, 'drive.test.mjs')
  const browser = new URL('../../apps/org/core/shells/web/_e2e/browser.ts', import.meta.url).href
  writeFileSync(
    file,
    `import { test } from 'node:test'
import { inBrowsers } from ${JSON.stringify(browser)}
test('drives', () => inBrowsers(async (name) => {
  if (${JSON.stringify(bad)}.includes(name)) throw new Error('timed out')
}))
`,
  )
  try {
    // A test file's own runner sets it, and would have the inner run
    // report to it rather than write TAP.
    const inner = { ...process.env, ...env }
    delete inner.NODE_TEST_CONTEXT
    const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], { env: inner, encoding: 'utf8' })
    assert.equal(run.status, 1, run.stderr)
    return run.stdout
  } finally {
    rmSync(dir, { recursive: true })
  }
}

// `failed_in` in `cella test e2e` reads these shapes: one browser's failure
// quoted on TAP's `error:` line, several each on a line of its block.
test('under TAP, one browser failing at once is quoted on its error line', () => {
  assert.match(reported(['firefox']), /^ *error: 'firefox: timed out'$/m)
})

test('under TAP, one browser failing one at a time is quoted on its error line', () => {
  assert.match(reported(['webkit'], { CELLA_BROWSERS_APART: '1' }), /^ *error: 'webkit: timed out'$/m)
})

test('under TAP, browsers failing at once each begin a line of its error', () => {
  assert.match(reported(['chromium', 'webkit']), /^ *error: \|-\n *chromium: timed out\n *webkit: timed out$/m)
})
