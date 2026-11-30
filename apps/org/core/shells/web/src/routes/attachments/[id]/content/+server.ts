import { error } from '@sveltejs/kit'
import { content, held } from '@cella/org-blob/api'
import { using } from '#lib/server/db.ts'
import { readable } from '#lib/server/slices.ts'
import type { RequestHandler } from './$types'

// What a browser may show in place: pictures, PDFs and plain text. Any
// other kind, a page or a script among them, is only ever downloaded.
const shown = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf', 'text/plain'])

// An attachment's bytes, served behind the read of the record it is
// attached to: only once that record's own read, as the viewer, finds it.
// A record they cannot read has no attachments to them, so its content
// answers 404, as one that is not there, or whose bytes were erased.
export const GET: RequestHandler = ({ params, locals }) =>
  using(locals.actor, async (db) => {
    const h = await held(db, params.id)
    if (!h?.record || h.attachment !== params.id || !(await readable(db, h.record))) {
      error(404, `there is no attachment ${params.id}`)
    }
    const found = await content(db, params.id)
    if (!found) {
      error(404, `${params.id}'s bytes were erased`)
    }
    const disposition = shown.has(found.type) ? 'inline' : 'attachment'
    return new Response(found.bytes as Uint8Array<ArrayBuffer>, {
      headers: {
        'content-type': shown.has(found.type) ? found.type : 'application/octet-stream',
        'content-disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(found.name)}`,
        'content-security-policy': 'sandbox',
        'x-content-type-options': 'nosniff',
        'cache-control': 'private, no-store',
      },
    })
  })
