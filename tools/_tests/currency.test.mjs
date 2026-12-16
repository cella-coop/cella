// The rule "every document row and payload carries one currency", for a
// request (tools/currency.mjs): a command whose request, the type its
// handler takes, holds a member its op's fold writes into an amount and no
// currency is refused, by op, member and file; one holding both, or no
// amount, passes.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { requests, uncurrenced } from '../currency.mjs'

const OP = 'invoice:invoice:pay'
const amounts = new Map([[OP, [{ key: 'amount', column: 'invoice.payment.amount', fn: 'invoice.fold_pay(jsonb)' }]]])

// The requests a handler taking `request` reads, as the check reads them
// from a tree holding it alone.
function read(request) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-currency-'))
  try {
    const dir = join(repo, 'apps/org/feats/invoice/server/api')
    mkdirSync(dir, { recursive: true })
    writeFileSync(
      join(dir, 'pay.ts'),
      `type Out<Op extends string> = { op: Op }\nexport function pay(input: ${request}): Out<'${OP}'> {\n  return { op: '${OP}' }\n}\n`,
    )
    return requests(repo)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

test('a request holding an amount its fold writes and no currency is refused by op, member and file', () => {
  const refused = uncurrenced(amounts, read('{ invoice: string; amount: number }'))
  assert.equal(refused.length, 1)
  assert.match(refused[0], /^apps\/org\/feats\/invoice\/server\/api\/pay\.ts:2: invoice:invoice:pay's request holds amount, which invoice\.fold_pay\(jsonb\) writes into invoice\.payment\.amount, and no currency: add currency/)
})

test('a request holding its currency beside its amount, or no amount, passes', () => {
  assert.deepEqual(uncurrenced(amounts, read('{ invoice: string; amount: number; currency?: string | null }')), [], 'an amount with its currency, the document\'s where it names none')
  assert.deepEqual(uncurrenced(amounts, read('{ invoice: string; reference: string }')), [], 'a request holding no member the fold writes into an amount')
  assert.deepEqual(uncurrenced(new Map(), read('{ invoice: string; amount: number }')), [], 'an op whose fold writes no amount')
})
