// forms.mjs: a command's form reads only the fields it declares, every
// slice's but those it lists pending (architecture.md, "Rest").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { check, mounted, offered, pending, reads, undeclared, unread } from '../forms.mjs'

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

test('the tree passes as it stands, expense held; a slice taken off pending before it declares is refused, and so is a pending slice that declares every field or a name that is no slice', async () => {
  const now = await check(repo)
  assert.deepEqual(now.errors, [])
  assert.ok(!pending.has('apps/org/feats/expense') && now.held > 0, 'expense is held')
  const early = await check(repo, new Set([...pending].filter((d) => d !== 'apps/org/feats/invoice')))
  assert.ok(early.errors.some((e) => /^apps\/org\/feats\/invoice: invoice .* declares no fields/.test(e)), early.errors.join('\n'))
  const late = await check(repo, new Set([...pending, 'apps/org/feats/expense', 'apps/org/feats/nothing']))
  assert.ok(late.errors.includes('tools/forms.mjs: apps/org/feats/expense declares every field its forms read and is still pending; take it out of pending, a list that only shrinks'), late.errors.join('\n'))
  assert.ok(late.errors.some((e) => e.startsWith('tools/forms.mjs: apps/org/feats/nothing is pending and is no slice of the tree')))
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
