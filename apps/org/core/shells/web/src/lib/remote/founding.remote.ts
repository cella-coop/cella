import { error } from '@sveltejs/kit'
import { command, getRequestEvent, query } from '$app/server'
import { done as made, lent, texts, type Founds } from '@cella/org-db'
import { entered, scope } from '@cella/org-log/api'
import { fixture } from '@cella/org-sign'
import { using } from '#lib/server/db.ts'
import { copy, dev } from '#lib/server/device.ts'
import { answered, proof, relay } from '#lib/server/relay.ts'
import { keep } from '#lib/server/session.ts'
import { founding as served } from '#lib/server/slices.ts'
import { failed, reason, step, type Answer } from '#lib/server/write.ts'

// Whether this server founds a coop from its founding page: the dev
// server, or a demo's room, whose founders sign by TEST-ONLY keys derived
// from their addresses, as the dev sign-in does; only while its log is
// empty; and only where a slice serves the founding (`founds`,
// membership-motion's), as no scope of core alone does.
const offers = (dev || Boolean(copy)) && Boolean(served)
const unfounded = async () => (await using(null, entered)) === 0
const serving = (): Founds => served ?? error(404, 'no slice of this build founds a coop')

// The founding page: whether the scope is founded already, and whether
// this server founds from it; the scope's address; and the choices the
// template generator takes, each form cella offers by its id and name,
// with the kinds its law admits, the sizes and the books values.
export const founding = query(async () => ({
  unfounded: await unfounded(),
  offers,
  scope: (await using(null, scope)) ?? '',
  ...(served ? await using(null, (db) => served!.choices(db)) : { forms: [], sizes: [], books: [] }),
}))

// The template of the parameters the page chose, its name, hash and
// actions in the order its motion carries them, or why the generator
// makes none.
export const template = query(texts(['form', 'kind', 'size', 'books']), (p) => using(null, (db) => serving().template(db, p)))

// The founding, posted by the page once its founders chose the template
// and kept it: on an empty log of a server that founds from its page, the
// founders' terms from the template as they kept it, each founder's
// device the TEST-ONLY key derived from their address and label, the
// first founder's derived and kept by this browser too, which signs the
// founding through the relay, as any write is signed; once it settles,
// that founder is signed in on this browser. The run is the page's, as no
// session is open yet, so its proof comes back here, naming the run, as
// an invitation's does.
export const found = command(texts(['chosen', 'run', 'proof'], 1 << 16), async (given): Promise<Answer> => {
  const holder = 'the founding page'
  const founds = serving()
  let run
  if (given.run) {
    run = answered(given.run, holder)
    if (!run || !proof(given.proof)) {
      return failed(400, 'this founding is over; open the founding page again', founds.op)
    }
    run.give(proof(given.proof)!)
  } else {
    if (!offers) {
      error(404, 'this server founds no coop from a page')
    }
    if (!(await unfounded())) {
      return failed(400, 'the coop is founded already: sign in', founds.op)
    }
    const address = await using(null, scope)
    const first = founds.signer(given.chosen)
    if (!address || !first) {
      return failed(400, address ? 'a coop is founded by its founders, and none is named' : 'the scope has no address; a host names it', founds.op)
    }
    const keys = new Map<string, string>()
    for (const f of (JSON.parse(given.chosen) as { founders: { address: string; label: string }[] }).founders) {
      keys.set(f.address, (await fixture(f.address, f.label)).key)
    }
    const device = keys.get(first.address)!
    const started = relay(holder, { scope: address, actor: first.address, device }, async (sign): Promise<Answer> => {
      try {
        const done = made(founds.op, await founds.found(given.chosen, keys, { ...lent((fn) => using(null, fn)), actor: first.address, sign }))
        return { done, status: done.state === 'settled' ? 200 : 422 }
      } catch (e) {
        return failed(400, reason(e), founds.op)
      }
    })
    if (typeof started === 'string') {
      return failed(400, started, founds.op)
    }
    run = started
  }
  const out = (await step(run)) as Answer
  if ('done' in out && out.done?.state === 'settled') {
    const { cookies, url } = getRequestEvent()
    keep(cookies, { actor: run.signs.actor, device: run.signs.device }, url.protocol === 'https:')
  }
  return out
})
