// cella smoke against stub hosts on localhost: a front, a demo shell and
// a scope's shell that answer as a sound host does pass; each one broken
// on purpose fails, naming the check it broke; a run makes one copy, by
// a spare start, which a front filled since its health refuses; and a
// front is no scope.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { smoke } from '../smoke.mjs'

const NOTICE = "This is a prototype environment for demo purposes and can't be used for real work."
const LOADING = '<span role="status">Loading demo environment…</span><script>fetch("/_demo/start")</script>'
const DEMO = `<h1 id="in">Sign in</h1><h2>Demo members</h2><p>Camille Martin</p><span>${NOTICE}</span>`
const ROOM = `${DEMO}<span>This copy of it is yours alone to share</span><button>Reset</button>`
const SCOPE = '<h1 id="in" class="title">Welcome back</h1>'

// A stub host: `kind` is front, demo or scope; `broken` changes one answer;
// `signIn`, a shell's sign-in page in place of a sound one.
async function host(kind, broken = null, signIn = null) {
  const made = []
  const server = createServer((req, res) => {
    const cookie = req.headers.cookie ?? ''
    const send = (status, body, headers = {}) => res.writeHead(status, { 'content-type': 'text/html', ...headers }).end(body)
    if (kind !== 'front') {
      return send(200, req.url === '/sign-in' ? (signIn ?? (kind === 'scope' ? SCOPE : DEMO)) + (broken ?? '') : '<html>shell</html>')
    }
    if (req.url === '/robots.txt') {
      return send(200, broken === 'robots' ? 'User-agent: *\n' : 'User-agent: *\nDisallow: /\n')
    }
    if (req.url === '/_demo/health') {
      return send(200, `${broken === 'full' ? 4 : made.length} of 4\n`)
    }
    if (req.url === '/_demo/start') {
      if (req.method !== 'POST' || (req.headers.origin !== `http://${req.headers.host}` && broken !== 'cross-site')) {
        return send(403, 'no')
      }
      if (broken === 'raced') {
        return send(503, 'Every copy the demo holds is in use; try again in a few minutes.')
      }
      made.push(req.headers['x-cella-spare'])
      return send(200, 'ready', { 'set-cookie': `__Host-cella-visitor=v${made.length}; Path=/; Secure; HttpOnly` })
    }
    if (cookie.startsWith('__Host-cella-visitor=') || (broken === 'no cookie' && req.url === '/sign-in')) {
      return send(200, broken === 'badge' ? `${ROOM}<span>demo member</span>` : ROOM)
    }
    return send(200, LOADING)
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${server.address().port}/`, made, close: () => server.close() }
}

async function run(stub, opts = {}) {
  const said = []
  try {
    await smoke(stub.url, { ...opts, timeout: 5000, say: (name) => said.push(name) })
    return { said }
  } catch (e) {
    return { said, failed: e.message }
  } finally {
    stub.close()
  }
}

test('a sound front passes every check and makes one copy', async () => {
  const stub = await host('front')
  const { said, failed } = await run(stub)
  assert.equal(failed, undefined)
  assert.deepEqual(said, ['root', 'robots', 'health', 'cross-site', 'start', 'sign-in', 'no cookie'])
  assert.deepEqual(stub.made, ['1'], 'the one start is not spare')
})

test('a front at its cap fails before a start, naming the count, and posts none', async () => {
  const stub = await host('front', 'full')
  const { said, failed } = await run(stub)
  assert.equal(failed, 'health: the front already holds 4 of 4, no room for one more; no start posted')
  assert.deepEqual(said, ['root', 'robots'])
  assert.equal(stub.made.length, 0)
})

test('a demo shell and a scope pass as what they are', async () => {
  assert.deepEqual(await run(await host('demo')), { said: ['root', 'sign-in'] })
  assert.deepEqual(await run(await host('scope'), { scope: true }), { said: ['root', 'sign-in'] })
})

test('each check broken on purpose fails the run, naming it', async () => {
  for (const [broken, name] of [
    ['robots', 'robots: robots.txt disallows nothing'],
    ['cross-site', 'cross-site: a cross-site start answered 200'],
    ['badge', 'sign-in: a row wears its own demo badge'],
    ['no cookie', "no cookie: a request with no cookie was served a copy's page"],
  ]) {
    assert.equal((await run(await host('front', broken))).failed, name, broken)
  }
})

test('a front whose origin check is broken fails at cross-site, that start spare too', async () => {
  const stub = await host('front', 'cross-site')
  assert.equal((await run(stub)).failed, 'cross-site: a cross-site start answered 200')
  assert.deepEqual(stub.made, ['1'], 'the cross-site start is not spare')
})

test('a scope taken for a demo fails, and a demo that offers its members fails as a scope', async () => {
  assert.equal((await run(await host('scope'))).failed, 'sign-in: the sign-in offers no demo members')
  assert.equal((await run(await host('demo'), { scope: true })).failed, "sign-in: a scope's sign-in offers someone")
})

test('a host that does not answer fails at its root', async () => {
  const { failed } = await run({ url: 'http://127.0.0.1:9/', close() {} })
  assert.match(failed, /^root: /)
})

test('a front filled since its health was read refuses the spare start, and the run fails there', async () => {
  const stub = await host('front', 'raced')
  const { said, failed } = await run(stub)
  assert.equal(failed, 'start: the one start answered 503')
  assert.deepEqual(said, ['root', 'robots', 'health', 'cross-site'])
  assert.equal(stub.made.length, 0)
})

test('a front under --scope fails at its root, posting no start', async () => {
  const stub = await host('front')
  const { said, failed } = await run(stub, { scope: true })
  assert.equal(failed, 'root: --scope names a scope, and this is a demo front asking for a visitor copy')
  assert.deepEqual(said, [])
  assert.equal(stub.made.length, 0)
})

test('a demo sign-in of a heading and a banner alone, offering no member, fails', async () => {
  const stub = await host('demo', null, `<h2>Demo members</h2><span>${NOTICE}</span>`)
  assert.equal((await run(stub)).failed, 'sign-in: no sign-in page')
  const named = await host('demo', null, `<h1 id="in">Sign in</h1><h2>Demo members</h2><span>${NOTICE}</span>`)
  assert.equal((await run(named)).failed, "sign-in: the sign-in offers none of Lanterne's members")
})
