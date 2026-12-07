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

// Lanterne's files, with `edit` applied to one file's parsed rows.
function edited(file, edit) {
  return (name) => {
    const read = lanterne()(name)
    return name === file ? edit(read) : read
  }
}

test('a feat\'s own records are covered by its fixture file\'s tables, each derived, not listed', () => {
  // Care holds a contact of its own, which it does not enable.
  const contact = edited('contact', (r) => ({ ...r, contact: r.contact.map((c, i) => (i ? c : { ...c, circle: 'care' })) }))
  assert.deepEqual(failures(contact).filter((m) => m.includes('contact')), [
    `circle care: holds contact ${lanterne()('contact').contact[0].id}, and does not enable contact: its [[enable]] lists each feature it holds rows of`,
  ])
  // The root's accounts, entries, salaries, distributions and thresholds
  // need it to enable account, transaction, payslip, returns and report.
  for (const [feature, row] of [['account', 'account 1012'], ['transaction', 'entry je-0001'], ['payslip', 'salary #1'], ['returns', 'distribution 2025'], ['report', 'threshold #1']]) {
    const [first] = failures(lanterne('ag', feature))
    assert.match(first ?? '', new RegExp(`^circle ag: holds ${row}.*, and does not enable ${feature}: `), feature)
  }
})

test('a row of an op the root\'s by design, as a file\'s upload, names no circle but the root\'s', () => {
  const file = edited('file', (r) => ({ ...r, file: r.file.map((f, i) => (i ? f : { ...f, circle: 'web' })) }))
  assert.deepEqual(failures(file), [
    `circle web: holds file ${lanterne()('file').file[0].id}, which is the root's by design (circle.rootward) and names no circle`,
  ])
})
