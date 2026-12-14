// `once`, what `lazy` fetches a component's module through: hosts
// drawing it at once share one fetch, a later one takes its answer, and
// a fetch that failed is made again by the next. Run by `cella test
// slice ui`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from '../src/models/once.ts'

test('callers at once share one fetch, and a later one takes its answer', async () => {
  let fetched = 0
  let answer!: (v: string) => void
  const get = once(() => {
    fetched++
    return new Promise<string>((done) => (answer = done))
  })
  const [a, b] = [get(), get()]
  assert.equal(fetched, 1)
  answer('module')
  assert.deepEqual(await Promise.all([a, b]), ['module', 'module'])
  assert.equal(await get(), 'module')
  assert.equal(fetched, 1)
})

test('a fetch that failed fails its callers, and the next caller fetches again', async () => {
  let fetched = 0
  const get = once(() => (++fetched === 1 ? Promise.reject(new Error('offline')) : Promise.resolve('module')))
  const [a, b] = [get(), get()]
  await assert.rejects(a, /offline/)
  await assert.rejects(b, /offline/)
  assert.equal(await get(), 'module')
  assert.equal(await get(), 'module')
  assert.equal(fetched, 2)
})
