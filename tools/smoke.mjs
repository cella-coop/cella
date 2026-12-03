// cella smoke <url>: asks a running cella host over HTTP(S) what a visitor
// sees of it, so a host is proven live by its URL alone. Three kinds
// of host answer at a URL: the demo's front (`cella demo serve`), whose
// root is the page that asks for a visitor's copy; a demo shell served whole (`cella serve --prod --demo`),
// whose sign-in offers its members; and a scope's shell (`--scope`),
// whose sign-in offers no one. The front is told by its root; a shell is
// taken for a demo's unless `--scope` says otherwise, so a demo that lost
// its members fails rather than passing as a scope, and a front under
// `--scope` fails at its root. `--site URL` checks
// the landing site answers too.
//
// It makes at most one visitor copy per run, by one start, never one per
// try, so it never fills the front's cap and ends a real visitor's copy.
// Before that start it reads /_demo/health; a front already at its cap
// fails there naming the count, and no start is posted; and the start
// is spare (`x-cella-spare: 1`), which the front never makes room for
// by ending a copy, so a visitor who took the last room since then keeps
// it and the start fails.
// Each check prints one line; the first that fails stops the run, named,
// and the exit is 1.

const NOTICE = "This is a prototype environment for demo purposes and can't be used for real work."
const COOKIE = '__Host-cella-visitor'

export class Refused extends Error {}

