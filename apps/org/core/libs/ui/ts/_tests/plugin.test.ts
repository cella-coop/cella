// The plugins' client sides, wired as the shell loads: each plug keyed by
// the socket it fills, and refused where it fills a socket its tie's host
// does not declare, or where a tie is misnamed or named twice. Run by
// `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Component } from 'svelte'
import { offer, plug, plugging, socket } from '../src/models/plugins.ts'
import { listed, type Outcome } from '../src/models/outcome.ts'

const component = (name: string) => ({ name }) as unknown as Component<any>
const hours = socket<{ person: string }>('employment', 'hours')
const tabs = socket<{ person: string }>('employment', 'tabs')

test('each plug is keyed by the socket it fills, in the order its plugins are listed', () => {
  const a = plug(hours, component('A'), 'Hours')
  const b = plug(hours, component('B'))
  const c = plug(tabs, component('C'))
  const plugs = plugging([
    { name: 'timesheet-employment', plugs: [a, c] },
    { name: 'payslip-employment', plugs: [b] },
  ])
  assert.deepEqual(plugs.get(hours), [{ ...a, owner: 'timesheet' }, { ...b, owner: 'payslip' }], 'each knows its owner, its tie\'s first feat')
  assert.deepEqual(plugs.get(tabs), [{ ...c, owner: 'timesheet' }])
  assert.equal(plugs.get(socket('employment', 'hours')), undefined, 'a socket is its import, never its name')
})

test("a plug into a socket its tie's host does not declare is refused", () => {
  const other = socket('task', 'actions')
  assert.throws(
    () => plugging([{ name: 'timesheet-employment', plugs: [plug(other, component('A'))] }]),
    /timesheet-employment plugs into task's socket actions; a plugin plugs only into its host's, employment's/,
  )
})

test('a tie is named by two feats, owner then host, and no two share a name', () => {
  assert.throws(() => plugging([{ name: 'timesheet', plugs: [] }]), /not named <owner>-<host>/)
  assert.throws(() => plugging([{ name: 'a-b-c', plugs: [] }]), /not named <owner>-<host>/)
  assert.throws(() => plugging([{ name: 'task-task', plugs: [] }]), /not named <owner>-<host>/)
  assert.throws(
    () => plugging([{ name: 'timesheet-employment', plugs: [] }, { name: 'timesheet-employment', plugs: [] }]),
    /two plugins are named timesheet-employment/,
  )
})

test("an outcome lists what plugins' effects did after it, nested, each with its reason", () => {
  const failed: Outcome = { op: 'task:task:create', state: 'failed', reason: 'no title', then: [] }
  const settled: Outcome = { op: 'task:task:create', state: 'settled', entry: 12, then: [{ op: 'task:task:tag', state: 'settled', entry: 13, then: [] }], after: [failed] }
  const host: Outcome = { op: 'meeting:item:agree', state: 'settled', entry: 10, then: [{ op: 'meeting:item:close', state: 'settled', entry: 11, then: [] }], after: [settled] }
  const lines = listed(host)
  assert.deepEqual(lines.map((l) => [l.outcome.entry ?? l.outcome.reason, l.then, l.after]), [
    [10, false, false],
    [11, true, false],
    [12, true, true],
    [13, true, true],
    ['no title', true, true],
  ])
})

test('an outcome lists a then child\'s own after, nested beneath it', () => {
  const effect: Outcome = { op: 'task:task:tag', state: 'settled', entry: 20, then: [] }
  const child: Outcome = { op: 'task:task:create', state: 'settled', entry: 11, then: [], after: [effect] }
  const root: Outcome = { op: 'meeting:item:agree', state: 'settled', entry: 10, then: [child] }
  assert.deepEqual(listed(root).map((l) => [l.outcome.entry ?? l.outcome.reason, l.then, l.after]), [
    [10, false, false],
    [11, true, false],
    [20, true, true],
  ])
})

test('an outcome lists what reacted to what reacted, however deep, with its reason', () => {
  const deep: Outcome = { op: 'motion:motion:open', state: 'settled', entry: 1, then: [{ op: 'meeting:item:add', state: 'settled', entry: 2, then: [{ op: 'task:task:create', state: 'refused', verdict: 3, reason: 'no title', then: [] }] }] }
  assert.deepEqual(listed(deep).map((l) => [l.outcome.entry ?? l.outcome.reason, l.then, l.after]), [
    [1, false, false],
    [2, true, false],
    ['no title', true, false],
  ])
})

test("a feat's offer ties to a host's socket as its component would, with its label", () => {
  const months = component('Months')
  assert.deepEqual(plug(hours, offer(months, 'Timesheets')), plug(hours, months, 'Timesheets'))
  assert.deepEqual(plug(hours, offer(months)), plug(hours, months), 'an offer with no label ties with none')
})
