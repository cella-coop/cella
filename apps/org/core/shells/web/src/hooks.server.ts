import type { Handle, ServerInit } from '@sveltejs/kit/hooks'
import { building } from '$app/env'
import { CELLA_DEMO, CELLA_DUE, CELLA_RELEASE } from '$app/env/private'
import { reading, using } from '#lib/server/db.ts'
import { entered } from '@cella/org-log/api'
import { copy } from '#lib/server/device.ts'
import { ends, holds, renew, touch } from '#lib/server/leases.ts'
import { safe } from '#lib/server/back.ts'
import { end, ended, read } from '#lib/server/session.ts'
import { fingerprint } from '#lib/server/described.ts'
import { sweeping } from '#lib/server/due.ts'
import { lent } from '@cella/org-db'

// The writes due, made as the scope as the server starts and every minute
// after (index.md, "Due writes"): a motion still open past its deadline
// closes itself. A build prerendering pages sweeps nothing, nor a server
// whose `CELLA_DUE` is "0", nor a demo's, whose clock stands on its
// story's last day, where what is due is the story's to leave open.
export const init: ServerInit = () => {
  if (CELLA_DUE && !CELLA_DEMO && !building) {
    sweeping(lent((fn) => using(null, fn)).db, (actor) => lent((fn) => using(actor, fn)))
  }
}

const themes = ['light', 'dark', 'system'] as const

// Whether the scope's log is empty, as before its founding.
const empty = async () => (await reading(null, entered)) === 0

// What a person reaches before signing in: the sign-in page, the way to
// it once a session ended under a page (`/sign-in/ended/now`) and its
// session, an invitation's link, the theme, and the remote functions those
// pages call (`#lib/remote/session.remote.ts`): what the shell reads,
// the scope alone for them, what the sign-in page offers, whom a link
// invites, and its acceptance, which the link's holder signs; and the
// founding page, what it offers and the template it shows, and the
// founding it posts (`#lib/remote/founding.remote.ts`), which refuse
// once the log holds an entry.
const open = (path: string) =>
  path === '/sign-in' ||
  path === '/found' ||
  path === '/sign-in/ended/now' ||
  path === '/session' ||
  path === '/theme' ||
  path.startsWith('/join/') ||
  /^\/_app\/remote\/[0-9a-z]+\/(shell|signing|invited|accept|founding|template|found)$/.test(path)

// A record page's presence, its beat (`here`), its pointer (`point`)
// and its caret (`caret`), posts to the record's presence stream's own
// address, which the room's own front (`tools/demo-serve.mjs`) knows by
// the same.
const beating = /^\/[^/]+\/[^/]+\/presence\/(here|point|caret)$/

