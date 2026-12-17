// calls.mjs: a listed slice's calls take and return arrays, each command
// declaring atomic on its label (architecture.md, "Plural calls").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fn, grafted, plural, replaced, unatomic, unplural, written } from '../calls.mjs'

const file = 'apps/org/feats/invoice/shared/models/actions.ts'

test('a command is called by its verb, and by its verb and entity where the entity is another', () => {
  assert.equal(fn('expense:expense:capture'), 'capture')
  assert.equal(fn('expense:body:save'), 'saveBody')
  assert.equal(fn('account:body:save-period'), 'saveBodyPeriod', 'a hyphenated verb\'s later words follow the entity')
  assert.equal(fn('circle:circle:hide-item'), 'hideItem')
  assert.equal(fn('report:body:save-body'), 'saveBody', 'a later word repeating the entity is named once')
})

test('a label declaring atomic true, false or caller passes, and one naming none or another value is refused', () => {
  assert.deepEqual(unatomic([{ op: 'invoice:invoice:issue', atomic: true, file }, { op: 'invoice:invoice:send', atomic: false, file }, { op: 'invoice:invoice:void', atomic: 'caller', file }]), [])
  const [none, other] = unatomic([{ op: 'invoice:invoice:issue', file }, { op: 'invoice:invoice:send', atomic: 'yes', file }])
  assert.match(none, /invoice:invoice:issue declares no atomic: a listed slice's command declares atomic true, false or 'caller'/)
  assert.match(other, /invoice:invoice:send declares atomic "yes"/)
})

// An api module of its own, its call's result written out, read by the
// compiler as a slice's is.
const api = (body) => {
  const dir = mkdtempSync(join(tmpdir(), 'calls-'))
  const path = join(dir, 'index.ts')
  writeFileSync(path, `interface Called<T> { applied: T[]; refused: { item: number; reason: string; fix: string | null }[]; entry: number | null }
interface Settled<T> { state: 'settled'; entry: number; value: T }
interface Deps { actor: string }
${body}
`)
  return { dir, path }
}

test('a slice whose calls take and answer lists passes', () => {
  const { dir, path } = api(`export const issue = async (items: readonly { id: string }[], deps: Deps): Promise<Called<string>> => ({ applied: [], refused: [], entry: null })
export async function saveBody(items: { id: string }[], deps: Deps, o: { atomic?: boolean } = {}): Promise<Called<string>> { return { applied: [], refused: [], entry: null } }`)
  try {
    assert.deepEqual(unplural(dir, path, ['invoice:invoice:issue', 'invoice:body:save']), [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a command taking one item, one answering a write\'s outcome, and one its api lacks, are each refused', () => {
  const { dir, path } = api(`export const issue = async (item: { id: string }, deps: Deps): Promise<Called<string>> => ({ applied: [], refused: [], entry: null })
export const send = async (items: { id: string }[], deps: Deps): Promise<Settled<string>> => ({ state: 'settled', entry: 1, value: '' })`)
  try {
    const [one, outcome, lacking] = unplural(dir, path, ['invoice:invoice:issue', 'invoice:invoice:send', 'invoice:invoice:void'], 'invoice/api')
    assert.match(one, /^invoice\/api: issue, invoice:invoice:issue's, takes \{ id: string; \} first, not a list of items/)
    assert.match(outcome, /^invoice\/api: send, invoice:invoice:send's, answers Settled<string>, not a call's result/)
    assert.match(lacking, /^invoice\/api: invoice:invoice:void has no function void in its api/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a command its own handlers never name, that a graft\'s handlers write, is the graft\'s; one no graft writes stays the slice\'s', () => {
  const app = mkdtempSync(join(tmpdir(), 'calls-'))
  const put = (path, text) => {
    mkdirSync(join(app, path, '..'), { recursive: true })
    writeFileSync(join(app, path), text)
  }
  try {
    put('feats/account/server/handlers/close.ts', "const op = 'account:period:close'\n")
    put('feats/account/_tests/draw.test.ts', "'account:account:draw'\n")
    put('grafts/account-transaction/server/handlers/draw.ts', "const op = 'account:account:draw'\n")
    put('grafts/account-transaction/server/api/index.ts', "action('account:account:pay')\n")
    const ops = ['account:period:close', 'account:account:draw', 'account:account:pay', 'account:account:lost']
    assert.deepEqual(grafted(join(app, 'feats/account/server/handlers'), join(app, 'grafts'), ops), ['account:account:draw'])
  } finally {
    rmSync(app, { recursive: true, force: true })
  }
})

test('a graft answers for a feat\'s command it serves in the feat\'s place and writes; one it only reacts to or calls stays the feat\'s', () => {
  const app = mkdtempSync(join(tmpdir(), 'calls-'))
  const put = (path, text) => {
    mkdirSync(join(app, path, '..'), { recursive: true })
    writeFileSync(join(app, path), text)
  }
  try {
    const root = join(app, 'grafts/bill-transaction')
    put('grafts/bill-transaction/server/handlers/post.ts', "call(deps, 'bill:bill:approve')\ncall(deps, 'bill:bill:pay')\nconst lost = 'bill:bill:record'\n")
    put('grafts/bill-transaction/server/api/index.ts', "plural('bill:bill:approve', read, approve)\naction('bill:bill:pay', read, pay)\non: { 'bill:bill:record': x }\n")
    put('grafts/bill-transaction/_tests/post.test.ts', "plural('bill:bill:void', read, x)\n")
    const ops = ['bill:bill:record', 'bill:bill:approve', 'bill:bill:pay', 'bill:bill:void']
    assert.deepEqual(replaced(root, ops), ['bill:bill:approve', 'bill:bill:pay'])
  } finally {
    rmSync(app, { recursive: true, force: true })
  }
})

test('a graft answers for a feat\'s command its handlers write that the feat\'s own never name, a reaction\'s among them; one the feat writes stays the feat\'s', () => {
  const app = mkdtempSync(join(tmpdir(), 'calls-'))
  const put = (path, text) => {
    mkdirSync(join(app, path, '..'), { recursive: true })
    writeFileSync(join(app, path), text)
  }
  try {
    const root = join(app, 'grafts/account-membership-transaction')
    const owner = join(app, 'feats/account')
    put('feats/account/server/handlers/freeze.ts', "write(deps, { op: 'account:account:freeze' })\n")
    put('grafts/account-membership-transaction/server/handlers/subscribe.ts', "const op = 'account:capital:subscribe'\nexport const subscribed = () => call(deps, op)\n")
    put('grafts/account-membership-transaction/server/handlers/freeze.ts', "if (e.op === 'account:account:freeze') {}\n")
    const ops = ['account:account:freeze', 'account:capital:subscribe', 'account:capital:repay']
    assert.deepEqual(written(root, owner, ops), ['account:capital:subscribe'])
  } finally {
    rmSync(app, { recursive: true, force: true })
  }
})

test('a listed slice declaring no command, which holds no actions.ts, passes', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'calls-'))
  const dir = 'apps/org/grafts/account-motion'
  try {
    mkdirSync(join(repo, dir, 'shared/models'), { recursive: true })
    mkdirSync(join(repo, dir, 'server/api'), { recursive: true })
    writeFileSync(join(repo, dir, 'package.json'), JSON.stringify({ exports: { './api': './server/api/index.ts' } }))
    writeFileSync(join(repo, dir, 'server/api/index.ts'), 'export const reads = async (ids: readonly string[]) => ids.map(() => [])\n')
    assert.deepEqual(await plural(repo, [dir]), [])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a listed slice exporting no ./api passes where it declares no command, and is refused where it declares one', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'calls-'))
  const bare = 'apps/org/grafts/account-returns'
  const lacking = 'apps/org/feats/invoice'
  try {
    mkdirSync(join(repo, bare), { recursive: true })
    writeFileSync(join(repo, bare, 'package.json'), JSON.stringify({ exports: { './models': './shared/models/index.ts' } }))
    mkdirSync(join(repo, lacking, 'shared/models'), { recursive: true })
    writeFileSync(join(repo, lacking, 'package.json'), JSON.stringify({ exports: { './models': './shared/models/index.ts' } }))
    writeFileSync(join(repo, lacking, 'shared/models/actions.ts'), "export const actions = { 'invoice:invoice:issue': { atomic: true } }\n")
    assert.deepEqual(await plural(repo, [bare]), [])
    const [refused] = await plural(repo, [lacking])
    assert.match(refused, /apps\/org\/feats\/invoice: exports no \.\/api/)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})
