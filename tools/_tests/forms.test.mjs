// forms.mjs: a command's form reads only the fields it declares, every
// slice's and the web shell's root's (architecture/shells.md, "Rest").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { check, forms, mounted, offered, reads, rooted, undeclared, unread } from '../forms.mjs'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

const capture = { op: 'expense:expense:capture', fields: { day: { kind: 'date', required: true }, label: { kind: 'text' }, file: { kind: 'file' } } }
const submit = { op: 'expense:expense:submit', fields: {} }

test('every action a slice mounts is found, on its collections, its extensions and its settings pages, and a declaration its api exports', () => {
  const exported = {
    slice: { name: 'expense', collections: { expenses: { actions: { capture, submit } } }, extends: { files: { actions: { attach: submit } } }, settings: { mine: { actions: { save: submit } } } },
    forms: { captured: capture.fields, capture: () => null },
    recorded: { note: { kind: 'text' } },
    other: 7,
  }
  assert.deepEqual(mounted(exported).map((a) => a.where), ['expense expenses.capture', 'expense expenses.submit', 'expense files.attach', 'expense mine.save'])
  assert.deepEqual(offered(exported).map((a) => a.where), ['forms.captured', 'recorded'])
})

test('an action declaring its fields passes, one declaring none, a field of no kind, or money naming no currency it declares, is refused', () => {
  assert.deepEqual(undeclared('apps/org/feats/expense', [{ where: 'expense expenses.capture', action: capture }, { where: 'expense expenses.submit', action: submit }]), [])
  const priced = { op: 'expense:expense:capture', fields: { net: { kind: 'money', currency: 'base' }, total: { kind: 'money', currency: 'currency' }, currency: { kind: 'text' } } }
  assert.deepEqual(undeclared('apps/org/feats/expense', [{ where: 'expense expenses.capture', action: priced }]), [], 'money typed in the base currency, or in the one a field carries')
  const [none, kindless, unpriced] = undeclared('apps/org/feats/expense', [
    { where: 'expense expenses.refuse', action: { op: 'expense:expense:refuse' } },
    { where: 'expense expenses.capture', action: { op: 'expense:expense:capture', fields: { day: { kind: 'when' } } } },
    { where: 'expense expenses.capture', action: { op: 'expense:expense:capture', fields: { net: { kind: 'money' }, vat: { kind: 'money', currency: 'nowhere' } } } },
  ])
  assert.match(none, /^apps\/org\/feats\/expense: expense expenses\.refuse, expense:expense:refuse, declares no fields/)
  assert.match(kindless, /declares day of the kind "when", which is none of text, texts, file/)
  assert.match(unpriced, /declares the money net with no currency it is typed in/)
})

test('a form read of a name written out is found by its line; one built at run time is not', () => {
  const text = "const a = form.get('day')\nconst b = form.all(\"tag\")\nconst c = form.file('file')\nconst d = form.get(name)\nconst e = other.get('x')\n"
  assert.deepEqual(reads('x.ts', text), [
    { file: 'x.ts', line: 1, how: 'get', name: 'day' },
    { file: 'x.ts', line: 2, how: 'all', name: 'tag' },
    { file: 'x.ts', line: 3, how: 'file', name: 'file' },
  ])
})

test('a read of a declared field passes; one of a field no action declares, a file read of a text and a text read of a file are refused', () => {
  const actions = [{ where: 'a', action: capture }]
  assert.deepEqual(unread(reads('x.ts', "form.get('day'); form.get('label'); form.file('file')"), actions), [])
  const [undeclaredRead, asFile, asText] = unread(reads('x.ts', "form.get('note')\nform.file('day')\nform.get('file')"), actions)
  assert.match(undeclaredRead, /^x\.ts:1: form\.get\('note'\) reads a field no action of its slice declares/)
  assert.match(asFile, /^x\.ts:2: form\.file\('day'\) reads day as a file, and its slice declares it date/)
  assert.match(asText, /^x\.ts:3: form\.get\('file'\) reads file as a text, and its slice declares it file/)
})