// Who is signed in, from the session's cookie, read on a connection kept
// for reading sessions (`reading`), and the theme, from its own; the
// theme is written into the page so it renders right before any script
// runs. Every other route needs a session: a page asked for without one
// goes to the sign-in page, and anything else is refused.
export const handle: Handle = async ({ event, resolve }) => {
  // The commit this server runs, to anyone and before any session is
  // read, so a deploy proves what runs by asking it (operations.md,
  // Releases).
  if (event.url.pathname === '/_cella/release') {
    return new Response(`${CELLA_RELEASE}\n`, { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } })
  }
  // In a demo's room, keeps this browser's member lease alive while it
  // is seen; one idle 15 minutes is forgotten and its member freed. A
  // record page's presence, its beat (`here`), its pointer (`point`) or
  // its caret (`caret`), is no sign of anyone there, so it keeps nothing
  // alive: it neither marks the browser seen nor renews a lapsed lease,
  // only checks it holds.
  const browser = event.request.headers.get('x-cella-browser')
  const beat = event.request.method === 'POST' && beating.test(event.url.pathname)
  if (!beat) {
    touch(browser)
  }
  const kept = await reading(null, (db) => read(db, event.cookies))
  event.locals.session = kept && { actor: kept.actor, device: kept.device }
  // A session authorizes nothing once its browser no longer holds its
  // member's lease under the generation it was opened with: signed out,
  // or the lease moved on (another browser's sign-in, this one's own
  // sign-in again, or its switch to another room). One that lapsed by
  // idleness alone, its member granted to no one since, is renewed, so
  // a visitor back from a pause carries on where they were
  // (`renew`). Refused the same as signing out, on every request, not
  // only at sign-in, so a session cookie alone is never enough; where
  // another browser took the member, the sign-in says so, by the room's
  // own record of it (`lost`), never the link's.
  const secure = event.url.protocol === 'https:'
  let ending: string[] = []
  if (kept && beat && !holds(kept.actor, browser, kept.lease)) {
    event.locals.session = null
  } else if (kept && !beat && !renew(kept.actor, browser, kept.lease)) {
    end(event.cookies, secure)
    ending = ended(event.cookies, secure)
    event.locals.session = null
  }
  event.locals.actor = event.locals.session?.actor ?? null
  const theme = event.cookies.get('cella-theme')
  event.locals.theme = themes.find((t) => t === theme) ?? 'system'
  if (!event.locals.session && !open(event.url.pathname)) {
    const headers = new Headers()
    for (const cookie of ending) {
      headers.append('set-cookie', cookie)
    }
    const get = event.request.method === 'GET'
    const page = get && (event.request.headers.get('accept') ?? '').includes('text/html')
    if (page) {
      // A scope whose log is empty has no one to sign in: its founding
      // page founds it.
      const where = (await empty()) ? '/found' : `/sign-in?back=${encodeURIComponent(event.url.pathname + event.url.search)}`
      headers.set('location', where)
      return new Response(null, { status: 303, headers })
    }
    // In a demo's room, a query a page's script asks, as its next click
    // does once the session ended under it: answered with the redirect
    // SvelteKit's client follows from a query, `{ redirect }` in
    // devalue's form, to a page it loads in full (`/sign-in/ended/now`),
    // never a bare 401 its page would draw as broken. A command cannot
    // redirect, so one is refused as before, and so is every query
    // outside a room, a real scope's 401 unchanged.
    if (copy && get && event.url.pathname.startsWith('/_app/remote/')) {
      headers.set('cache-control', 'private, no-store')
      return Response.json({ type: 'result', data: JSON.stringify([{ redirect: 1 }, '/sign-in/ended/now']) }, { headers })
    }
    return new Response('Sign in first', { status: 401, headers })
  }
  // Signed out, the sign-in page of a scope whose log is empty is passed
  // by for its founding page, and the founding page of one founded for
  // its sign-in.
  if (!event.locals.session && event.request.method === 'GET' && (event.url.pathname === '/sign-in' || event.url.pathname === '/found')) {
    const unfounded = await empty()
    if (unfounded !== (event.url.pathname === '/found')) {
      return new Response(null, { status: 303, headers: { location: unfounded ? '/found' : '/sign-in' } })
    }
  }
  // Signed in, the sign-in page is passed by: a tab left on it once a
  // session ended, reloaded after the member signed in again, goes where
  // it was going, its `back` if that is a page of this origin, else home,
  // never the sign-in drawn inside the shell (the operator, 20 Nov).
  if (event.url.pathname === '/sign-in' && event.locals.session && event.request.method === 'GET') {
    const back = event.url.searchParams.get('back') ?? ''
    const path = safe(back)
    const location = path !== '/' && !path.startsWith('/sign-in') ? path : '/inbox'
    return new Response(null, { status: 303, headers: { location } })
  }
  // The org has no home page for now: `/` lands the member in their
  // Inbox, what waits on them, until a better first page is designed.
  if (event.url.pathname === '/') {
    return new Response(null, { status: 307, headers: { location: '/inbox' } })
  }
  const attribute = event.locals.theme === 'system' ? '' : event.locals.theme
  const response = await resolve(event, { transformPageChunk: ({ html }) => html.replace('%cella.theme%', attribute) })
  // Once this room's lifetime is counting (`leases.ts`'s first grant),
  // every response says so, so the room's own front (`tools/demo-serve.mjs`,
  // never this process) learns of it and times the room's end from it,
  // rather than guessing at `/_demo/start`. Never sent to the browser, a
  // page's own data carries it instead (`#lib/remote/session.remote.ts`).
  const until = ends()
  if (until) {
    response.headers.set('x-cella-demo-ends', String(until))
  }
  // Every answer of a call names the description's fingerprint, so a
  // client that keeps the description, as the cli shell does, reads it
  // again only when it changed (architecture/shells.md, "Rest").
  if (event.url.pathname.startsWith('/api/')) {
    const version = await fingerprint()
    if (version) {
      response.headers.set('cella-description', version)
    }
  }
  return response
}
