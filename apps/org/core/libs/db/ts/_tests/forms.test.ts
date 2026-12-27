// A command's form declares its fields as data: the action carries the
// declaration, and the form its reader is handed reads only the fields it
// declares, each by its kind, so a read of another is refused naming it
// (architecture/shells.md, "Rest"). Run by `cella test slice db`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { command, declared, fieldOf, plural, type Form, type FormFields } from '../src/index.ts'

const fields = { day: { kind: 'date', required: true }, tag: { kind: 'texts' }, receipt: { kind: 'file' } } as const satisfies FormFields

const form: Form = {
  get: (name) => `${name}!`,
  all: (name) => [name],
  file: (name) => ({ name, type: 'text/plain', bytes: new Uint8Array() }),
}

test('a declared form reads its declared fields, each by its kind, and refuses any other', () => {
  const only = declared('expense:expense:capture', fields, form)
  assert.equal(only.get('day'), 'day!')
  assert.deepEqual(only.all('tag'), ['tag'])
  assert.equal(only.file('receipt')?.name, 'receipt')
  assert.throws(() => only.get('note'), /expense:expense:capture's form reads note, a field its action does not declare/)
  assert.throws(() => only.file('day'), /reads day, a date field, as a file/)
  assert.throws(() => only.get('receipt'), /reads receipt, a file field, as a text/)
})

test('an action and a plural command carry their declaration, and their readers are handed the declared form; one declaring none reads as it always did', async () => {
  const handler = async () => ({ state: 'settled' as const, entry: 1, value: null })
  const read: string[] = []
  const reader = (f: Form) => (read.push(f.get('day')), f.get('note'))
  const one = command('expense:expense:capture', reader, handler, fields)
  assert.deepEqual(one.fields, fields)
  await assert.rejects(one.run(form, {} as never), /reads note, a field its action does not declare/)
  const many = plural('expense:expense:capture', reader, async () => ({ applied: [], refused: [], entry: null }), fields)
  assert.deepEqual(many.fields, fields)
  await assert.rejects(many.call!([{ form }], {} as never), /reads note/)
  assert.deepEqual(read, ['day!', 'day!'])
  const free = command('expense:expense:capture', reader, handler)
  assert.equal(free.fields, undefined)
  assert.equal((await free.run(form, {} as never)).request, 'note!')
})

test('a family, `arg.*`, declares every field named `arg.<name>`, and no other', () => {
  const family = { kind: { kind: 'text' }, 'arg.*': { kind: 'text' } } as const satisfies FormFields
  assert.equal(fieldOf(family, 'arg.grantee')?.kind, 'text')
  assert.equal(fieldOf(family, 'arg.'), undefined)
  assert.equal(fieldOf(family, 'argue'), undefined)
  const only = declared('motion:motion:propose', family, form)
  assert.equal(only.get('arg.grantee'), 'arg.grantee!')
  assert.throws(() => only.get('grantee'), /reads grantee, a field its action does not declare/)
})