test('the tree passes as it stands, every slice held; a slice whose action declares no fields, or whose form reads one none declares, is refused', async () => {
  const now = await check(repo)
  assert.deepEqual(now.errors, [])
  assert.ok(now.held > 0, 'every slice is held')
  const at = mkdtempSync(join(tmpdir(), 'forms-'))
  const dir = 'apps/org/feats/ledger'
  try {
    mkdirSync(join(at, dir, 'server/api'), { recursive: true })
    writeFileSync(join(at, dir, 'package.json'), JSON.stringify({ name: '@cella/org-ledger', exports: { './api': './server/api/index.mjs' } }))
    writeFileSync(join(at, dir, 'server/api/index.mjs'), "export const slice = { name: 'ledger', collections: { entries: { actions: { post: { op: 'ledger:entry:post' }, note: { op: 'ledger:entry:note', fields: { text: { kind: 'text' } } } } } } }\n")
    writeFileSync(join(at, dir, 'server/api/forms.ts'), "export const post = (form) => ({ amount: form.get('amount'), text: form.get('text') })\n")
    const [none, read, ...rest] = await forms(at, dir)
    assert.match(none, /^apps\/org\/feats\/ledger: ledger entries\.post, ledger:entry:post, declares no fields/)
    assert.match(read, /^apps\/org\/feats\/ledger\/server\/api\/forms\.ts:1: form\.get\('amount'\) reads a field no action of its slice declares/)
    assert.deepEqual(rest, [], 'a read of a field another action declares passes')
  } finally {
    rmSync(at, { recursive: true, force: true })
  }
})

test('a part of a slice its api exports as a namespace, `circles.slice`, is found as the registry mounts it', () => {
  const exported = { slice: { name: 'motion', collections: { motions: { actions: { submit } } } }, circles: { slice: { name: 'motion/circles', extends: { circles: { actions: { put: capture } } } }, about: () => null } }
  assert.deepEqual(mounted(exported).map((a) => a.where), ['motion motions.submit', 'motion/circles circles.put'])
})

test('a family, `arg.*`, declares every field its name begins, and no other', () => {
  const actions = [{ where: 'a', action: { op: 'motion:motion:propose', fields: { kind: { kind: 'text' }, 'arg.*': { kind: 'text' } } } }]
  assert.deepEqual(undeclared('apps/org/feats/motion', actions), [])
  assert.deepEqual(unread(reads('x.ts', "form.get('arg.grantee'); form.get('kind')"), actions), [])
  assert.match(unread(reads('x.ts', "form.get('argue')"), actions)[0], /form\.get\('argue'\) reads a field no action of its slice declares/)
})

test('the web shell\'s root is read as a slice: its import declares its file, kind and mode; a root action declaring none, or a read of a field none declares, is refused', async () => {
  assert.deepEqual(await rooted(repo, 'apps/org'), [])
  // Loaded once `rooted` has loaded `slices.ts` first, as the shell does.
  const [run] = mounted(await import(join(repo, 'apps/org/core/shells/web/src/lib/server/feats/index.ts')))
  assert.equal(run.where, 'org imports.run')
  assert.deepEqual(Object.keys(run.action.fields).sort(), ['file', 'kind', 'mode'])
  const at = mkdtempSync(join(tmpdir(), 'forms-root-'))
  const server = join(at, 'apps/org/core/shells/web/src/lib/server')
  try {
    mkdirSync(join(server, 'feats'), { recursive: true })
    writeFileSync(join(server, 'feats/index.ts'), "export const root = { name: 'org', extends: { imports: { actions: { run: { op: 'import:run:record' }, peek: { op: 'import:run:peek', fields: { file: { kind: 'file' } } } } } } }\n")
    writeFileSync(join(server, 'feats/import.ts'), "export const run = (form) => ({ file: form.file('file'), kind: form.get('kind') })\n")
    const [none, read, ...rest] = await rooted(at, 'apps/org')
    assert.match(none, /^apps\/org\/core\/shells\/web: org imports\.run, import:run:record, declares no fields/)
    assert.match(read, /^apps\/org\/core\/shells\/web\/src\/lib\/server\/feats\/import\.ts:1: form\.get\('kind'\) reads a field no action of its slice declares/)
    assert.deepEqual(rest, [], 'a read of a field another of its actions declares passes')
    assert.deepEqual(await rooted(at, 'apps/none'), [], 'an app with no web shell has no root')
  } finally {
    rmSync(at, { recursive: true, force: true })
  }
})
