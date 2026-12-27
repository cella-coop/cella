// A record page's stamps, alone: when and by whom it was created and last
// updated as the log has it, and for an imported record who made it and
// who brought it in, apart, the importer never in place of a known
// author. Run by `cella test slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stamps } from '../src/models/query.ts'

const written = { created: '2026-10-24', created_by: 'camille@lanterne.coop', updated: '2026-10-25', updated_by: 'julien@lanterne.coop' }
const imported = (authored: string, created_by: string | null) => ({
  created: '2021-09-14',
  created_by,
  updated: '2026-11-27',
  updated_by: 'operations',
  authored,
  imported_by: 'operations',
  imported: '2026-11-27',
})
const shown = (made: Record<string, unknown> | null) => stamps(made, []).map((p) => [p.label, p.value, p.lead ?? null])

test("a record a write made is stamped by its writes' dates and actors alone", () => {
  assert.deepEqual(shown(written), [
    ['Created', '2026-10-24', null],
    ['Updated', '2026-10-25', null],
    ['Created by', 'camille@lanterne.coop', null],
    ['Updated by', 'julien@lanterne.coop', null],
  ])
})

test('an imported record names its known author as its creator and its importer as who brought it in', () => {
  assert.deepEqual(shown(imported('known', 'lea')), [
    ['Created', '2021-09-14', null],
    ['Updated', '2026-11-27', null],
    ['Created by', 'lea', null],
    ['Updated by', 'operations', null],
    ['Imported by', 'operations', null],
  ])
})

test('an inferred author is led inferred', () => {
  const by = stamps(imported('inferred', 'lea'), []).find((p) => p.label === 'Created by')
  assert.deepEqual([by?.value, by?.lead], ['lea', 'inferred'])
})

test('where the import claims no author, it says so and the importer stands with the day it imported the record', () => {
  assert.deepEqual(shown(imported('unknown', 'operations')), [
    ['Created', '2021-09-14', null],
    ['Updated', '2026-11-27', null],
    ['Created by', 'original author unknown', null],
    ['Updated by', 'operations', null],
    ['Imported by', 'operations', null],
    ['Imported', '2026-11-27', null],
  ])
})

test("a stamp the slices' properties already name is left out, an import's as any", () => {
  const props = [{ label: 'Created', value: '2026-01-01' }, { label: 'Imported by', value: 'x' }]
  assert.deepEqual(
    stamps(imported('known', 'lea'), props).map((p) => p.label),
    ['Updated', 'Created by', 'Updated by'],
  )
  assert.deepEqual(stamps(null, []).map((p) => [p.label, p.value]), [
    ['Created', null],
    ['Updated', null],
    ['Created by', null],
    ['Updated by', null],
  ])
})
