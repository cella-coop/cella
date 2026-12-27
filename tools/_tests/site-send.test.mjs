// The site's forms outside production (apps/site/index.md, the forms): a
// build that is not the release sends nothing to an address outside
// cella.coop, refused before anything leaves with the rule and its fix;
// one to an address at cella.coop is sent, as any address is from
// production.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Refused, send } from '../../apps/site/src/lib/send.ts'

// a transport standing in for the network, keeping what it was handed
const transport = (status = 200) => {
  const sent = []
  const post = async (endpoint, init) => {
    sent.push({ endpoint, body: String(init.body) })
    return new Response(null, { status })
  }
  return { sent, post }
}

const body = (email) => new URLSearchParams([['email', email], ['l', 'news']])

test('outside production, an address outside cella.coop is refused and nothing leaves', async () => {
  for (const email of ['someone@example.com', 'x@cella.coop.example.com', 'x@mail.cella.coop', 'cella.coop']) {
    const t = transport()
    await assert.rejects(send('/subscription/form', body(email), [email], false, t.post), (err) => {
      assert.ok(err instanceof Refused)
      assert.match(err.message, /outside production the site sends no mail to an address outside cella\.coop/)
      assert.ok(err.message.includes(email), err.message)
      assert.match(err.message, /use an address such as hello\+test@cella\.coop/)
      return true
    })
    assert.deepEqual(t.sent, [], email)
  }
})

test('outside production, one address outside cella.coop among others refuses the whole send', async () => {
  const t = transport()
  await assert.rejects(send('/message', body('hello+test@cella.coop'), ['hello+test@cella.coop', 'a@example.org'], false, t.post), Refused)
  assert.deepEqual(t.sent, [])
})

test('outside production, an address at cella.coop is sent to the transport', async () => {
  for (const email of ['hello+test@cella.coop', ' Hello+Test@Cella.Coop ']) {
    const t = transport()
    await send('/subscription/form', body(email), [email], false, t.post)
    assert.equal(t.sent.length, 1, email)
    assert.equal(t.sent[0].endpoint, '/subscription/form')
    assert.match(t.sent[0].body, /^email=/)
  }
})

test('in production, any address is sent', async () => {
  const t = transport()
  await send('/subscription/form', body('someone@example.com'), ['someone@example.com'], true, t.post)
  assert.equal(t.sent.length, 1)
})

test('an endpoint that answers an error fails the send, and is no refusal', async () => {
  const t = transport(500)
  await assert.rejects(send('/message', body('hello+test@cella.coop'), ['hello+test@cella.coop'], false, t.post), (err) => {
    assert.ok(!(err instanceof Refused))
    assert.equal(err.message, '500')
    return true
  })
})
