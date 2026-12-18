import type { Cookies } from '@sveltejs/kit'
import { Unfit, type Db, type Schema } from '@cella/org-db'
import { Missing, type Reader } from './calls.ts'
import { using } from './db.ts'
import type { Answer } from './write.ts'

// A JSON value as one text, each object's keys in order, so two bodies
// that differ only in how their keys were ordered are the same text.
export const plain = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(plain).join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.keys(v)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${plain((v as Record<string, unknown>)[k])}`)
          .join(',')}}`
      : JSON.stringify(v)

// An answer as the endpoint sends it: what to sign, 202, or the outcome
// with its status, a Pending 202 as it is taken and not yet decided, and
// a plural call's `called` beside it, and a dry run's `dry`.
export function reply(a: Answer): Response {
  if ('sign' in a) {
    return Response.json({ sign: a.sign }, { status: 202 })
  }
  return Response.json({ done: a.done, ...(a.called ? { called: a.called } : {}), ...(a.dry ? { dry: a.dry } : {}) }, { status: a.done?.state === 'pending' ? 202 : a.status })
}

// A query over HTTP, for a client with no page: its argument validated by
// the query's own schema, a 400 naming what is wrong, then run as the
// session's person through `using`, as a page's read is, so the row-level
// policies decide what it reads; what is missing or not the reader's is a
// 404, as on a page, and an argument a slice's query refuses as it runs,
// its own schema's, a 400. The answer is the query's, as JSON.
export async function fetched<A>(
  call: { schema: Schema<A>; run(db: Db, arg: A, who: Reader): Promise<unknown> },
  arg: unknown,
  locals: App.Locals,
  cookies: Cookies,
): Promise<Response> {
  const checked = call.schema['~standard'].validate(arg)
  if ('issues' in checked) {
    return Response.json({ reason: checked.issues.map((i) => i.message).join('; ') }, { status: 400 })
  }
  try {
    const read = await using(locals.actor, (db) => call.run(db, checked.value, { actor: locals.actor, session: locals.session, cookies }))
    return Response.json(read)
  } catch (e) {
    if (e instanceof Missing) {
      return Response.json({ reason: e.message }, { status: 404 })
    }
    if (e instanceof Unfit) {
      return Response.json({ reason: e.message }, { status: 400 })
    }
    throw e
  }
}