// The checks, in order, against `base`; `say` hears each passed check's
// name and what it showed. Throws a `Refused` naming the first that fails.
export async function smoke(base, { scope = false, site = null, timeout = 60_000, say = () => {} } = {}) {
  const root = new URL(base)
  const at = (path) => new URL(path, root).href
  const get = async (path, headers = {}) => {
    const res = await fetch(at(path), { headers, redirect: 'follow', signal: AbortSignal.timeout(timeout) })
    return { res, body: await res.text() }
  }
  const post = async (path, origin, headers = {}) => {
    const res = await fetch(at(path), {
      method: 'POST',
      headers: { origin, ...headers },
      redirect: 'manual',
      // A copy is made before start answers: a room's server boots first.
      signal: AbortSignal.timeout(timeout * 3),
    })
    await res.text()
    return res
  }
  const check = async (name, fn) => {
    let said
    try {
      said = await fn()
    } catch (e) {
      throw new Refused(`${name}: ${e instanceof Refused ? e.message : e.cause?.message ?? e.message}`)
    }
    say(name, said)
  }
  const must = (ok, why) => {
    if (!ok) {
      throw new Refused(why)
    }
  }
  const visitor = (res) =>
    (res.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).find((c) => c.startsWith(`${COOKIE}=`))
  const demoSignIn = (body) => {
    must(body.includes('id="in"'), 'no sign-in page')
    must(body.includes('Demo members'), 'the sign-in offers no demo members')
    must(body.includes('Camille Martin'), "the sign-in offers none of Lanterne's members")
    must(body.includes(NOTICE), 'the sign-in wears no demo banner')
    must(!body.includes('>demo</span>'), 'something wears a demo tag: the heading says it')
    must(!body.includes('demo member'), 'a row wears its own demo badge')
  }

  let front = false
  await check('root', async () => {
    const { res, body } = await get('/')
    must(res.ok, `/ answered ${res.status}`)
    front = body.includes('/_demo/start')
    must(!(front && scope), '--scope names a scope, and this is a demo front asking for a visitor copy')
    if (front) {
      must(body.includes('Loading demo environment'), 'the front serves no page saying a copy is loading')
      must(!visitor(res), 'a GET of the front set a visitor cookie')
    }
    return front ? 'the demo front, its page asking for a copy' : 'a shell'
  })

  if (front) {
    await check('robots', async () => {
      const { res, body } = await get('/robots.txt')
      must(res.ok, `/robots.txt answered ${res.status}`)
      must(body.split('\n').some((l) => l.trim() === 'Disallow: /'), 'robots.txt disallows nothing')
      return 'Disallow: /'
    })
    await check('health', async () => {
      const { res, body } = await get('/_demo/health')
      must(res.ok, `/_demo/health answered ${res.status}`)
      const held = body.trim()
      const [, busy, cap] = held.match(/^(\d+) of (\d+)$/) ?? []
      must(busy, `/_demo/health answered "${held}", not "N of CAP"`)
      must(Number(busy) < Number(cap), `the front already holds ${held}, no room for one more; no start posted`)
      return `${held} copies`
    })
    await check('cross-site', async () => {
      // Spare as well: were the front's origin check broken, this start
      // would still end no visitor's copy to make room.
      const res = await post('/_demo/start', 'https://smoke.invalid', { 'x-cella-spare': '1' })
      must(res.status === 403, `a cross-site start answered ${res.status}`)
      must(!visitor(res), 'a cross-site start set a visitor cookie')
      return '403, no copy'
    })
    let cookie
    await check('start', async () => {
      // Spare: the front ends no copy for it, so a visitor who took the
      // last room since health was read keeps theirs and this start fails.
      const res = await post('/_demo/start', root.origin, { 'x-cella-spare': '1' })
      must(res.status === 200, `the one start answered ${res.status}`)
      cookie = visitor(res)
      must(cookie, 'the start set no visitor cookie')
      return 'one copy made'
    })
    await check('sign-in', async () => {
      const { res, body } = await get('/sign-in', { cookie })
      must(res.ok, `the copy's /sign-in answered ${res.status}`)
      demoSignIn(body)
      must(body.includes('yours alone'), "the banner says nothing of the visitor's copy")
      must(body.includes('Reset'), 'the banner offers no Reset')
      return "the copy's members, under its banner"
    })
    await check('no cookie', async () => {
      const { res, body } = await get('/sign-in')
      must(res.ok, `a /sign-in with no cookie answered ${res.status}`)
      must(body.includes('Loading demo environment'), "a request with no cookie was served a copy's page")
      must(!visitor(res), 'a request with no cookie was handed a visitor cookie')
      return "the loading page, no one's copy"
    })
  } else if (scope) {
    await check('sign-in', async () => {
      const { res, body } = await get('/sign-in')
      must(res.ok, `/sign-in answered ${res.status}`)
      must(body.includes('id="in"'), 'no sign-in page')
      must(!body.includes('Fixture members') && !body.includes('Demo members'), "a scope's sign-in offers someone")
      must(!body.includes(NOTICE), 'a scope wears the demo banner')
      return 'a sign-in offering no one'
    })
  } else {
    await check('sign-in', async () => {
      const { res, body } = await get('/sign-in')
      must(res.ok, `/sign-in answered ${res.status}`)
      demoSignIn(body)
      return "the demo's members, under its banner"
    })
  }

  if (site) {
    await check('site', async () => {
      const res = await fetch(site, { redirect: 'follow', signal: AbortSignal.timeout(timeout) })
      const body = await res.text()
      must(res.ok, `${site} answered ${res.status}`)
      must(/<html/i.test(body), `${site} served no page`)
      return site
    })
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2)
  const flag = (name) => {
    const i = args.indexOf(name)
    return i < 0 ? null : args.splice(i, 2)[1]
  }
  const scope = args.includes('--scope')
  if (scope) {
    args.splice(args.indexOf('--scope'), 1)
  }
  const site = flag('--site')
  const [base] = args
  if (!base) {
    console.error('usage: smoke.mjs <url> [--scope] [--site URL]')
    process.exit(2)
  }
  try {
    await smoke(base, { scope, site, say: (name, said) => console.log(`ok    ${name.padEnd(11)} ${said}`) })
  } catch (e) {
    if (!(e instanceof Refused)) {
      throw e
    }
    console.log(`FAIL  ${e.message}`)
    process.exit(1)
  }
}
