// A call of several foundings: a coop is founded once, so the call
// founds none and answers each refused by its place, signing nothing and
// touching no database. Run by `cella test slice membership-motion`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Deps } from '@cella/org-db'
import { foundScope } from '../server/api/index.ts'
import type { Founding } from '../shared/models/founding.ts'

const untouched = (what: string) => () => {
  throw new Error(`a call of several foundings ${what}`)
}

const deps = { db: { query: untouched('read the database') }, actor: 'camille@lanterne.example', sign: untouched('was signed') } as unknown as Deps

const founding = (motion: string): Founding => ({ form: 'scop-sarl-fr', motion, from: 'test', load: untouched('loaded its founders') })

test('a call of two foundings founds none, each refused by its place with its fix, and nothing is signed', async () => {
  const called = await foundScope([founding('m-1'), founding('m-2')], deps)
  const reason = 'a coop is founded once: a call of 2 foundings founds none'
  assert.deepEqual(called, {
    applied: [],
    refused: [
      { item: 0, reason, fix: 'Call with one founding.' },
      { item: 1, reason, fix: 'Call with one founding.' },
    ],
    entry: null,
  })
})
