// The rule "A field socket names only core's field types, and one of its
// own feat's powers" (tools/fields.mjs): a socket naming `percent` is
// refused, one naming its types by a variable, one naming another feat's
// power, one no slice registers, or none, one its SQL does not plug, a
// plug naming other types than its socket and a plug its models do not
// declare; task's, naming four of core's and edit-task, passes. Run by
// `cella test tools`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { coreTypes, plugged, socketed } from '../fields.mjs'

const types = coreTypes(readFileSync(new URL('../../apps/org/core/feats/field/shared/models/field.ts', import.meta.url), 'utf8'))
const source = (call) => `import { fields } from '@cella/org-field/models'\n\nexport const socket = ${call}\n`
const plug = (owner, kind, power, types = ['text']) => ({ owner, kind, power, types })
const powers = [
  { op: 'task:task:move', power: 'edit-task', owner: 'task' },
  { op: 'expense:expense:approve', power: 'approve-expense', owner: 'expense' },
]

test('core field lists its five types', () => {
  assert.deepEqual(types, ['text', 'number', 'money', 'date', 'ref'])
})

test('task\'s socket, naming four of core\'s types and edit-task, its own power, which its SQL plugs, passes', () => {
  const text = readFileSync(new URL('../../apps/org/feats/task/shared/models/fields.ts', import.meta.url), 'utf8')
  const { sockets, problems } = socketed('task/fields.ts', text, types)
  assert.deepEqual(problems, [])
  assert.deepEqual(sockets.map(({ kind, power }) => [kind, power]), [['tasks', 'edit-task']])
  assert.deepEqual(plugged('task', sockets, [plug('task', 'tasks', 'edit-task', ['text', 'number', 'money', 'date'])], powers), [])
})

test('a plug naming other types than its socket is refused', () => {
  const { sockets } = socketed('t.ts', source(`fields('tasks', ['text', 'date'], 'edit-task')`), types)
  for (const named of [['text'], ['text', 'date', 'ref'], ['date', 'text']]) {
    const problems = plugged('task', sockets, [plug('task', 'tasks', 'edit-task', named)], powers)
    assert.equal(problems.length, 1, named.join())
    assert.match(problems[0], /a plug names its socket's types/)
  }
})

test('a socket naming a type not core\'s is refused', () => {
  const { problems } = socketed('x/fields.ts', source(`fields('tasks', ['text', 'percent'], 'edit-task')`), types)
  assert.equal(problems.length, 1)
  assert.match(problems[0], /names only core's field types.*percent is none of them/)
})

test('a socket naming its types by a variable, or no power, is refused', () => {
  for (const call of [`fields('tasks', accepted, 'edit-task')`, `fields('tasks', ['text'])`, `fields('tasks', ['text'], power)`]) {
    const { problems } = socketed('x/fields.ts', source(call), types)
    assert.equal(problems.length, 1, call)
    assert.match(problems[0], /names its kind, its types and one of its own feat's powers as words/, call)
  }
})

test('a socket naming another feat\'s power is refused', () => {
  const { sockets } = socketed('t.ts', source(`fields('tasks', ['text'], 'approve-expense')`), types)
  const problems = plugged('task', sockets, [plug('task', 'tasks', 'approve-expense')], powers)
  assert.equal(problems.length, 1)
  assert.match(problems[0], /approve-expense is expense's, not task's/)
})

test('a socket naming a power no slice registers, as file-record, is refused', () => {
  const { sockets } = socketed('t.ts', source(`fields('tasks', ['text'], 'file-record')`), types)
  const problems = plugged('task', sockets, [plug('task', 'tasks', 'file-record')], powers)
  assert.equal(problems.length, 1)
  assert.match(problems[0], /one its SQL registers: no slice registers file-record/)
})

test('a socket its SQL does not plug, and a plug its models do not declare, are refused', () => {
  const { sockets } = socketed('t.ts', source(`fields('tasks', ['text'], 'edit-task')`), types)
  assert.match(plugged('task', sockets, [], powers)[0], /which its SQL does not plug/)
  assert.match(plugged('task', [], [plug('task', 'tasks', 'edit-task')], powers)[0], /which its models declare as no socket/)
})

test('a models file importing no socket is not read', () => {
  assert.deepEqual(socketed('x/rules.ts', `const fields = (a) => a\nfields(1)\n`, types), { sockets: [], problems: [] })
})
