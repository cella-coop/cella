import { fetched, formatted, plain, reply } from '#lib/server/api.ts'
import { KEY, taken } from '#lib/server/called.ts'
import { ask, item } from '#lib/server/calls.ts'
import { commands, mounted } from '#lib/server/slices.ts'
import { failed, owner, perform, rehearse, relayed } from '#lib/server/write.ts'
import type { RequestHandler } from './$types'

// A command over HTTP, for a client with no page: the write a page's form
// runs, as the session's person, signed by its device through the relay.
// The post that starts it, and each proof posted back to the run, is
// answered with what to sign, 202, or the outcome; a plural command's
// post of `items` runs them as one call. JSON alone is taken,
// so no other site's page posts here as a form with a member's cookie. A
// command's post may carry an `Idempotency-Key`, which runs it once for
// its person however often it is posted; a proof goes to its run by the
// run's id, and takes none. A post to `?dry` is a dry run: it starts no
// run and signs nothing, and is answered at once with what the command
// would do, its key unread.
export const POST: RequestHandler = async ({ params, url, request, locals }) => {
  const forms = commands(params.feat, params.verb)
  if (!forms.length) {
    return reply(failed(404, `no command is served at /api/${params.feat}/${params.verb}`))
  }
  const op = forms[0]!.action.op
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) {
    return reply(failed(415, 'a command is posted as application/json', op))
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return reply(failed(400, 'the body is no JSON', op))
  }
  const took = taken(forms, body)
  if ('reason' in took) {
    return reply(failed(400, took.reason, op))
  }
  const s = locals.session
  if (!s) {
    return reply(failed(401, 'sign in first', op))
  }
  const who = { actor: s.actor, device: s.device }
  const dry = url.searchParams.has('dry')
  if ('run' in took) {
    if (dry) {
      return reply(failed(400, 'a dry run signs nothing, so it takes no proof', op))
    }
    return reply(await relayed(owner(who), took.run, JSON.stringify(took.proof)))
  }
  const { form, given } = took
  if (dry) {
    return reply('items' in given ? await rehearse(who, form.action, { items: given.items, atomic: given.atomic }) : await rehearse(who, form.action, given.fields, given.id))
  }
  const key = request.headers.get('idempotency-key')
  if (key !== null && !KEY.test(key)) {
    return reply(failed(400, 'an Idempotency-Key is 1 to 255 visible ASCII characters', op))
  }
  const once = key === null ? undefined : { key, body: `${params.feat}/${params.verb} ${plain(body)}` }
  if ('items' in given) {
    return reply(await perform(who, form.action, { items: given.items, atomic: given.atomic }, undefined, once))
  }
  return reply(await perform(who, form.action, given.fields, given.id, once))
}

// A read over HTTP at `/api/<a>/<b>`, which shares the command's shape and
// differs by method, told apart by its first name: a collection's names an
// item, the query the item's page reads, each extension's data on it, or,
// with `?format=<name>`, the item written in that format, as an invoice in
// UBL; any other a slice's query, `ask`, which the slice registry serves
// at no path a collection's item takes. Either is JSON but a format, the
// query string what the page's address takes or the query's argument.
export const GET: RequestHandler = ({ params, url, locals, cookies }) => {
  const format = url.searchParams.get('format')
  if (mounted(params.feat) && format !== null) {
    return formatted(params.feat, params.verb, format, locals.actor)
  }
  return mounted(params.feat)
    ? fetched(item, { name: params.feat, id: params.verb, search: url.search }, locals, cookies)
    : fetched(ask, { slice: params.feat, name: params.verb, search: url.search }, locals, cookies)
}
