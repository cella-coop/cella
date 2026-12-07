// The fixture check's enabling rule, on Lanterne and on Lanterne with a
// circle's feature taken off its [[enable]]: a circle holding a record
// of a feature it does not enable fails, naming the feature, the circle
// and a record, a graft's row by the circle of the record it attaches to.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'smol-toml'
import { enabled } from '../fixture/enabled.mjs'

const dir = new URL('../../apps/org/fixtures/lanterne', import.meta.url).pathname

// Lanterne's files, with `feature` taken off what `circle` enables.
function lanterne(circle, feature) {
  return (file) => {
    const path = join(dir, `${file}.toml`)
    const read = existsSync(path) ? parse(readFileSync(path, 'utf8')) : {}
    if (file !== 'circle' || !circle) {
      return read
    }
    const off = (e) => ({ ...e, features: e.features.split(',').map((f) => f.trim()).filter((f) => f !== feature).join(', ') })
    return { ...read, enable: read.enable.map((e) => (e.circle === circle ? off(e) : e)) }
  }
}

const failures = (read) => {
  const out = []
  enabled(read, (m) => out.push(m))
  return out
}

test('every circle of Lanterne enables each feature it holds records of', () => {
  assert.deepEqual(failures(lanterne()), [])
})

test('a circle holding records of a feature it does not enable fails, naming the feature, the circle and a record', () => {
  assert.deepEqual(failures(lanterne('web', 'meeting')), [
    'circle web: holds meeting web-2026-10-20 and 2 more, and does not enable meeting: its [[enable]] lists each feature it holds rows of',
  ])
})

test('a graft\'s row needs each feature it joins in the circle of the record it attaches to', () => {
  assert.deepEqual(failures(lanterne('marketing', 'file')), [
    'circle marketing: holds receipt fi-0005 of ex-0003, and does not enable file: its [[enable]] lists each feature it holds rows of',
  ])
})
