// The rule "A field socket names only core's field types"
// (tools/fields.mjs): a socket naming `percent` is refused, and one naming
// its types by a variable; task's, naming four of core's, passes. Run by
// `cella test tools`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { coreTypes, socketed } from '../fields.mjs'

const types = coreTypes(readFileSync(new URL('../../apps/org/core/feats/field/ts/src/models/field.ts', import.meta.url), 'utf8'))
const source = (call) => `import { fields } from '@cella/org-field/models'\n\nexport const socket = ${call}\n`

test('core field lists its five types', () => {
  assert.deepEqual(types, ['text', 'number', 'money', 'date', 'ref'])
})

test('task\'s socket, naming four of core\'s types, passes', () => {
  const text = readFileSync(new URL('../../apps/org/feats/task/core/ts/shared/models/fields.ts', import.meta.url), 'utf8')
  assert.deepEqual(socketed('task/fields.ts', text, types), [])
})

test('a socket naming a type not core\'s is refused', () => {
  const problems = socketed('x/fields.ts', source(`fields('tasks', ['text', 'percent'])`), types)
  assert.equal(problems.length, 1)
  assert.match(problems[0], /names only core's field types.*percent is none of them/)
})

test('a socket naming its types by a variable is refused', () => {
  const problems = socketed('x/fields.ts', source(`fields('tasks', accepted)`), types)
  assert.equal(problems.length, 1)
  assert.match(problems[0], /names its kind and its types as words/)
})

test('a models file importing no socket is not read', () => {
  assert.deepEqual(socketed('x/rules.ts', `const fields = (a) => a\nfields(1)\n`, types), [])
})
