import { item } from '#lib/server/calls.ts'
import { using } from '#lib/server/db.ts'
import { openapi } from '#lib/server/openapi.ts'
import { COOKIE } from '#lib/server/session.ts'
import { served } from '#lib/server/slices.ts'
import type { RequestHandler } from './$types'

// Every call the shell serves over HTTP, described as OpenAPI 3.1, as
// the slice registry mounts them and with the power each command needs,
// as its slice's SQL registers it in `cella.power`: read once, at the
// first read, since only a build's migrations register a power, and read
// again where that read failed.
let described: Promise<ReturnType<typeof openapi>> | undefined

const describe = async () => {
  const rows = await using(null, async (db) => (await db.query<{ op: string; power: string }>('SELECT op, power FROM cella.power')).rows)
  return openapi({ ...served(), item: item.schema, powers: new Map(rows.map((r) => [r.op, r.power])) }, COOKIE)
}

export const GET: RequestHandler = async () => {
  described ??= describe().catch((e: unknown) => {
    described = undefined
    throw e
  })
  return Response.json(await described)
}
