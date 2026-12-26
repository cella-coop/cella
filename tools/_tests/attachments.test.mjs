// The rule "An attachments socket names one of its own feat's powers"
// (tools/attachments.mjs): employment's socket, naming hire-worker, which
// its SQL registers and plugs, passes; a socket naming another feat's
// power, one naming none, one its SQL does not plug and a plug its models
// do not declare are each refused. Run by `cella test tools`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { plugged, socketed } from '../attachments.mjs'

const source = (call) => `import { attachments, ref } from '@cella/org-blob/models'\n\nexport const socket = ${call}\n`
const plug = (owner, kind, power, cls) => ({ owner, kind, power, class: cls })
const powers = [
  { op: 'employment:worker:hire', power: 'hire-worker', owner: 'employment' },
  { op: 'expense:expense:approve', power: 'approve-expense', owner: 'expense' },
]

test('employment\'s socket, naming hire-worker, its own power, which its SQL plugs, passes', () => {
  const text = readFileSync(new URL('../../apps/org/feats/employment/shared/models/worker.ts', import.meta.url), 'utf8')
  const { sockets, problems } = socketed('employment/worker.ts', text)
  assert.deepEqual(problems, [])
  assert.deepEqual(sockets.map(({ kind, power, class: c }) => [kind, power, c]), [['workers', 'hire-worker', 'payroll']])
  assert.deepEqual(plugged('employment', sockets, [plug('employment', 'workers', 'hire-worker', 'payroll')], powers), [])
})

test('a power no slice registers, as membership\'s file-record, a mandate an org grants, passes', () => {
  const { sockets } = socketed('m.ts', source(`attachments('members', 'file-record', 'profile')`))
  assert.deepEqual(plugged('membership', sockets, [plug('membership', 'members', 'file-record', 'profile')], powers), [])
})

test('a socket naming another feat\'s power is refused', () => {
  const { sockets } = socketed('e.ts', source(`attachments('workers', 'approve-expense', 'payroll')`))
  const problems = plugged('employment', sockets, [plug('employment', 'workers', 'approve-expense', 'payroll')], powers)
  assert.equal(problems.length, 1)
  assert.match(problems[0], /approve-expense is expense's, not employment's/)
})

test('a socket naming no power, or naming it by anything but a word, is refused', () => {
  assert.match(socketed('e.ts', source(`attachments('workers', 'payroll')`)).problems[0], /names its kind, one of its own feat's powers and its class as words/)
  assert.match(socketed('e.ts', source(`attachments('workers', power, 'payroll')`)).problems[0], /as words/)
})

test('a socket its SQL does not plug, and a plug its models do not declare, are refused', () => {
  const { sockets } = socketed('e.ts', source(`attachments('workers', 'hire-worker', 'payroll')`))
  assert.match(plugged('employment', sockets, [], powers)[0], /which its SQL does not plug/)
  assert.match(plugged('employment', [], [plug('employment', 'workers', 'hire-worker', 'payroll')], powers)[0], /which its models declare as no socket/)
})

test('a models file importing no attachments declares no socket', () => {
  assert.deepEqual(socketed('x.ts', `export const attachments = (kind: string) => kind\nattachments('a', 'b', 'c')\n`), { sockets: [], problems: [] })
})
