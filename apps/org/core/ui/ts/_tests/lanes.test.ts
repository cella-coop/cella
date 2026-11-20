// A board's lanes paged, alone: how many cards the address asks each lane
// to draw (`more`), read back whatever else it holds, a lane widened in
// it beside the others, and a lane's and a swimlane's counts. Run by
// `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cell, LANE, total, widen, widened } from '../src/models/query.ts'

const more = (x: unknown) => new URLSearchParams({ more: typeof x === 'string' ? x : JSON.stringify(x) })

test('the address asks a lane for more past its first page, under its values as a path, and anything else is dropped', () => {
  assert.deepEqual(widened(new URLSearchParams(), 1), {}, 'none asked')
  assert.deepEqual(widened(more({ doing: 50 }), 1), { doing: 50 })
  assert.deepEqual(widened(more({ web: { doing: 50 } }), 2), { web: { doing: 50 } }, 'a swimlane\'s lane')
  assert.deepEqual(widened(more({ doing: LANE, done: 2.5, todo: '75', x: -1, ok: 60 }), 1), { ok: 60 }, 'only a whole count past the first page')
  assert.deepEqual(widened(more({ web: 50, doing: { x: 50 } }), 1), { web: 50 }, 'a path of the wrong depth')
  assert.deepEqual(widened(more({ web: 50 }), 2), {}, 'too short a path')
  assert.deepEqual(widened(more({ doing: 90000 }), 1, 5000), { doing: 5000 }, 'at most the most')
  assert.deepEqual(widened(more('{not json'), 1), {}, 'what is not JSON')
  assert.deepEqual(widened(more([50]), 1), {}, 'what is not an object')
})

test('a lane widened keeps what the others ask, and its counts read under its path', () => {
  assert.deepEqual(widen({ doing: 50 }, ['done'], 50), { doing: 50, done: 50 })
  assert.deepEqual(widen({ web: { doing: 50 } }, ['web', 'done'], 75), { web: { doing: 50, done: 75 } })
  assert.deepEqual(widen({}, ['brand', 'done'], 50), { brand: { done: 50 } })
  const cells = { web: { doing: 3, done: 40 }, brand: { doing: 1 } }
  assert.equal(cell(cells, ['web', 'done']), 40)
  assert.equal(cell(cells, ['brand', 'done']), 0, 'a lane holding none')
  assert.equal(cell({ doing: 3 }, ['doing']), 3)
  assert.equal(total(cells, 'web'), 43, 'a swimlane counts all its lanes')
  assert.equal(total(cells, 'none'), 0)
})
