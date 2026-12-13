// A paste into an editor whose owner stores no embeds, as a record's
// Notes: its embed blocks, at any depth, are left out and their children
// lifted, so no body stores an embed core's reference index would miss;
// the rest pastes whole. Run by `cella test slice body`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDoc, kind, order, props } from '../src/models/blocks.ts'
import { paste, unembedded, type Fragment } from '../src/models/edits.ts'

const copied: Fragment[] = [
  { type: 'paragraph', runs: [{ text: 'Before' }], children: [] },
  { type: 'embed', embed: 'motions', ref: 'm-2026-011', runs: [], children: [] },
  {
    type: 'bullet',
    runs: [{ text: 'A point' }],
    children: [{ type: 'embed', embed: 'files', ref: 'fi-0001', runs: [], children: [{ type: 'paragraph', runs: [{ text: 'Under it' }], children: [] }] }],
  },
]

test('a paste into an editor storing no embeds leaves every embed out, at any depth, and keeps the rest', () => {
  const doc = createDoc(1n)
  paste(doc, undefined, 0, unembedded(copied))
  doc.commit()
  const rows = order(doc)
  assert.deepEqual(rows.map((r) => kind(doc, r.id)), ['paragraph', 'bullet', 'paragraph'])
  assert.ok(rows.every((r) => props(doc, r.id).embed === undefined))
  assert.equal(rows[2].depth, 1, 'what sat under a nested embed stays under its parent')
})

test('an editor storing its embeds takes them as copied', () => {
  const doc = createDoc(2n)
  paste(doc, undefined, 0, copied)
  doc.commit()
  assert.deepEqual(order(doc).map((r) => kind(doc, r.id)), ['paragraph', 'embed', 'bullet', 'embed', 'paragraph'])
})
