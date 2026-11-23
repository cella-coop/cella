import { error } from '@sveltejs/kit'
import { command, getRequestEvent } from '$app/server'
import { texts } from '@cella/org-db'
import { arrive, page } from '#lib/server/presence.ts'
import { readable } from '#lib/server/watching.ts'
import { owner } from '#lib/server/write.ts'

// The reader's browser is on a record's page: said as the page opens and
// again every 20 seconds while it is in view, which keeps it among those
// the page's stream shows (`/<collection>/<id>/presence`). Refused, a
// 404, to one who does not read the record, so only readers are ever on
// it. It writes nothing: presence is never the log's.
export const here = command(texts(['name', 'id']), async ({ name, id }) => {
  const s = getRequestEvent().locals.session
  if (!s) {
    error(401, 'Sign in first')
  }
  if (!(await readable(s.actor, name, id))) {
    error(404, `${name} has no ${id}`)
  }
  arrive(page(name, id), id, owner(s), s.actor)
})
