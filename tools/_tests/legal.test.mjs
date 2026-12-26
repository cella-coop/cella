// A legal mandate is the law's, and stands once written: each row a
// form's pack enacts (`policy.enact`) is fingerprinted field by field in
// apps/org/legal.json. The check refuses a row changed, a row gone, one
// not yet recorded, one enacted twice and a call whose arguments are no
// literals; recording keeps every old row beside the new, and refuses
// what changed or went. A change in the law is a new row superseding the
// old from its day, which passes once recorded.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { check, enacted } from '../legal.mjs'

const tool = new URL('../legal.mjs', import.meta.url).pathname

const PACK = 'apps/org/core/feats/policy/server/drivers/pg/002-scop-sarl-fr.sql'

const KEEP = "SELECT policy.enact('scop-sarl-fr', 'keep-profile', 'person', 'keep-profile', 'holder', 'to keep their own profile', 'GDPR art. 16');"

// A throwaway tree holding one pack's migration.
function tree(sql = KEEP) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-legal-'))
  const write = (path, text) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
  }
  write(PACK, `${sql}\n`)
  return { repo, write }
}

const run = (repo, ...args) => spawnSync(process.execPath, [tool, ...args, repo], { encoding: 'utf8' })

test('a pack\'s rows are read by their arguments, positional, named or cast, and a call the check cannot see is refused', () => {
  const { rows, problems } = enacted(
    `${KEEP}\nSELECT policy.enact('scop-sarl-fr', 'keep-profile-2027', 'person', 'keep-profile', 'holder', 'to keep their own profile', 'GDPR art. 16', "from" => '2027-03-01'::date, supersedes => 'scop-sarl-fr:keep-profile');`,
    PACK,
  )
  assert.deepEqual(problems, [])
  assert.deepEqual(rows.map(({ row }) => [row.key, row.power, row.scope, row.from, row.supersedes]), [
    ['keep-profile', 'keep-profile', 'holder', null, null],
    ['keep-profile-2027', 'keep-profile', 'holder', '2027-03-01', 'scop-sarl-fr:keep-profile'],
  ])
  const hidden = enacted("SELECT policy.enact('scop-sarl-fr', 'keep-profile', 'person', lower('KEEP-PROFILE'), 'holder', 'to keep', 'GDPR art. 16');", PACK)
  assert.match(hidden.problems[0], /calls policy.enact with an argument that is no literal/)
  assert.deepEqual(enacted('-- SELECT policy.enact(\'x\')\nSELECT 1;', PACK).rows, [], 'a comment enacts nothing')
})

test('a row not yet recorded is refused, and recorded by the tool, which keeps it', () => {
  const { repo } = tree()
  assert.match(check(repo).errors.join('\n'), /scop-sarl-fr:keep-profile: a legal mandate not yet fingerprinted; `cella public` records it/)
  const out = run(repo)
  assert.equal(out.status, 0, out.stderr)
  assert.match(out.stdout, /1 legal mandates fingerprinted, 1 recorded/)
  const recorded = JSON.parse(readFileSync(join(repo, 'apps/org/legal.json'), 'utf8'))
  assert.equal(recorded['scop-sarl-fr:keep-profile'].source, 'GDPR art. 16')
  assert.deepEqual(check(repo).errors, [])
})

test('a row changed in place is refused, by the field it changed, and recording refuses it too', () => {
  const { repo, write } = tree()
  run(repo)
  write(PACK, `${KEEP.replace('GDPR art. 16', 'GDPR art. 17')}\n`)
  const [error] = check(repo).errors
  assert.match(error, /scop-sarl-fr:keep-profile changed its source: a change in the law is a new row superseding it from the day it applies, never an edit/)
  const out = run(repo)
  assert.equal(out.status, 1)
  assert.match(out.stderr, /changed its source/)
})

test('a row gone is refused: a repeal is a new row granting nothing', () => {
  const { repo, write } = tree()
  run(repo)
  write(PACK, 'SELECT 1;\n')
  assert.match(check(repo).errors.join('\n'), /scop-sarl-fr:keep-profile is recorded and no longer enacted: a law repealed is a new row superseding it that grants nothing/)
  write(PACK, `${KEEP}\nSELECT policy.enact('scop-sarl-fr', 'keep-profile-repealed', 'person', NULL, 'holder', 'nothing, the law repealed', 'GDPR art. 16', '2027-03-01', NULL, 'scop-sarl-fr:keep-profile');\n`)
  assert.match(check(repo).errors.join('\n'), /scop-sarl-fr:keep-profile-repealed: a legal mandate not yet fingerprinted/)
  run(repo)
  assert.deepEqual(check(repo).errors, [], 'the superseding row stands beside the old once recorded')
})

test('a row enacted twice is refused', () => {
  const { repo } = tree(`${KEEP}\n${KEEP}`)
  assert.match(check(repo).errors.join('\n'), /enacts scop-sarl-fr:keep-profile, which .* enacts already/)
})
