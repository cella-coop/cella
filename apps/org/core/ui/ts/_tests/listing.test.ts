// When an embed's picker reads its records again: never read, it reads
// them; being read, it waits; read, it reads them again from the server
// once they are older than `fresh`, or than `retry` after a failed read,
// so a picker opened later offers a record made since. Run by `cella
// test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, listing, retry } from '../src/models/listing.ts'

test('a picker reads its records first, waits on a read under way, and reads again past fresh', () => {
  assert.equal(listing(undefined, 0), 'first')
  assert.equal(listing('reading', 0), null)
  assert.equal(listing({ at: 1000, ok: true }, 1000 + fresh), null)
  assert.equal(listing({ at: 1000, ok: true }, 1001 + fresh), 'again')
})

test('after a failed read a picker reads again sooner, past retry', () => {
  assert.equal(listing({ at: 1000, ok: false }, 1000 + retry), null)
  assert.equal(listing({ at: 1000, ok: false }, 1001 + retry), 'again')
  assert.ok(retry < fresh)
})
