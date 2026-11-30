import { error } from '@sveltejs/kit'
import { readable, watching } from '#lib/server/watching.ts'
import type { RequestHandler } from './$types'

// Who else is on a record's page, and the record changing under it, as
// server-sent events (`watching`), to a reader of the record alone,
// judged as the page's own read is: to anyone else, a 404, as the page.
// Presence is no write: nothing of it reaches the log or the database.
export const GET: RequestHandler = async ({ params, request, cookies, locals }) => {
  const s = locals.session
  if (!s) {
    error(401, 'Sign in first')
  }
  if (!(await readable(s.actor, params.collection, params.id))) {
    error(404, `${params.collection} has no ${params.id}`)
  }
  return watching(s, params.collection, params.id, request, cookies)
}
